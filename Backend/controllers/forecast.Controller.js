import db from '../utils/db.js'
import dayjs from '../utils/time.js'
import * as forecastService from '../services/forecast.service.js'
import { S3Client, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3'
import { parse as parseCsv } from 'csv-parse/sync'
import env from '../config/environment.js'
import {SageMakerClient,DescribeProcessingJobCommand} from '@aws-sdk/client-sagemaker'


//Get forecast status Job 
export async function getForecastJobStatus(req,res) {

  try {
    const {runId}=req.params
    if (!runId || !/^\d{10}$/.test(String(runId))) {
      return res.status(400).json({ message: 'invalid runId (expect epoch seconds)' })
    }

    const runTs =new Date(Number(runId)*1000)
    const { wellId, fieldId, mode } = req.query
    const modeParam = (mode ?? '').toString().toUpperCase()
    const modeFilter = modeParam === 'SAGEMAKER' ? 'SAGEMAKER' : modeParam === 'STUB' ? 'STUB' : undefined

    const sm =new SageMakerClient({region:env.AWS_REGION})

    const jobName=`forecast-proc-${runId}`

    let smStatus='Unknown'
    let failureReason = null
    let startedAt = null
    let completedAt = null
    try {
      const resp=await sm.send(new DescribeProcessingJobCommand({ProcessingJobName:jobName}))
      smStatus = resp.ProcessingJobStatus || 'Unknown'
      failureReason = resp.FailureReason || null
      startedAt = resp.ProcessingStartTime ?? resp.CreationTime ?? null
      completedAt = resp.ProcessingEndTime ?? null

    } catch (error) {
     
    }
    return res.status(200).json({
      runId: String(runId),
      smStatus,              
      failureReason,        
      startedAt,             
      completedAt,           
    })

  } catch (error) {
    console.error('getForecastJobStatus error', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
  
}


//Post forecast job to AWS Sagemaker
export async function createForecastJob(req,res) {

    try {
        const {wellIds,fieldId,horizonDays}=req.body
        const mode = (req.body.mode ?? 'STUB').toString().toUpperCase()

        if ((!Array.isArray(wellIds) || wellIds.length === 0) && !fieldId) {
            return res.status(400).json({ message: 'missing wellIds array or fieldId!' })
          }

          const allowed=[7,30,90,180,365]

          const horizon = allowed.includes(Number(horizonDays))? Number(horizonDays) :  30
          
          const modeStr = String(mode || 'stub').toUpperCase()
          const resolvedMode = modeStr === 'SAGEMAKER' ? 'SAGEMAKER' : 'STUB'

          const summary = await forecastService.runForecast({ wellIds,fieldId,horizonDays: horizon, mode: resolvedMode })

          return res.status(200).json({...summary,anchorStart: summary?.dates?.from ?? null,horizonEnd:  summary?.dates?.to   ?? null})

    } catch (error) {
        console.error('createForecastJob error:', error)
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}

export async function getForecastRunByTimestamp(req, res) {
  try {
    const { runTimestamp } = req.params
    if (!runTimestamp) return res.status(400).json({ message: 'missing runTimestamp!' })

    // exact match on run_timestamp (use the timestamp you returned from POST)
    const rows = await db.Connection.forecastResult.findMany({
      where: { run_timestamp: new Date(runTimestamp) },
      orderBy: { forecast_date: 'asc' },
    })

    if (!rows.length) return res.status(404).json({ message: 'Run not found!' })

    // derive a compact summary
    const meta = rows[0]
    const wellIds = Array.from(new Set(rows.map(r => r.well_id)))
    const from = rows[0].forecast_date
    const to = rows[rows.length - 1].forecast_date

    const summary = {
      runTimestamp: meta.run_timestamp,
      mode: meta.mode || 'STUB',
      status: meta.status || 'COMPLETED',
      modelUsed: meta.model_used,
      horizonDays: meta.horizon_days ?? null,
      trainStart: meta.train_start ?? null,
      trainEnd: meta.train_end ?? null,
      startedAt: meta.started_at ?? null,
      completedAt: meta.completed_at ?? null,
      wellsProcessed: wellIds.length,
      dates: { from, to },
    }

    return res.status(200).json(summary)
  } catch (error) {
    console.error('getForecastRunByTimestamp error', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}


export async function getForecastResults(req, res) {
  try {
    const { wellId, fieldId } = req.query
    const fromStr = req.query.from ?? null   
    const toStr   = req.query.to   ?? null 

    const modeParam =(req.query.mode ?? '').toString().toUpperCase() || null
    const modeFilter = modeParam === 'SAGEMAKER' ? 'SAGEMAKER': modeParam === 'STUB' ? 'STUB': null


    const latest = req.query.latest == null ? true : ['1','true','TRUE','True'].includes(String(req.query.latest))

    const granularity = (req.query.granularity || 'daily').toLowerCase()

    if (!wellId && !fieldId) {
      return res.status(400).json({ message: 'Provide wellId or fieldId.' })
    }
    if (granularity !== 'daily' && granularity !== 'monthly') {
      return res.status(400).json({ message: "granularity must be 'daily' or 'monthly'." })
    }
    
    if (fieldId && granularity === 'daily') {
      return res.status(400).json({ message: 'Field-level daily forecast is not supported. Use monthly instead !' })
       }

    const from = fromStr ? dayjs.tz(fromStr).startOf('day').toDate() : null
    const to = toStr ? dayjs.tz(toStr).endOf('day').toDate() : null

    //  date filter to insert into db query
    const dateFilter = from || to ? {
      forecast_date: {
        ...(from ? { gte: from } : {}),
        ...(to ? { lte: to } : {}),
      }
    } : {}

    // get by well
    if (wellId) {
      let runTs = null
      if (latest) {
        const last = await db.Connection.forecastResult.findFirst({
          where: { 
            well_id: wellId,
            ...(modeFilter ? { mode: modeFilter } : {}),
          
          },
          select: { run_timestamp: true },
          orderBy: { run_timestamp: 'desc' },
        })
        if (!last) return res.status(200).json([]) // no forecasts yet
        runTs = last.run_timestamp
      }

      const rows = await db.Connection.forecastResult.findMany({
        where: {
          well_id: wellId,
          ...(latest ? { run_timestamp: runTs } : {}),
          ...(modeFilter ? { mode: modeFilter } : {}),
          ...dateFilter,
        },
        orderBy: { forecast_date: 'asc' },
      })

      if (granularity === 'daily') return res.status(200).json(rows)

      // monthly aggregation (oil/water = sum of daily; gas = average of daily )
      const byMonth = new Map()
      for (const r of rows) {
        const m = dayjs.tz(r.forecast_date).format('YYYY-MM')
        const prev = byMonth.get(m) || { oil: 0, gasSum: 0, water: 0,days:0 }
        byMonth.set(m, {
          oil: prev.oil + Number(r.predicted_oil),
          gasSum: prev.gasSum + Number(r.predicted_gas),
          water: prev.water + Number(r.predicted_water),
          days:prev.days+1
        })
      }
      const out = Array.from(byMonth.entries()).map(([month, v]) => ({
        month,
        oil:   v.oil,
        water: v.water,
        gas:   v.days ? v.gasSum / v.days : 0,   // average daily Sm³/h
        well_id: wellId,
        lower_bound: null,
        upper_bound: null,
        run_timestamp: latest ? runTs : null,
        }))
      return res.status(200).json(out)
    }

    // by FIELD: aggregate  across the field’s wells
    //  get wells in field
    const wells = await db.Connection.well.findMany({
      where: { field_id: fieldId },
      select: { well_id: true },
    })
    const ids = wells.map(w => w.well_id)
    if (!ids.length) return res.status(200).json([])

    // if latest=true, figure latest run per well
    let latestMap = null
    if (latest) {
      latestMap = new Map()
     
      for (const id of ids) {
        const last = await db.Connection.forecastResult.findFirst({
          where: { well_id: id,
            ...(modeFilter ? { mode: modeFilter } : {}),
           },
          select: { run_timestamp: true },
          orderBy: { run_timestamp: 'desc' },
        })
        if (last) latestMap.set(id, last.run_timestamp)
      }
      if (!latestMap.size) return res.status(200).json([])
    }

    //  date filtered rows, then filter  to per-well latest 
    const allRows = await db.Connection.forecastResult.findMany({
      where: {
        well_id: { in: ids },
        ...(modeFilter ? { mode: modeFilter } : {}),
        ...dateFilter,
      },
      orderBy: [{ forecast_date: 'asc' }, { well_id: 'asc' }],
    })

    const rows = latest
      ? allRows.filter(r => latestMap.get(r.well_id)?.getTime() === r.run_timestamp.getTime())
      : allRows


    // monthly (sum of daily in Africa/Tunis months by fieldId)
    const byMonth = new Map()
    for (const r of rows) {
      const m = dayjs.tz(r.forecast_date).format('YYYY-MM')
      const prev = byMonth.get(m) || { oil: 0,  water: 0,gasSum: 0, days: 0 }
      byMonth.set(m, {
        oil:   prev.oil   + Number(r.predicted_oil),
        water: prev.water + Number(r.predicted_water),
        gasSum: prev.gasSum + Number(r.predicted_gas),
        days:   prev.days   + 1,
      })
    }
    const out = Array.from(byMonth.entries()).map(([month, v]) => ({
      month,
      oil:   v.oil,
      water: v.water,
      gas:   v.days ? v.gasSum / v.days : 0,     // average daily Sm³/h across wells/days
      field_id: fieldId,
      lower_bound: null,
      upper_bound: null,
      run_timestamp: latest ? 'per-well-latest' : null,
      }))
    return res.status(200).json(out)

  } catch (error) {
    console.error('getForecastResults error', error)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

export async function ingestForecastResults(req,res) {

  try {
    const runId=String(req.body?.runId || {} ).trim()
    const bodyTrainStart = req.body?.trainStart ? new Date(req.body.trainStart) : null
    const bodyTrainEnd   = req.body?.trainEnd   ? new Date(req.body.trainEnd)   : null
    const bodyHorizon    = Number.isFinite(Number(req.body?.horizonDays)) ? Number(req.body.horizonDays) : null

    if (!runId || !/^\d{10}$/.test(runId)) {
      return res.status(400).json({ message: 'runId missing !' })
    }

    const runTimestamp = new Date(Number(runId) * 1000)

    //where sagemaker wrote the results

    const prefix = `${String(env.SM_OUTPUT_PREFIX || 'forecast-output/').replace(/\/?$/, '/')}${runId}/` 
    const Bucket=env.S3_BUCKET_NAME
    const region=env.AWS_REGION

    if (!Bucket || !region) {
      return res.status(500).json({ message: 'S3 config missing :S3_BUCKET_NAME/AWS_REGION!' })

    }

    const s3 = new S3Client({ region })

    const listed =await s3.send(new ListObjectsV2Command ({ Bucket, Prefix: prefix}))
    const objects = (listed.Contents || []).filter(o => o.Size > 0)
    if (!objects.length) {
      return res.status(409).json({ message: `No outputs found at s3://${Bucket}/${prefix}` })
    }

     //  Pull & parse files (CSV or JSONL)
    const rows=[]
    for (const obj of objects){

      const Key = obj.Key
      const isCsv = Key.endsWith('.csv')
      const isJsonl = Key.endsWith('.jsonl')
      if (!isCsv && !isJsonl) continue
      const body =await s3.send(new GetObjectCommand({Bucket,Key}))
      const text =await streamToString(body.Body)

      if (isCsv){
        const recs = parseCsv(text, {columns:true,skip_empty_lines:true, trim:true})
        for (const r of recs){
          const record =normalizeRecord (r,runTimestamp)
          if (record){
            rows.push(record)
          } 
        }
      }else{
        for (const line of text.split(/\r?\n/)){
          const trimmed=line.trim()
          if (!trimmed) continue 
          let obj
          try {
            { obj = JSON.parse(trimmed) } 
          } catch (error) {
            continue
          }
          const record = normalizeRecord(obj,runTimestamp)
          if (record){
            rows.push(record)
          } 
        }
      }
    }

      if (!rows.length) {
        return res.status(409).json({ message: `No parsable predictions found !` })
      }

      //deduplicate

      const map=new Map()

      for(const r of rows){
        const k = `${r.well_id}::${dayjs.tz(r.forecast_date).format('YYYY-MM-DD')}`
        if (!map.has(k)) map.set(k, r)
      }
      const dedup = Array.from(map.values())

      //add medata to persist into db
      const completedAt = new Date()

     // derive  train window if not null:
      const minForecastDate = new Date(Math.min(...dedup.map(r => r.forecast_date.getTime())))
      const fallbackTrainEnd = dayjs.tz(minForecastDate).subtract(1, 'day').endOf('day').toDate()
      const fallbackTrainStart = dayjs.tz(fallbackTrainEnd).subtract(180, 'day').startOf('day').toDate()
     
  
  const meta = {
        model_used: 'sagemaker',
        mode: 'SAGEMAKER',
        status: 'COMPLETED',
        run_timestamp: runTimestamp,
        started_at: runTimestamp,   // best-effort
        completed_at: completedAt,
        
        horizon_days: bodyHorizon ?? null,
        // ensure non-null to satisfy Prisma schema
        train_start: bodyTrainStart ?? fallbackTrainStart,
        train_end:   bodyTrainEnd   ?? fallbackTrainEnd,
        error: null,
      }



      const toInsert = dedup.map(r => ({ ...r, ...meta }))
      await db.Connection.$transaction(async (tx) => {
        await tx.forecastResult.createMany({ data: toInsert, skipDuplicates: true })
      })
  
      return res.status(200).json({ ok: true, runId, inserted: toInsert.length })



  } catch (error) {
    console.error('ingestForecastResults error', error)
    return res.status(500).json({  error:'Internal server error' })
  }
  
}


function normalizeRecord(src, runTimestamp) {
  // well id
  const well = src.well_id ?? src.wellId ?? src.well ?? null
  // date (YYYY-MM-DD preferred)
  const dateStr = src.date ?? src.forecast_date ?? src.forecastDate ?? null
  if (!well || !dateStr) return null

  // numbers (tolerate alt keys)
  const oil   = finitNum(src.predicted_oil ?? src.oil)
  const gas   = finitNum(src.predicted_gas ?? src.gas)
  const water = finitNum(src.predicted_water ?? src.water)
  const lower = finitNum(src.lower_bound ?? src.lower)
  const upper = finitNum(src.upper_bound ?? src.upper)
  const gasLower   = finitNum(src.gas_lower   ?? src.gasLower   ?? null)
  const gasUpper   = finitNum(src.gas_upper   ?? src.gasUpper   ?? null)
  const waterLower = finitNum(src.water_lower ?? src.waterLower ?? null)
  const waterUpper = finitNum(src.water_upper ?? src.waterUpper ?? null)

  // normalize calendar-day in Africa/Tunis
  const forecast_date = dayjs.tz(String(dateStr), 'Africa/Tunis').startOf('day').toDate()

  return {
    well_id: well,
    forecast_date,
    predicted_oil: oil ?? 0,
    predicted_gas: gas ?? 0,
    predicted_water: water ?? 0,
    lower_bound: lower ?? 0,
    upper_bound: upper ?? 0,
    gas_lower_bound:   gasLower ?? null,
    gas_upper_bound:   gasUpper ?? null,
    water_lower_bound: waterLower ?? null,
    water_upper_bound: waterUpper ?? null,
    run_timestamp: runTimestamp,
  }
}

function finitNum(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

async function streamToString(stream) {
  if (typeof stream?.transformToString === 'function') {
    return stream.transformToString()
  }
  return new Promise((resolve, reject) => {
    const chunks = []
    stream.on('data', (c) => chunks.push(c))
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    stream.on('error', reject)
  })
}


// List historical runs (grouped by run_timestamp), optionally filtered by wellId/mode
export async function listForecastRuns(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1)
    const pageSize = Math.min(Math.max(1, parseInt(req.query.pageSize) || 25), 200)

    const wellId = req.query.wellId || undefined
    const modeParam = (req.query.mode ?? '').toString().toUpperCase()
    const modeFilter = modeParam === 'SAGEMAKER' ? 'SAGEMAKER' : modeParam === 'STUB' ? 'STUB' : undefined

    // Pull minimal fields and join well name (so we can surface it when wellId is filtered)
    const rows = await db.Connection.forecastResult.findMany({
      where: {
        ...(wellId ? { well_id: wellId } : {}),
        ...(modeFilter ? { mode: modeFilter } : {}),
      },
      select: {
        run_timestamp: true,
        well_id: true,
        status: true,
        mode: true,
        model_used: true,
        horizon_days: true,
        train_start: true,
        train_end: true,
        started_at: true,
        completed_at: true,
        forecast_date: true,
        well: { select: { name: true } },
      },
      orderBy: [{ run_timestamp: 'desc' }, { forecast_date: 'asc' }],
    })

    if (!rows.length) {
      res.setHeader('X-Total-Count', '0')
      return res.status(200).json({ items: [], page, pageSize, total: 0 })
    }

    // Group by run_timestamp
    const byRun = new Map() // key: epoch ms
    for (const r of rows) {
      const k = `${r.run_timestamp.getTime()}|${r.well_id}`
      let g = byRun.get(k)
      if (!g) {
        g = {
          runTimestamp: r.run_timestamp,
          wells: new Set(),
          statuses: new Set(),
          modes: new Set(),
          modelUsed: r.model_used ?? 'sagemaker',
          horizonDays: r.horizon_days ?? null,
          trainStart: r.train_start ?? null,
          trainEnd: r.train_end ?? null,
          startedAt: r.started_at ?? r.run_timestamp,
          completedAt: r.completed_at ?? null,
          from: r.forecast_date,
          to: r.forecast_date,
          wellId: r.well_id,
          wellName: r.well?.name ?? null,  
        }
        byRun.set(k, g)
      }
      g.wells.add(r.well_id)
      g.statuses.add(r.status)
      if (r.mode) g.modes.add(r.mode)
      if (r.forecast_date < g.from) g.from = r.forecast_date
      if (r.forecast_date > g.to)   g.to   = r.forecast_date
      if (r.started_at && (!g.startedAt || r.started_at < g.startedAt)) g.startedAt = r.started_at
      if (r.completed_at && (!g.completedAt || r.completed_at > g.completedAt)) g.completedAt = r.completed_at
      if (wellId && !g.wellName) g.wellName = r.well?.name ?? null
    }

    // Build list and sort desc by runTimestamp
    const all = Array.from(byRun.values()).map(g => {
      const statuses = Array.from(g.statuses)
      let overall = 'COMPLETED'
      if (statuses.includes('FAILED')) overall = 'FAILED'
      else if (statuses.includes('RUNNING')) overall = 'RUNNING'
      else if (statuses.includes('QUEUED'))  overall = 'QUEUED'

      let mode = 'STUB'
      if (g.modes.has('SAGEMAKER')) mode = 'SAGEMAKER'
      else if (g.modes.has('STUB')) mode = 'STUB'

      return {
        runTimestamp: g.runTimestamp,
        wellId: g.wellId,
        wellName: g.wellName,  
        mode,
        status: overall,
        modelUsed: g.modelUsed,
        horizonDays: g.horizonDays,
        trainStart: g.trainStart,
        trainEnd: g.trainEnd,
        startedAt: g.startedAt,
        completedAt: g.completedAt,
        wellsProcessed: 1,
        dates: { from: g.from, to: g.to },
       
        
      }
    }).sort((a, b) => b.runTimestamp.getTime() - a.runTimestamp.getTime())

    const total = all.length
    const start = (page - 1) * pageSize
    const items = all.slice(start, start + pageSize)

    res.setHeader('X-Total-Count', String(total))
    return res.status(200).json({ items, page, pageSize, total })
  } catch (err) {
    console.error('listForecastRuns error', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

