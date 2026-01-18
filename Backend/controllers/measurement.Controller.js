import db from "../utils/db.js";
import {upsertOneMeasurement,computeDerivedFields,toDecimal} from '../services/measurement.service.js'
import dayjs from '../utils/time.js'
import { enqueueCalendarDay } from '../services/aggregation.queue.js'


export async function getMeasurements(req, res) {

  const {stageId,wellId,timestampFrom,timestampTo,page,pageSize,source }=req.query
  //Pagination:dynamic
  const pageParsed = parseInt(page) || 1;
  const take = Math.min(parseInt(pageSize) || 50, 100);
  const skip = (pageParsed - 1) * take;


 

  const hasFrom = typeof timestampFrom === 'string' && timestampFrom.trim() !== ''
  const hasTo   = typeof timestampTo   === 'string' && timestampTo.trim()   !== ''
  if (hasFrom && hasTo) {
    const from = dayjs.tz(timestampFrom, 'M/D/YYYY h:mm:ss A', 'Africa/Tunis')
    const to   = dayjs.tz(timestampTo,   'M/D/YYYY h:mm:ss A', 'Africa/Tunis')
    if (!from.isValid() || !to.isValid()) {
      return res.status(400).json({ error: 'Invalid date range' })
    }
    if (to.isBefore(from)) {
      return res.status(400).json({ error: 'time To must be greater than time from' })
    }
  }

  try {

    const filter={
      AND:[
        ...(stageId?[{stage_id:stageId}]:[]),
        ...(source?[{source:source}]:[]),
        ...(wellId ? [{well_id:wellId}]:[]),
        ...(timestampTo?[{timestamp:{lte:dayjs.tz(timestampTo, 'M/D/YYYY h:mm:ss A', 'Africa/Tunis').toDate()}}]:[]),
        ...(timestampFrom?[{timestamp:{gte:dayjs.tz(timestampFrom, 'M/D/YYYY h:mm:ss A', 'Africa/Tunis').toDate()}}]:[])

  
      ]
    }

    const rows=await db.Connection.measurement.findMany({
      where:filter,
      orderBy:{timestamp:"asc"},
      take:take,
      skip:skip,
      

    })
    const total = await db.Connection.measurement.count({ where:filter });
    res.set('X-Total-Count', total)
    res.set('Access-Control-Expose-Headers', 'X-Total-Count');

    return res.json(rows)

  } catch (error) {
    console.error('measurement filter error', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
  
}

// GET /measurements/:id
export async function getMeasurementById(req, res) {
  const { measurementId } = req.params
  try {
    const m = await db.Connection.measurement.findUnique({ where: { measurement_id:measurementId } })
    if (!m) return res.status(404).json({ error: 'Not found' })
    return res.json(m)
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }
}


// Bulk POST /measurements  
export async function createMeasurements(req, res) {

    const items   = Array.isArray(req.body) ? req.body : [req.body]
    const user_id = req.user?.user_id || null
    try {

      const affected = new Set()
      const saved = await db.Connection.$transaction(async (tx) => {
        const out = []
        for (const item of items) {
          // Prepare the payload; the measurement service will set timestamp to tunis local & recompute derived fields
          const payload = {
            timestamp:      item.timestamp,      
            stage_id:       item.stage_id,
            well_id:        item.well_id ?? null,
            source:         'MANUAL',
            upload_id:      null,
            user_id,
            pressure:       toDecimal(item.pressure),
            temperature:    toDecimal(item.temperature),
            oil_flow:       toDecimal(item.oil_flow),
            water_flow:     toDecimal(item.water_flow),
            gas_flow_raw:   toDecimal(item.gas_flow_raw),
            gas_rate_Sm3:   toDecimal(item.gas_rate_Sm3),
            gas_rate_SCF:   toDecimal(item.gas_rate_SCF),
            ambient_temp_f: toDecimal(item.ambient_temp_f),
          }
          const row = await upsertOneMeasurement(tx, payload,affected)
          out.push(row)
        }
        return out
      })

          // CHANGE: AFTER COMMIT — enqueue all affected days (MANUAL => sync)
    for (const s of affected) {
      const { well_id, calDayStr } = JSON.parse(s)
      if (well_id) await enqueueCalendarDay(well_id, calDayStr, 'sync')
    }



      const measurementIds = saved.map(m => m.measurement_id)
      return res.status(201).json({ insertedCount: saved.length, measurementIds })
    } catch (err) {
      console.error('createMeasurements error:', err)
      return res.status(500).json({ error: err.message })
    }
}



// Bulk Update Measurements (recompute derived fields )
export async function updateMeasurements(req, res) {
  
  //ensure measurements array type
  const items = Array.isArray(req.body) ? req.body : [req.body]

  try {
    const results = await db.Connection.$transaction(async (tx) => {
      const updatedRows = []
      const affected = new Set()
      for (const item of items) {
        const { measurement_id, ...patch } = item
        if (!measurement_id) throw new Error('measurement_id is required')

    
        const current = await tx.measurement.findUnique({
          where: { measurement_id },
          select: {
            measurement_id: true,
            stage_id: true,
            well_id: true,
            timestamp: true,
          
            pressure: true,
            temperature: true,
            oil_flow: true,
            water_flow: true,
          },
        })
        if (!current) throw new Error(`Measurement not found !`)

     
        const nextPressure   = patch.hasOwnProperty('pressure')    ? patch.pressure    : current.pressure
        const nextTemp       = patch.hasOwnProperty('temperature') ? patch.temperature : current.temperature
        const nextOilFlow    = patch.hasOwnProperty('oil_flow')    ? patch.oil_flow    : current.oil_flow
        const nextWaterFlow  = patch.hasOwnProperty('water_flow')  ? patch.water_flow  : current.water_flow

      
        const prev = await tx.measurement.findFirst({
          where: {
            stage_id: current.stage_id,
            well_id:  current.well_id,
            timestamp: { lt: current.timestamp },
          },
          orderBy: { timestamp: 'desc' },
          select: { oil_flow: true, water_flow: true },
        })

  
        const derived = computeDerivedFields({
          rawPressure:      nextPressure != null ? Number(nextPressure) : null,
          rawTemp:          nextTemp     != null ? Number(nextTemp)     : null,
          rawOilFlow:       nextOilFlow  != null ? Number(nextOilFlow)  : null,
          rawWaterFlow:     nextWaterFlow!= null ? Number(nextWaterFlow): null,
          prevRawOilFlow:   prev?.oil_flow   != null ? Number(prev.oil_flow)   : null,
          prevRawWaterFlow: prev?.water_flow != null ? Number(prev.water_flow) : null,
        })
     

       
        const updated = await tx.measurement.update({
          where: { measurement_id },
          data: {

            ...patch,
            source:'MANUAL',
            pressure_psig: derived.pressure_psig,
            temp_f:        derived.temp_f,
            oil_rate:      derived.oil_rate,
            water_rate:    derived.water_rate,
          },
        })
        updatedRows.push(updated)

        
        const nextRow = await tx.measurement.findFirst({
          where: {
            stage_id: current.stage_id,
            well_id:  current.well_id,
            timestamp: { gt: current.timestamp },
          },
          orderBy: { timestamp: 'asc' },
          select: {
            measurement_id: true,
            timestamp:true,
            pressure: true, temperature: true, 
            oil_flow: true, water_flow: true,
          },
        })

        if (nextRow) {
         
          const nextDerived = computeDerivedFields({
            rawPressure:      nextRow.pressure   != null ? Number(nextRow.pressure)   : null,
            rawTemp:          nextRow.temperature!= null ? Number(nextRow.temperature): null,
            rawOilFlow:       nextRow.oil_flow   != null ? Number(nextRow.oil_flow)   : null,
            rawWaterFlow:     nextRow.water_flow != null ? Number(nextRow.water_flow) : null,
            prevRawOilFlow:   nextOilFlow        != null ? Number(nextOilFlow)        : null,
            prevRawWaterFlow: nextWaterFlow      != null ? Number(nextWaterFlow)      : null,
          })

          await tx.measurement.update({
            where: { measurement_id: nextRow.measurement_id },
            data: {             
              oil_rate:   nextDerived.oil_rate,
              water_rate: nextDerived.water_rate,
            },
          })
          if (current.well_id) {
            const d1 = dayjs.tz(nextRow.timestamp, 'Africa/Tunis').format('YYYY-MM-DD')
            affected.add(JSON.stringify({ well_id: current.well_id, calDayStr: d1 }))
          }
        }
        if (current.well_id) {
           const d0 = dayjs.tz(current.timestamp, 'Africa/Tunis').format('YYYY-MM-DD')
           affected.add(JSON.stringify({ well_id: current.well_id, calDayStr: d0 }))
          }

      }

      return { updatedRows, affected: Array.from(affected) }
    })
    
    for (const s of results.affected) {
      const { well_id, calDayStr } = JSON.parse(s)
      await enqueueCalendarDay(well_id, calDayStr, 'sync')
    }

    return res.json({
      updatedCount: results.updatedRows.length,
      measurementIds: results.updatedRows.map(m => m.measurement_id),
    })
  } catch (error) {
    console.error('updateMeasurements error:', error)
    return res.status(400).json({ error: error.message })
  }
}

// DELETE /measurements/:id
// Delete a single measurement by its measurement_id
export async function deleteMeasurement(req, res) {
  const { id } = req.params;
  try {
// fetch context first
    const row = await db.Connection.measurement.findUnique({
        where: { measurement_id: id },
        select: { measurement_id: true, stage_id: true, well_id: true, timestamp: true }
      })
      if (!row) return res.status(204).send()
  
      const prev = await db.Connection.measurement.findFirst({
        where: { stage_id: row.stage_id, well_id: row.well_id, timestamp: { lt: row.timestamp } },
        orderBy: { timestamp: 'desc' },
        select: { oil_flow: true, water_flow: true }
      })
      const next = await db.Connection.measurement.findFirst({
        where: { stage_id: row.stage_id, well_id: row.well_id, timestamp: { gt: row.timestamp } },
        orderBy: { timestamp: 'asc' },
        select: { measurement_id: true, timestamp: true, pressure: true, temperature: true, oil_flow: true, water_flow: true }
      })
  
      await db.Connection.$transaction(async (tx) => {
        await tx.measurement.delete({ where: { measurement_id: id } })
        // keep NEXT row's rates consistent (current − prev changed)
        if (next) {
          const nextDerived = computeDerivedFields({
            rawPressure:      next.pressure    != null ? Number(next.pressure)    : null,
            rawTemp:          next.temperature != null ? Number(next.temperature) : null,
            rawOilFlow:       next.oil_flow    != null ? Number(next.oil_flow)    : null,
            rawWaterFlow:     next.water_flow  != null ? Number(next.water_flow)  : null,
            prevRawOilFlow:   prev?.oil_flow   != null ? Number(prev.oil_flow)    : null,
            prevRawWaterFlow: prev?.water_flow != null ? Number(prev.water_flow)  : null,
          })
          await tx.measurement.update({
            where: { measurement_id: next.measurement_id },
            data: { oil_rate: nextDerived.oil_rate, water_rate: nextDerived.water_rate }
          })
        }
      })
  
      // SYNC aggregation for current day (+ next day if present)
      if (row.well_id) {
        const d0 = dayjs.tz(row.timestamp, 'Africa/Tunis').format('YYYY-MM-DD')
        await enqueueCalendarDay(row.well_id, d0, 'sync')
        if (next) {
          const d1 = dayjs.tz(next.timestamp, 'Africa/Tunis').format('YYYY-MM-DD')
          await enqueueCalendarDay(row.well_id, d1, 'sync')
        }
      }
      return res.status(204).send()                                
  } catch (err) {
    console.error("deleteMeasurement error:", err);
    return res.status(400).json({ error: err.message });
  }
}


export async function lastDaySeries(req,res) {

  const {wellId,fieldId,lookbackDays }=req.query
  const ALLOWED_LOOKBACK = [7, 15, 30]
  const lookback =ALLOWED_LOOKBACK.includes(Number(lookbackDays)) ? Number(lookbackDays) : 7

  const lookbackStart=dayjs().tz( 'Africa/Tunis').subtract(lookback, 'day').startOf('day').toDate()
  let latest
  try {
   
    if (wellId){
      latest= await db.Connection.measurement.findFirst({
        where: {
          well_id: { not: null },
          well_id:String(wellId),
          timestamp:{gte:lookbackStart},


        },
        orderBy: { timestamp: 'desc' },
        select: { well_id: true, timestamp: true },
      })
    }else if (fieldId){

      latest= await db.Connection.measurement.findFirst({
        where:{ timestamp:{ gte: lookbackStart } ,  well_id: { not: null },well:{field_id:String(fieldId)}},
        orderBy: { timestamp: 'desc' },
        select: { well_id: true, timestamp: true },
      })
    }else {
      latest = await db.Connection.measurement.findFirst({
        where:{timestamp:{gte:lookbackStart}, well_id: { not: null },},
        orderBy: { timestamp: 'desc' },
        select: { well_id: true, timestamp: true },
      })

    }
    
    if (!latest) {
      return res.json({ day: null, timezone: 'Africa/Tunis', wellId: null, wellName: null, points: [] })
    }
    const latestWellId=latest.well_id

    const well=await db.Connection.well.findUnique({
      where:{well_id:latestWellId},
      select:{name:true}
    })

       const startLocal = dayjs(latest.timestamp).tz('Africa/Tunis').startOf('day')
       const endLocal   = startLocal.endOf('day')

       const rows = await db.Connection.measurement.findMany({
        where:{
          well_id:latestWellId,
          timestamp: { gte: startLocal.toDate(), lte: endLocal.toDate() },

        },
        orderBy: { timestamp: 'asc' },
        select: {
          timestamp: true,
          created_at: true,            // latest write wins per hour
          oil_rate: true,
          water_rate: true,
          gas_rate_Sm3: true,
        },
       })

           // 24 buckets, latest write wins
    const buckets = Array.from({ length: 24 }, (_, h) => ({
      hour: h, oil_rate: null, water_rate: null, gas_rate_Sm3: null, _ts: null,
    }))

    for (const m of rows) {
      const hour = dayjs(m.timestamp).tz('Africa/Tunis').hour()
      const prevTs = buckets[hour]._ts
      const curTs  = m.created_at ?? m.timestamp
      if (!prevTs || dayjs(curTs).isAfter(prevTs)) {
        buckets[hour] = {
          hour,
          // Prisma Decimal -> number
          oil_rate: m.oil_rate != null ? Number(m.oil_rate) : null,
          water_rate: m.water_rate != null ? Number(m.water_rate) : null,
          gas_rate_Sm3: m.gas_rate_Sm3 != null ? Number(m.gas_rate_Sm3) : null,
          _ts: curTs,
        }
      }
    }

    return res.json({
      day: startLocal.format('YYYY-MM-DD'),
      timezone: 'Africa/Tunis',
      wellId:  latestWellId,
      wellName: well?.name ?? String( latestWellId),
      points: buckets.map(({ _ts, ...p }) => p),
    })

    
  } catch (error) {
    console.error('lastDaySeries error', error)
    return res.status(500).json({ error: 'Unable to compute last-day series' })
  }

  
}