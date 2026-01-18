import db from '../utils/db.js'
import dayjs from '../utils/time.js'

const BBL_PER_M3 = 6.28981077 

function dayWindow(dayStart) {
  const start = dayjs.tz(dayStart, 'Africa/Tunis').startOf('day')
  const end   = start.add(1, 'day')
  return { start: start.toDate(), end: end.toDate() }
}

export async function aggregateMeasurements(measurementIds) {

   
    const rows = await db.Connection.measurement.findMany({
      where: { measurement_id: { in: measurementIds }, separator_stage: { sequence: 1 } },
      select: { well_id: true, timestamp: true },
    })
  
    
    const affected = new Set()
    for (const r of rows) {
      if (!r.well_id) continue
      const dayStr = dayjs.tz(r.timestamp, 'Africa/Tunis').format('YYYY-MM-DD')
      affected.add(JSON.stringify({ well_id: r.well_id, dayStr }))
    }
  
    
    const done = []
    for (const s of affected) {
      const { well_id, dayStr } = JSON.parse(s)
      await aggregateCalendarDay({ wellId: well_id, dayStart: dayStr })
      done.push({ well_id, day: dayStr })
    }
    return done

}

export async function aggregateCalendarDay({ wellId, dayStart }) {
  const { start, end } = dayWindow(dayStart)

  // fetch measurements by well (sequence=1)  in a time window
  const rows = await db.Connection.measurement.findMany({
    where: {
      well_id: wellId,
      timestamp: { gte: start, lt: end },
      separator_stage: { sequence: 1 }  
    },
    orderBy: [{ timestamp: 'asc' }, { created_at: 'desc' }],
    select: {
      timestamp: true, source: true, created_at: true,
      oil_rate: true, water_rate: true, gas_rate_Sm3: true
    }
  })

  // Group by local hour 
  const keptByHour = new Map() // 'YYYY-MM-DD HH' -> row
  for (const r of rows) {
    const key = dayjs.tz(r.timestamp, 'Africa/Tunis').format('YYYY-MM-DD HH')
    const prev = keptByHour.get(key)
    if (!prev || r.created_at > prev.created_at) {
      keptByHour.set(key, r)
    }
  }

  const hours = Array.from(keptByHour.values())
  const hours_present = hours.length

  // ignore nulls; zeros are real case (zero production is real)
  const sum = (arr, pick) => arr.reduce((a, x) => a + (Number(pick(x)) || 0), 0)
  const mean = (arr, pick) => {
    const vals = arr.map(pick).filter(v => v != null)
    if (!vals.length) return 0
    const s = vals.reduce((a, v) => a + Number(v), 0)
    return s / vals.length
  }

  const oil_m3   = Number(sum(hours, x => x.oil_rate).toFixed(3))
  const water_m3 = Number(sum(hours, x => x.water_rate).toFixed(3))
  const gas_avg  = Number(mean(hours, x => x.gas_rate_Sm3).toFixed(3))

  const oil_bbl  = Number((oil_m3 * BBL_PER_M3).toFixed(3)) // only oil → barrels
  const is_complete = hours_present === 24
  const anchor = dayjs.tz(dayStart, 'Africa/Tunis').startOf('day').toDate()

  // UPSERT daily record (persist zeros if hours_present=0)
  await db.Connection.productionRecord.upsert({
    where: { well_id_timestamp: { well_id: wellId, timestamp: anchor } },
    create: {
      well_id: wellId,
      timestamp: anchor,
      oil_volume: oil_m3,
      water_volume: water_m3,
      gas_volume: gas_avg,
      oil_volume_bbl: oil_bbl,
      hours_present,
      is_complete,
      last_calculated_at: new Date(),
    },
    update: {
      oil_volume: oil_m3,
      water_volume: water_m3,
      gas_volume: gas_avg,
      oil_volume_bbl: oil_bbl,
      hours_present,
      is_complete,
      last_calculated_at: new Date(),
    }
  })
}


