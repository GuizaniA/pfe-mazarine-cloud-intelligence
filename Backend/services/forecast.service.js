import dayjs from '../utils/time.js'
import db from '../utils/db.js'
import { gapFillRange } from '../utils/forecast.gapfill.js'
import { writeDeepARJSONL } from '../utils/forecast.export.js'
import env from '../config/environment.js'
import { submitProcessingJob } from './forecast.sagemaker.js'
import { SageMakerClient, DescribeProcessingJobCommand } from '@aws-sdk/client-sagemaker'



async function waitUntilProcessingFinished(jobName, { interval = 30000, maxMinutes = 60, region = env.AWS_REGION } = {}) {

  const client = new SageMakerClient({ region })
  const started = Date.now()

  while (true) {
    const resp = await client.send(new DescribeProcessingJobCommand({ ProcessingJobName: jobName }))
    const status = resp.ProcessingJobStatus
    if (status === 'Completed' || status === 'Failed' || status === 'Stopped') {
      return resp
    }
    if ((Date.now() - started) / 60000 > maxMinutes) {
      const error = new Error(`Timeout waiting for job ${jobName} after ${maxMinutes} minutes`)
      error.name = 'Forecast Processing Timeout'
      throw error
    }
    await new Promise(r => setTimeout(r, interval));
  }

}


