import db from '../utils/db.js'
import {parse as parseCsv} from 'csv-parse/sync'
import { parse as parseCsvStream } from 'csv-parse'  
import ExcelJS from 'exceljs'
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3'
import { enqueueCalendarDay } from './aggregation.queue.js'
import dayjs from '../utils/time.js'


const s3 = new S3Client({ region: process.env.AWS_REGION })

//convert strings to numbers or null
export function toDecimal(val) {
    
    if (val == null || val === '') return null
    const s = String(val)
    .replace(/"/g, '')             // strip quotes if any
    .replace(/\[.*?\]/g, '')       // strip bracketed unit tags e.g. [u.]
    .replace(/\s+/g, '') 
           
    const n = Number(s)
    return isNaN(n) ? null : Number(n.toFixed(3))
  }

//compute the derived fields and show 3 digits 

const roundThree=(n)=> n==null || Number.isNaN(Number(n)) ? null : Math.round(Number(n)*1000)/1000

export function computeDerivedFields({rawPressure,rawTemp,rawOilFlow,rawWaterFlow,prevRawOilFlow,prevRawWaterFlow}) {
    return {
      pressure_psig: roundThree(rawPressure   != null ? rawPressure   * 14.5037738               : null),
      temp_f:         roundThree(rawTemp       != null ? (rawTemp * 9/5) + 32                     : null),
      oil_rate:  roundThree((rawOilFlow  != null && prevRawOilFlow  != null)? rawOilFlow - prevRawOilFlow: 0),
      water_rate: roundThree((rawWaterFlow!= null && prevRawWaterFlow!= null)? rawWaterFlow - prevRawWaterFlow: 0),
      
    }
  }

export function pick(row, quantity, stage) {
       const candidates = [
         `${quantity} ${stage}`,          // "PT HP1"
         `${quantity}1_${stage}`,         // "PT1_HP1"
         `${quantity}_${stage}`,          // "PT_HP1"
       ]
       for (const c of candidates) {
         if (row.hasOwnProperty(c)) return row[c]
       }
       //  case-insensitive / trim keys
       const key = Object.keys(row).find(k =>
         k.replace(/\s+/g,'').toLowerCase() === candidates[0].replace(/\s+/g,'').toLowerCase() ||
         k.toLowerCase() === candidates[1].toLowerCase() ||
         k.toLowerCase() === candidates[2].toLowerCase()
       )
       return key ? row[key] : undefined
      }



//Parse a CSV/XLSX buffer and persist every separator row as a Measurement
export async function parseAndStoreMeasurements(buffer, uploadId, userId) {

    // Per-stage/well accumulators for building totalizers from CSV hourly rates (plain JS)
    const acc = new Map();
    const keyOf = (stage_id, well_id) => `${stage_id}::${well_id || 'facility'}`

    try {

        const stages= await db.Connection.separatorStage.findMany({
            select: { stage_id: true, name: true, sequence: true, well_id: true }
        })
                    
        let rows
        try {
          rows = parseCsv(buffer, { columns: true, skip_empty_lines: true, delimiter: ";" });
        } catch {
          const wb = new ExcelJS.Workbook();
          await wb.xlsx.load(buffer);
          const sheet = wb.worksheets[0];
          const header = sheet.getRow(1).values.slice(1);
          rows = sheet.getRows(2, sheet.rowCount - 1).map(r => {
            const vals = r.values.slice(1);
            return Object.fromEntries(header.map((h, i) => [h, vals[i]]));
          });
        }

        const measures=[]

        for (let i = 0; i < rows.length; i++){

            const row     = rows[i]
            const prevtRow = rows[i - 1] || {}

            //const ts = dayjs(row['Date & Time'],'M/D/YYYY h:mm:ss A').toDate()
            const dateKey = Object.keys(row).find(k => /date/i.test(k))
            const ts = dayjs.tz(row[dateKey],'M/D/YYYY h:mm:ss A', 'Africa/Tunis').toDate()



            for (const { stage_id, name, sequence, well_id } of stages ){

                // CSV provides HOURLY RATES (m3/h) for oil & water
                const oilRateCsv   = toDecimal(pick(row, 'Oil',   name))     
                const waterRateCsv = toDecimal(pick(row, 'Water', name))     
                const rawPressure = toDecimal(pick(row, 'PT', name))
                const rawTemp     = toDecimal(pick(row, 'TT', name))


                // Pressure/Temp conversions only (keep your rounding behavior)
                const pressure_psig = rawPressure != null ? Math.round(rawPressure * 14.5037738 * 1000) / 1000 : null
                const temp_f        = rawTemp     != null ? Math.round(((rawTemp * 9/5) + 32) * 100) / 100        : null

                // Build TOTALIZERS per stage/well (Africa/Tunis timeline)
                const key = keyOf(stage_id, sequence === 1 ? well_id : null)
                let a = acc.get(key)
                if (!a) { a = { lastTs: null, oil: 0, water: 0, seeded: false }; acc.set(key, a) }

                // get from DB with last totalizer BEFORE this file’s first timestamp
                if (!a.seeded) {
                  const seed = await db.Connection.measurement.findFirst({
                    where: {
                      stage_id,
                      well_id: sequence === 1 ? well_id : null,
                      timestamp: { lt: ts },
                    },
                    orderBy: { timestamp: 'desc' },
                    select: { oil_flow: true, water_flow: true },
                  })
                  a.oil   = seed?.oil_flow   != null ? Number(seed.oil_flow)   : 0
                  a.water = seed?.water_flow != null ? Number(seed.water_flow) : 0
                  a.lastTs = null
                  a.seeded = true
                }
               
                const nextOilTotal   = a.oil   + (oilRateCsv   ?? 0)
                const nextWaterTotal = a.water + (waterRateCsv ?? 0)
                a.oil   = Number(nextOilTotal.toFixed(3))
                a.water = Number(nextWaterTotal.toFixed(3))
                a.lastTs = ts


                const measure = { 
                    upload_id:uploadId,
                    well_id: sequence === 1 ? well_id : null,
                    user_id:       userId,        
                    stage_id,
                    source:        'UPLOAD',
                    timestamp:     ts,
                    pressure:      rawPressure == null? 0 : rawPressure,
                    temperature:   rawTemp == null? 0 :rawTemp,
                    oil_flow:      a.oil,
                    water_flow:    a.water,
                    gas_flow_raw:  toDecimal(pick(row,  'FT1', name)),
                    gas_rate_Sm3:  toDecimal(pick(row,  'Sm3', name)),
                    gas_rate_SCF:  toDecimal(pick(row,  'SCF', name)),
                    pressure_psig,
                    temp_f,
                    oil_rate:oilRateCsv,
                    water_rate:waterRateCsv,
                    ambient_temp_f:null,
                    
                  }

                  if (
                    measure.pressure    == null &&
                    measure.temperature == null &&
                    measure.oil_flow    == null &&
                    measure.water_flow  == null &&
                    measure.gas_rate_Sm3== null
                  ) continue
                  
                  measures.push(measure)


                  // track affected calendar days per well (Africa/Tunis)
                  const calDayStr = dayjs(ts).tz('Africa/Tunis').format('YYYY-MM-DD')
                  if (!measure._affected) measure._affected = new Set()
                    measure._affected.add(JSON.stringify({ well_id: well_id || null, calDayStr }))
                  

            }  

        }
        
        // Persist measurement
        const CHUNK = 200
        const saved = []
        const affected = new Set()   
        for (let i = 0; i < measures.length; i += CHUNK) {
          const slice = measures.slice(i, i + CHUNK)
          for (const m of slice) {
            const row = await upsertOneMeasurement(db.Connection, m,affected)
            saved.push(row)
        }
      }

      // after measures persist, emit event (wellid,prod day) to aggregate
      
      for (const m of measures) {
        if (m._affected) {
          for (const s of m._affected) affected.add(s)
        }
        
        }
      for (const s of affected) {
        const { well_id, calDayStr } = JSON.parse(s)
        if (well_id) await enqueueCalendarDay(well_id, calDayStr,'async')
        }


          
          const measurementIds = saved.map(m => m.measurement_id)
          return { insertedCount: saved.length, measurementIds }
        
    } catch (error) {
        console.error('Error in parseAndStoreMeasurements:', error)
        throw error
    }
    
}


// Upsert (create or update) a single measurement by (well_id, stage_id, timestamp).
export async function upsertOneMeasurement(tx, m,affectedSet = null) {
  
  // timestamp
    const ts = (typeof m.timestamp === 'string') ? dayjs.tz(m.timestamp, 'M/D/YYYY h:mm:ss A', 'Africa/Tunis').toDate() : m.timestamp
    
    if (!ts || Number.isNaN(ts.getTime())) throw new Error('Invalid timestamp')
    
    const calendar_day = dayjs(ts).tz('Africa/Tunis').startOf('day').toDate()
  
    
    const existing = await tx.measurement.findFirst({
      where: { stage_id: m.stage_id, well_id: m.well_id ?? null, timestamp: ts },
      select: {
        measurement_id: true, well_id: true, stage_id: true, timestamp: true,
        pressure: true, temperature: true, oil_flow: true, water_flow: true,
      },
    })
  
    // Base values :if the payload does not contain quantity field name take the existing value in database otherwise null 
    const basePressure  = m.hasOwnProperty('pressure')    ? m.pressure    : existing?.pressure    ?? null
    const baseTemp      = m.hasOwnProperty('temperature') ? m.temperature : existing?.temperature ?? null
    const baseOilFlow   = m.hasOwnProperty('oil_flow')    ? m.oil_flow    : existing?.oil_flow    ?? null
    const baseWaterFlow = m.hasOwnProperty('water_flow')  ? m.water_flow  : existing?.water_flow  ?? null
  
    // Previous row for (current − previous)
    const prev = await tx.measurement.findFirst({
      where: {
        stage_id: m.stage_id,
        well_id:  m.well_id ?? null,
        timestamp: { lt: ts },
      },
      orderBy: { timestamp: 'desc' },
      select: { oil_flow: true, water_flow: true },
    })
  
    const derived = computeDerivedFields({
      rawPressure:      basePressure  != null ? Number(basePressure)  : null,
      rawTemp:          baseTemp      != null ? Number(baseTemp)      : null,
      rawOilFlow:       baseOilFlow   != null ? Number(baseOilFlow)   : null,
      rawWaterFlow:     baseWaterFlow != null ? Number(baseWaterFlow) : null,
      prevRawOilFlow:   prev?.oil_flow   != null ? Number(prev.oil_flow)   : null,
      prevRawWaterFlow: prev?.water_flow != null ? Number(prev.water_flow) : null,
    })
  
    let row
    if (existing) {
      //this operation is update 
      row = await tx.measurement.update({
        where: { measurement_id: existing.measurement_id },
        data: {
          source:         m.source,
          pressure:       (m.pressure === null || m.pressure === undefined) ?  (existing.pressure ?? 0) : m.pressure,
          temperature:    (m.temperature === null || m.temperature === undefined) ?  (existing.temperature ?? 0) : m.temperature,
          oil_flow:       (m.oil_flow === null || m.oil_flow === undefined) ?  (existing.oil_flow ?? 0) : m.oil_flow,
          water_flow:     (m.water_flow === null || m.water_flow === undefined) ?  (existing.water_flow ?? 0) : m.water_flow,
          gas_flow_raw:   (m.gas_flow_raw === undefined) ? existing.gas_flow_raw : m.gas_flow_raw,
          gas_rate_Sm3:   (m.gas_rate_Sm3 === null || m.gas_rate_Sm3 === undefined) ?  (existing.gas_rate_Sm3 ?? 0) : m.gas_rate_Sm3,
          gas_rate_SCF:   (m.gas_rate_SCF === undefined) ? existing.gas_rate_SCF : m.gas_rate_SCF,
          ambient_temp_f: (m.ambient_temp_f === undefined) ? existing.ambient_temp_f : m.ambient_temp_f,
          
          pressure_psig:  derived.pressure_psig,
          temp_f:         derived.temp_f,
          oil_rate:       (Object.prototype.hasOwnProperty.call(m,'oil_rate')   ? m.oil_rate   : derived.oil_rate) ,
          water_rate:     (Object.prototype.hasOwnProperty.call(m,'water_rate') ? m.water_rate : derived.water_rate),
          calendar_day,
        },
      })
    } else {
      //this db operation gonna be create
      row = await tx.measurement.create({
        data: {
      source:         m.source,
      timestamp:      ts,

      pressure:       m.pressure ?? 0,
      temperature:    m.temperature ?? 0,
      oil_flow:       m.oil_flow ?? 0,
      water_flow:     m.water_flow ?? 0,
      gas_flow_raw:   m.gas_flow_raw ?? null,
      gas_rate_Sm3:   m.gas_rate_Sm3 ?? 0,
      gas_rate_SCF:   m.gas_rate_SCF ?? null,
      ambient_temp_f: m.ambient_temp_f ?? null,

      pressure_psig:  derived.pressure_psig,
      temp_f:         derived.temp_f,
      oil_rate:       (Object.prototype.hasOwnProperty.call(m,'oil_rate')   ? m.oil_rate   : derived.oil_rate),
      water_rate:     (Object.prototype.hasOwnProperty.call(m,'water_rate') ? m.water_rate : derived.water_rate),

      separator_stage: { connect: { stage_id: m.stage_id } },
      ...(m.upload_id ? { upload: { connect: { upload_id: m.upload_id } } } : {}),
      ...(m.user_id   ? { user:   { connect: { user_id:   m.user_id   } } } : {}),     
      ...(m.well_id ? { well: { connect: { well_id: m.well_id } } } : {}),
      calendar_day,


        },
      })
    }
    
    try {
      if (m.well_id && affectedSet) {
        const calDayStr = dayjs(ts).tz('Africa/Tunis').format('YYYY-MM-DD')
        affectedSet.add(JSON.stringify({ well_id: row.well_id, calDayStr }))
      }
    } catch {}
  
    // when we update a row and compute rates (current-prev) we need fix NEXT row’s rates (next to current) also
    const nextRow = await tx.measurement.findFirst({
      where: { stage_id: row.stage_id, well_id: row.well_id, timestamp: { gt: row.timestamp } },
      orderBy: { timestamp: 'asc' },
      select: { measurement_id: true, timestamp: true, pressure: true, temperature: true, oil_flow: true, water_flow: true },
      
    })
    if (nextRow) {
      const nextDerived = computeDerivedFields({
        rawPressure:      nextRow.pressure    != null ? Number(nextRow.pressure)    : null,
        rawTemp:          nextRow.temperature != null ? Number(nextRow.temperature) : null,
        rawOilFlow:       nextRow.oil_flow    != null ? Number(nextRow.oil_flow)    : null,
        rawWaterFlow:     nextRow.water_flow  != null ? Number(nextRow.water_flow)  : null,
        prevRawOilFlow:   row.oil_flow        != null ? Number(row.oil_flow)        : null,
        prevRawWaterFlow: row.water_flow      != null ? Number(row.water_flow)      : null,
      })
      await tx.measurement.update({
        where: { measurement_id: nextRow.measurement_id },
        data: { oil_rate: nextDerived.oil_rate, water_rate: nextDerived.water_rate },
      })
         // aggregate the Next  calendar day row
    try {
      if (row.well_id) {
        const nextDayStr = dayjs.tz(nextRow.timestamp, 'Africa/Tunis').format('YYYY-MM-DD')
        if (affectedSet) {
          affectedSet.add(JSON.stringify({ well_id: row.well_id, calDayStr: nextDayStr }))
         
        } else {
         
          const mode = m.source === 'MANUAL' ? 'sync' : 'async'
          await enqueueCalendarDay(row.well_id, nextDayStr, mode)
          
        }
      }
    } catch {}

    }
  
    return row
  }
  
  
//the below code replaces old csv parser (memory) to Stream the CSV directly from S3 → CSV parser → persist batched data to DB  
//this code fixes the issue of nodejs /express heap error  encountred when the csv file is very large (thousands of rows)
//this code uses the advantages of streaming directly from s3 and avoid loading whole file into memory 

//  a generator function that can pause and start to parse the streamed rows from S3  
async function* streamCsvRowsFromS3({ Bucket, Key }) {
  const resp = await s3.send(new GetObjectCommand({ Bucket, Key }))
  const body = resp.Body // Readable
  const parser = parseCsvStream({
    columns: true,
    skip_empty_lines: true,
    trim: true,
    delimiter: ';',           
  })
  body.pipe(parser)
  for await (const record of parser) yield record
}

//the business logic same as parseAndStoreMeasurements to upsert measurements after parsing data stream from S3
async function mapCsvRowToMeasures({ row, stages, uploadId, userId, acc }) {
  const measures = []
  const dateKey = Object.keys(row).find(k => /date/i.test(k))
  const ts = dayjs.tz(row[dateKey], 'M/D/YYYY h:mm:ss A', 'Africa/Tunis').toDate()

  for (const { stage_id, name, sequence, well_id } of stages) {
    const oilRateCsv   = toDecimal(pick(row, 'Oil',   name))
    const waterRateCsv = toDecimal(pick(row, 'Water', name))
    const rawPressure  = toDecimal(pick(row, 'PT',    name))
    const rawTemp      = toDecimal(pick(row, 'TT',    name))

    const pressure_psig = rawPressure != null ? Math.round(rawPressure * 14.5037738 * 1000) / 1000 : null
    const temp_f        = rawTemp     != null ? Math.round(((rawTemp * 9/5) + 32) * 100) / 100        : null

    
    const key = `${stage_id}::${sequence === 1 ? (well_id || 'facility') : 'facility'}`
    let a = acc.get(key)
    if (!a) {
      a = { lastTs: null, oil: 0, water: 0, seeded: false }
      acc.set(key, a)
    }
 
    if (!a.seeded) {
      const seed = await db.Connection.measurement.findFirst({
        where: {
          stage_id,
          well_id: sequence === 1 ? well_id : null,
          timestamp: { lt: ts },
        },
        orderBy: { timestamp: 'desc' },
        select: { oil_flow: true, water_flow: true },
      })
      a.oil   = seed?.oil_flow   != null ? Number(seed.oil_flow)   : 0
      a.water = seed?.water_flow != null ? Number(seed.water_flow) : 0
      a.lastTs = null
      a.seeded = true
    }

    const nextOilTotal   = a.oil   + (oilRateCsv   ?? 0)
    const nextWaterTotal = a.water + (waterRateCsv ?? 0)
    a.oil   = Number(nextOilTotal.toFixed(3))
    a.water = Number(nextWaterTotal.toFixed(3))
    a.lastTs = ts

    const measure = {
      upload_id:     uploadId,
      well_id:       sequence === 1 ? well_id : null,
      user_id:       userId,
      stage_id,
      source:        'UPLOAD',
      timestamp:     ts,
      pressure:      rawPressure ?? 0,
      temperature:   rawTemp ?? 0,
      oil_flow:      a.oil,
      water_flow:    a.water,
      gas_flow_raw:  toDecimal(pick(row,  'FT1', name)),
      gas_rate_Sm3:  toDecimal(pick(row,  'Sm3', name)),
      gas_rate_SCF:  toDecimal(pick(row,  'SCF', name)),
      pressure_psig,
      temp_f,
      oil_rate:      oilRateCsv,      
      water_rate:    waterRateCsv,    
      ambient_temp_f: null,
    }
    
    if (
      measure.pressure != null ||
      measure.temperature != null ||
      measure.oil_flow != null ||
      measure.water_flow != null ||
      measure.gas_rate_Sm3 != null
    ) {
      measures.push(measure)
    }
  }
  return measures
}


//streaming ingest from S3 for CSV; but for excel files  uses the parseAndStoreMeasurements memory method 
export async function parseAndStoreMeasurementsFromS3(uploadRecord, userId) {
  const { s3_key: Key, upload_id: uploadId } = uploadRecord
  const Bucket = process.env.S3_BUCKET_NAME
  const isCsv  = Key.toLowerCase().endsWith('.csv')
  const isXlsx = Key.toLowerCase().endsWith('.xlsx')

  
  const stages = await db.Connection.separatorStage.findMany({
    select: { stage_id: true, name: true, sequence: true, well_id: true }
  })

  // Stream for CSV; buffer logic for XLSX 
  if (isCsv) {
    const acc = new Map()
    const affected = new Set()
    const BATCH = 50
    let pending = []
    let insertedCount = 0
    const measurementIds = []
    async function saveBatch(pend) {                 
      await db.Connection.$transaction(
        async (tx) => {
          for (const m of pend) {
            const saved = await upsertOneMeasurement(tx, m, affected)
            measurementIds.push(saved.measurement_id)
          }
        },
        { timeout: 60000, maxWait: 15000 } 
      )
    }

    for await (const row of streamCsvRowsFromS3({ Bucket, Key })) {
      const items = await mapCsvRowToMeasures({ row, stages, uploadId, userId, acc })
      pending.push(...items)
      
      if (pending.length >= BATCH) {
        await saveBatch(pending)
        insertedCount += pending.length
        pending = []
      }
    }
    
    if (pending.length) {
      await saveBatch(pending)        
      insertedCount += pending.length
    }

    // enqueue aggregation for all affected days (UPLOAD -> async)

  for (const s of affected) {
    const { well_id, calDayStr } = JSON.parse(s)
    if (well_id) await enqueueCalendarDay(well_id, calDayStr, 'async')
  }
    
    return { insertedCount, measurementIds }
  }

  // XLSX or other -> existing buffer path
  const obj = await s3.send(new GetObjectCommand({ Bucket, Key }))
  const buffer = Buffer.from(await obj.Body.transformToByteArray())
  return parseAndStoreMeasurements(buffer, uploadId, userId)
}
  