export async function aggregateCalendarDayKey({ wellId, calDayStr }) {
  const dayStart = dayjs.tz(calDayStr, 'Africa/Tunis').startOf('day').toDate()
  return aggregateCalendarDay({ wellId, dayStart })
}

export async function listDailyWithGapFill({ wellId, from, to, page, pageSize }) {
  
  const start = dayjs.tz(from, 'Africa/Tunis').startOf('day')
  const end   = dayjs.tz(to,   'Africa/Tunis').startOf('day')
  const days  = end.diff(start, 'day') + 1

  const rows = await db.Connection.productionRecord.findMany({
    where: {
      well_id: wellId,
      timestamp: { gte: start.toDate(), lte: end.toDate() }
    },
    orderBy: { timestamp: 'asc' }
  })

  const byKey = new Map(rows.map(r => [dayjs.tz(r.timestamp, 'Africa/Tunis').format('YYYY-MM-DD'), r]))
  const full = []
  for (let i = 0; i < days; i++) {
    const d = start.add(i, 'day')
    const key = d.format('YYYY-MM-DD')
    const found = byKey.get(key)
    if (found) {
      full.push(found)
    } else {
      full.push({
        well_id: wellId,
        timestamp: d.startOf('day').toDate(),
        oil_volume: 0,
        water_volume: 0,
        gas_volume: 0,
        oil_volume_bbl: 0,    // keep FE simple
        hours_present: 0,
        is_complete: false,
        last_calculated_at: null,
        is_zero_filled: true,
      })
    }
  }

  // Header pagination expects slicing AFTER gap-fill
  const total = full.length
  const off = (Math.max(1, Number(page || 1)) - 1) * Math.max(1, Number(pageSize || 50))
  const paged = full.slice(off, off + Math.max(1, Number(pageSize || 50)))

  return { data: paged, total }
}


export async function listMonthlyFromDaily({ wellId, from, to, fillGaps = true, page = 1, pageSize = 50 }) {
  
  const startM = dayjs.tz(from, 'Africa/Tunis').startOf('month')
  const endM   = dayjs.tz(to,   'Africa/Tunis').startOf('month')
  const months = endM.diff(startM, 'month') + 1

  // Pull daily rows across the whole span once
  const spanStart = startM.startOf('month').toDate()
  const spanEnd   = endM.endOf('month').startOf('day').toDate()
try {
  const rows = await db.Connection.productionRecord.findMany({
    where: { well_id: wellId, timestamp: { gte: spanStart, lte: spanEnd } },
    orderBy: { timestamp: 'asc' }
  })

  // Group daily rows by YYYY-MM (local)
  const byMonth = new Map()
  for (const r of rows) {
    const k = dayjs.tz(r.timestamp, 'Africa/Tunis').format('YYYY-MM')
    const m = byMonth.get(k) || { oil_m3: 0, water_m3: 0, gas_wsum: 0, gas_w: 0, days_present: 0, hours_present: 0 }
    m.oil_m3   += Number(r.oil_volume   ?? 0)
    m.water_m3 += Number(r.water_volume ?? 0)
    
    const hp = Number(r.hours_present ?? 0)
    if (hp > 0) {
      m.gas_wsum += Number(r.gas_volume ?? 0) * hp
      m.gas_w    += hp
    }
    m.days_present   += 1
    m.hours_present  += hp
    byMonth.set(k, m)
  }

  // Build continuous month list (gap-fill months as zeros)
  const full = []
  for (let i = 0; i < months; i++) {
    const d = startM.add(i, 'month')
    const k = d.format('YYYY-MM')
    const agg = byMonth.get(k)
    if (agg) {
      const oil_bbl   = Number((agg.oil_m3   * BBL_PER_M3).toFixed(3))
      const water_bbl = Number((agg.water_m3 * BBL_PER_M3).toFixed(3)) // display only
      const gas_avg   = agg.gas_w > 0 ? Number((agg.gas_wsum / agg.gas_w).toFixed(3)) : 0
      full.push({
        well_id: wellId,
        month: k,
        month_start: d.startOf('month').toDate(),
        oil_m3: agg.oil_m3,
        oil_bbl,
        water_m3: agg.water_m3,
        water_bbl,
        gas_avg_sm3ph: gas_avg,
        days_present: agg.days_present,
        hours_present: agg.hours_present,
      })
    } else {
      full.push({
        well_id: wellId,
        month: k,
        month_start: d.startOf('month').toDate(),
        oil_m3: 0,
        oil_bbl: 0,
        water_m3: 0,
        water_bbl: 0,
        gas_avg_sm3ph: 0,
        days_present: 0,
        hours_present: 0,
        is_zero_filled: true,
      })
    }
  }

  const total = full.length
  const off   = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(pageSize))
  const paged = full.slice(off, off + Math.max(1, Number(pageSize)))
  return { data: paged, total }
} catch (error) {
  console.error('Error fetching user permissions:', error);
 
  
}

}