async function triggerInternalIngest(runId, { trainStart, trainEnd, horizonDays } = {}) {

  const url = `${env.BACKEND_BASE_URL.replace(/\/+$/, '')}/internal/forecast/ingest`
  const headers = {
    'Content-Type': 'application/json',
    'x-internal-token': env.INGEST_WEBHOOK_SECRET,
  };

  const body = JSON.stringify({
    runId: String(runId),
    // pass through to satisfy non-null Prisma cols
    trainStart: trainStart ?? null,
    trainEnd: trainEnd ?? null,
    horizonDays: horizonDays ?? null,
  });

  const resp = await fetch(url, { method: 'POST', headers, body });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Ingest failed (${resp.status}): ${text || 'no body'}`);
  }
  return resp.json().catch(() => ({}));
}



export async function runForecast({ wellIds, fieldId, horizonDays, mode }) {

  let targetWellIds = []

  if (Array.isArray(wellIds) && wellIds.length) {
    // FE sends [wellId] 
    targetWellIds = wellIds.map(w => String(w))
  } else if (fieldId) {
    // optional: field-level forecast in the future
    const wells = await db.Connection.well.findMany({
      where: { field_id: fieldId },
      select: { well_id: true },
    })
    targetWellIds = wells.map(w => w.well_id)
  }


  if (!targetWellIds.length) {
    throw new Error('missing wells to forecast.')
  }



  //  Train window (Africa/Tunis)
  const trainEnd = dayjs.tz().subtract(1, 'day').endOf('day')           // up to yesterday (complete day)
  const prelimStart = trainEnd.subtract(540, 'day').startOf('day')       

  // First pass: compute availability per well and cache wide daily history
  const perWellDailyWide = new Map()
  let minAvailableDays = null

  for (const wellId of targetWellIds) {
    const dailyWide = await gapFillRange({
      wellId,
      from: prelimStart.toDate(),
      to: trainEnd.toDate(),
    })
    perWellDailyWide.set(wellId, dailyWide)

    const availableDays = dailyWide.filter(d => (d?.hours_present ?? 0) > 0).length
    if (minAvailableDays === null || availableDays < minAvailableDays) {
      minAvailableDays = availableDays
    }
  }

  const avail = minAvailableDays ?? 0

  // 4) Gate allowed horizon based on minimum availability across wells
  const maxHByAvail = (days) => {
    if (days < 14) return 0       // not enough to forecast
    if (days < 45) return 7
    if (days < 120) return 30
    if (days < 210) return 90
    if (days < 300) return 180
    return 365
  }

  const allowedMaxH = maxHByAvail(avail)
  if (allowedMaxH === 0) {
    throw new Error('Not enough history to forecast (need at least 14 days with data).')
  }

  const hRequested = Number(horizonDays || 30)
  const hFinal = Math.min(hRequested, allowedMaxH)

  // 5) Adaptive look-back based on effective horizon
  const baseLookbackByH = (h) => {
    if (h <= 7)   return 60
    if (h <= 30)  return 90
    if (h <= 90)  return 180
    if (h <= 180) return 270
    return 360
  }

  const baseLb = baseLookbackByH(hFinal)
  const effectiveLb = Math.min(avail, baseLb)

  const trainStart = trainEnd.subtract(effectiveLb, 'day').startOf('day')

  // Horizon window (start tomorrow)
  // const firstForecastDay = trainEnd.add(1, 'day').startOf('day')
  //const forecastDays = Array.from({ length: horizonDays }, (_, i) =>firstForecastDay.add(i, 'day'))


  const runTimestamp = new Date()
  const runId = Math.floor(runTimestamp.getTime() / 1000).toString()


  const isML = mode === 'SAGEMAKER'
  const runMeta = {
    model_used: isML ? 'sagemaker' : 'stub',
    run_timestamp: runTimestamp,
    horizon_days: hFinal,
    train_start: trainStart.toDate(),
    train_end: trainEnd.toDate(),
    mode: isML ? 'SAGEMAKER' : 'STUB',
    status: isML ? 'QUEUED' : 'COMPLETED',
    started_at: runTimestamp,
    completed_at: isML ? null : runTimestamp,
    error: null,
  }

  const allRows = []
  for (const wellId of targetWellIds) {

    const dailyWide = perWellDailyWide.get(wellId) || []

    const daily = dailyWide.filter(d => {
      const dt = dayjs.tz(d.date)
      return !dt.isBefore(trainStart) && !dt.isAfter(trainEnd)
    })
    
    // compute anchor per-well using its last actual day
    const lastActualTs = await getLastActualDay(wellId)
    const anchor = lastActualTs
      ? dayjs.tz(lastActualTs).add(1, 'day').startOf('day')   // start right after the latest actual day
      : dayjs.tz().startOf('day')
    // Horizon days begin at the resolved anchor
    const forecastDays = Array.from({ length: hFinal }, (_, i) =>
      dayjs.tz(anchor).add(i, 'day').startOf('day')
  )

    //  Covariates
    const actualWindows = await getActualInterventionWindows(wellId, trainStart, trainEnd)
    const plannedWindows = await getPlannedWindows(wellId, anchor, forecastDays.at(-1))

    const regByDate = new Map()
    for (const d of daily) {
      const key = dayjs.tz(d.date).format('YYYY-MM-DD')
      const inActual = isInAnyWindow(d.date, actualWindows)
      regByDate.set(key, {
        hours_ratio: safeRatio(d.hours_present, 24),
        in_intervention: inActual ? 1 : 0,
        planned_intervention: 0, // planned applies in the future horizon only
        planned_strength: 1.0,
      })
    }

    // Prepare planned flags for the horizon dates
    const plannedMapFuture = buildPlannedInterventionFlags(forecastDays, plannedWindows)

    const obs = daily.filter(d => !d.is_gap && (d.hours_present ?? 0) > 0)
    const sumOil = obs.reduce((a, d) => a + Number(d.oil_bbl || 0), 0)
    const sumGas = obs.reduce((a, d) => a + Number(d.gas || 0), 0)
    const sumWater = obs.reduce((a, d) => a + Number(d.water || 0), 0)
    const structuralZero = {
      oil: sumOil === 0,
      gas: sumGas === 0,
      water: sumWater === 0,
    }


    const windowW = chooseWindow(obs.length)
    const baseline = {
      oil: movingAverage(obs.map(x => Number(x.oil_bbl || 0)), windowW),
      gas: movingAverage(obs.map(x => Number(x.gas || 0)), windowW),
      water: movingAverage(obs.map(x => Number(x.water || 0)), windowW),
    }

    // Stddev for oil bands
    const oilStd = stddev(obs.map(x => Number(x.oil_bbl || 0)).slice(-windowW))
    const defaultOil = baseline.oil
    const defaultGas = baseline.gas
    const defaultWater = baseline.water


    // Produce horizon rows (apply factors for planned/actual future days)
    for (const d of forecastDays) {
      const dateStr = dayjs.tz(d).format('YYYY-MM-DD')

      const damp = dampeningForDay({
        date: d,
        inActual: false, // future: actual windows typically none; if there are any overlapping, apply below
        plannedFlag: plannedMapFuture.get(dateStr)?.flag ?? 0,
        plannedStatus: plannedMapFuture.get(dateStr)?.status ?? 'PRODUCING',
      })

      // Start from baseline; override to 0 for structural zeros
      const yOil = structuralZero.oil ? 0 : defaultOil * damp
      const yGas = structuralZero.gas ? 0 : defaultGas * damp
      const yWater = structuralZero.water ? 0 : defaultWater * damp

      const lower = Math.max(0, yOil - oilStd)
      const upper = yOil + oilStd

      allRows.push({
        well_id: wellId,
        forecast_date: d.toDate(),
        predicted_oil: round3(yOil),
        predicted_gas: round3(yGas),
        predicted_water: round3(yWater),
        lower_bound: round3(lower),
        upper_bound: round3(upper),
        ...runMeta,
      })
    }

    try {
      if (runMeta.mode === 'SAGEMAKER') {

        // build targets: actual -> value; intervention -> 0; missing -> null ---
        const isInterv = (d) => isInAnyWindow(d.date, actualWindows)
        const targetOilFull = daily.map(d => ((d?.hours_present ?? 0) > 0 ? Number(d.oil_bbl ?? 0) : (isInterv(d) ? 0 : null)))
        const targetGasFull = daily.map(d => ((d?.hours_present ?? 0) > 0 ? Number(d.gas ?? 0) : (isInterv(d) ? 0 : null)))
        const targetWatFull = daily.map(d => ((d?.hours_present ?? 0) > 0 ? Number(d.water ?? 0) : (isInterv(d) ? 0 : null)))
        const hoursRatioFull = daily.map(d => safeRatio(d?.hours_present ?? 0, 24))
        const inIntervFull = daily.map(d => (isInterv(d) ? 1 : 0))

        // trim to last actual (hours_present > 0) so no zero/NaN tail is exported ---
        let lastActualIdx = -1
        for (let i = daily.length - 1; i >= 0; i--) {
          if ((daily[i]?.hours_present ?? 0) > 0) { lastActualIdx = i; break }
        }
        const sliceEnd = lastActualIdx >= 0 ? (lastActualIdx + 1) : 0
        const targetOil = targetOilFull.slice(0, sliceEnd)
        const targetGas = targetGasFull.slice(0, sliceEnd)
        const targetWater = targetWatFull.slice(0, sliceEnd)
        const hours_ratio = hoursRatioFull.slice(0, sliceEnd)
        const in_intervention = inIntervFull.slice(0, sliceEnd)

        await writeDeepARJSONL({
          wellId,
          runId,
          mode: runMeta.mode,
          start: dayjs.tz(daily[0]?.date || trainStart).format('YYYY-MM-DD'),
          targetOil,
          targetGas,
          targetWater,
          dynamic: { hours_ratio, in_intervention },
        })
        console.log('SM gate', {
          ENABLE_SAGEMAKER: process.env.ENABLE_SAGEMAKER,
          hasRole: !!process.env.SAGEMAKER_ROLE_ARN,
          hasImage: !!process.env.SM_IMAGE_URI
        });

      }

    } catch (error) {
      console.error('writeDeepARJSONL warning for well', wellId, error.message || error)
    }
  }
  if (runMeta.mode === 'STUB' && allRows.length) {
    await db.Connection.$transaction(async (tx) => {
      await tx.forecastResult.createMany({ data: allRows, skipDuplicates: true })
    })
  }

  // If SAGEMAKER enabled, submit job once per run (after we’ve written JSONL for all wells)
  if (runMeta.mode === 'SAGEMAKER' && String(env.ENABLE_SAGEMAKER).toLowerCase() === 'true') {
    try {
      const submit = await submitProcessingJob({ runId, horizonDays: hFinal })
      const jobName = submit.jobName || `forecast-proc-${runId}`;
      (async () => {
        try {
          console.log('Sage Maker tracking job until completion:', jobName);
          const final = await waitUntilProcessingFinished(jobName, {
            intervalMs: 30000,
            maxMinutes: 30,
            region: env.AWS_REGION,
          });
          console.log(' Sage Maker Final status:', final.ProcessingJobStatus, 'Job:', jobName);
          if (final.ProcessingJobStatus === 'Completed') {
            try {
              const ingest = await triggerInternalIngest(runId, { trainStart: runMeta.train_start, trainEnd: runMeta.train_end, horizonDays:runMeta.horizon_days });
              console.log('Sage Maker prediction.csv db persisting finished!', { runId, inserted: ingest?.inserted, out: ingest });
            } catch (error) {
              console.error('Sage Maker db persisting error!', error);
            }

          } else {
            console.error('Sage Maker Job failed/stopped:', {
              jobName,
              status: final.ProcessingJobStatus,
              failure: final.FailureReason,
            });
          }
        } catch (error) {
          console.error('Sage MakerPoller error:', error);
        }
      })();

    } catch (error) {
      console.error('submitProcessingJob failed:', error?.message || error)
      runMeta.status = 'FAILED'
    }

  }

  //  Return run summary
  return {
    runId,
    runTimestamp: runMeta.run_timestamp,
    mode: runMeta.mode,
    status: runMeta.status,
    modelUsed: runMeta.model_used,
    horizonDays: hFinal,
    trainStart: runMeta.train_start,
    trainEnd: runMeta.train_end,    
    startedAt: runMeta.started_at,   
    completedAt: runMeta.completed_at,
    wellsProcessed: targetWellIds.length,
    dates: {
      from: allRows.length ? allRows[0].forecast_date : dayjs.tz().toDate(),
      to: allRows.length ? allRows[allRows.length - 1].forecast_date : dayjs.tz().toDate(),
    },
  }

}


//get actual intervention window from intervention Report
async function getActualInterventionWindows(wellId, start, end) {
  const interventions = await db.Connection.intervention.findMany({
    where: { well_id: wellId, affects_production: true },
    select: {
      intervention_id: true,
      interventionReport: { select: { actual_start: true, actual_end: true } }
    }

  })

  const timeWin = []

  for (const it of interventions) {
    const a = it?.interventionReport?.actual_start
    const b = it?.interventionReport?.actual_end
    if (!a || !b) continue
    const s = dayjs.tz(a).startOf('day')
    const e = dayjs.tz(b).endOf('day')
    if (e.isBefore(start) || s.isAfter(end)) continue
    timeWin.push([s, e])
  }

  return timeWin

}


// get the last actual production day for a well 
async function getLastActualDay(wellId) {

  const rec = await db.Connection.productionRecord.findFirst({
    where: { well_id: wellId, hours_present: { gt: 0 } },
    orderBy: { timestamp: 'desc' },
    select: { timestamp: true },
  })
  return rec ? rec.timestamp : null
}

// get planned time windows for future forecast and include well status  
async function getPlannedWindows(wellId, horizonStart, horizonEnd) {

  const interventions = await db.Connection.intervention.findMany({
    where: { well_id: wellId },
    select: {
      scheduled_start: true,
      scheduled_end: true,
      planned_well_status: true
    }
  })

  const timeWin = []
  for (const i of interventions) {
    const s = i?.scheduled_start ? dayjs.tz(i.scheduled_start).startOf('day') : null
    const e = i?.scheduled_end ? dayjs.tz(i.scheduled_end).endOf('day') : null
    // only if intersects the forecast horizon
    if (e.isBefore(horizonStart) || s.isAfter(horizonEnd)) continue
    timeWin.push({ s, e, status: i.planned_well_status || 'PRODUCING' })
  }

  return timeWin
}

//build planned intervention timewindow flag: if forecast day within intervention window flag 1 else flag 0

function buildPlannedInterventionFlags(forecastDays, plannedWindows) {

  const map = new Map()

  for (const d of forecastDays) {
    const ds = dayjs.tz(d).format('YYYY-MM-DD')
    let flag = 0
    let status = 'PRODUCING'
    for (const w of plannedWindows) {
      if (!d.isBefore(w.s) && !d.isAfter(w.e)) {
        flag = 1
        status = w.status
        break
      }

    }

    map.set(ds, { flag, status })
  }
  return map

}

function chooseWindow(observedCount) {
  // If we have less than 14 data points
  if (observedCount < 14)
    return Math.max(1, Math.min(7, observedCount))

  // If we have between 14-29 data points  
  if (observedCount < 30) return 14

  // If we have 30+ data points
  return 28
}

function movingAverage(arr, W) {
  const last = arr.slice(-W)
  if (!last.length) return 0
  const sum = last.reduce((a, v) => a + Number(v || 0), 0)
  return sum / last.length
}

function stddev(arr) {
  const x = arr.filter(v => Number.isFinite(Number(v)))
  const n = x.length
  if (n < 2) return 0
  const mean = x.reduce((a, v) => a + Number(v), 0) / n
  const v = x.reduce((a, v) => a + Math.pow(Number(v) - mean, 2), 0) / (n - 1)
  return Math.sqrt(v)
}

function safeRatio(num, den) {
  const n = Number(num || 0)
  const d = Number(den || 0)
  return d > 0 ? n / d : 0
}


// setting a factor in [0..1] for the day , how intervention will impact forecast
/* 
if for a day well is undergoing maintenance (current intervention): factor = factor * ACTUAL_FACTOR

if for a day the well has an intervention planned (future status change): factor = factor * planned status factor

if both current intervention and planned intervention exist: use both to update factor
*/
function dampeningForDay({ date, inActual, plannedFlag, plannedStatus }) {

  const ACTUAL_FACTOR = 0.6
  const map = {
    SHUT_IN: 0.2,
    MAINTENANCE: 0.6,
    ABANDONED: 0.0,
    DRILLING: 0.2,
    COMPLETED: 0.8,
    PRODUCING: 1.0,
    NEW: 0.3,
  }
  let factor = 1.0
  if (inActual) factor *= ACTUAL_FACTOR
  if (plannedFlag) factor *= (map[plannedStatus] ?? 0.8)
  return Math.max(0, Math.min(1, factor))
}


function isInAnyWindow(date, windows) {
  const d = dayjs.tz(date)
  return windows.some(([s, e]) => !d.isBefore(s) && !d.isAfter(e))
}

function round3(x) {
  return Math.round(Number(x || 0) * 1000) / 1000
}