export async function listMonthlyByFieldFromDaily({ fieldId, from, to, page = 1, pageSize = 50}) {
  const startM = dayjs.tz(from, 'Africa/Tunis').startOf('month')
  const endM   = dayjs.tz(to,   'Africa/Tunis').startOf('month')
  const months = endM.diff(startM, 'month') + 1

  const spanStart = startM.startOf('month').toDate()
  const spanEnd   = endM.endOf('month').startOf('day').toDate()

  try {
    const rows = await db.Connection.productionRecord.findMany({
      where:{
        timestamp:{gte:spanStart,lte:spanEnd},
        well:{field_id:fieldId},
        
      },
      orderBy:{timestamp:'asc'},
      select:{
        timestamp: true,
        oil_volume: true,
        water_volume: true,
        gas_volume: true,
        hours_present: true,
      }
    })

    const byMonth=new Map()
    //sum of oil,water, gas average by field
    for (const r of rows){
      const k=dayjs.tz(r.timestamp, 'Africa/Tunis').format('YYYY-MM')
      const m= byMonth.get(k)||{ oil_m3: 0, water_m3: 0, gas_wsum: 0, gas_w: 0, days_present: 0, hours_present: 0 }
      m.oil_m3   += Number(r.oil_volume   ?? 0)
      m.water_m3 += Number(r.water_volume ?? 0)
      const hp = Number(r.hours_present ?? 0)
      if (hp > 0) { m.gas_wsum += Number(r.gas_volume ?? 0) * hp; m.gas_w += hp }
      m.days_present  += 1
      m.hours_present += hp
      byMonth.set(k, m)
    }
    //interpolate with zeros,oil_bbl
    const full=[]
    for (let i=0;i<months;i++){
      const d = startM.add(i, 'month')
      const k = d.format('YYYY-MM')
      const agg = byMonth.get(k)
      if (agg) {
        const oil_bbl = Number((agg.oil_m3 * BBL_PER_M3).toFixed(3))
        const gas_avg = agg.gas_w > 0 ? Number((agg.gas_wsum / agg.gas_w).toFixed(3)) : 0
        full.push({
          field_id: fieldId,
          month: k,
          month_start: d.startOf('month').toDate(),
          oil_m3: agg.oil_m3,
          oil_bbl,
          water_m3: agg.water_m3,
          gas_avg_sm3ph: gas_avg,
          days_present: agg.days_present,
          hours_present: agg.hours_present,
        })
      } else {
        full.push({
          field_id: fieldId,
          month: k,
          month_start: d.startOf('month').toDate(),
          oil_m3: 0, oil_bbl: 0, water_m3: 0, gas_avg_sm3ph: 0,
          days_present: 0, hours_present: 0, is_zero_filled: true,
        })
      }

    }

    const total = full.length
    const off   = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(pageSize))
    const paged = full.slice(off, off + Math.max(1, Number(pageSize)))
    return { data: paged, total }

  } catch (error) {
    console.error('Error aggregation by field:', error);
   
  }
  
}