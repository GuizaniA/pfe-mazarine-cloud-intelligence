
import dayjs from './time.js'
import db from './db.js'


export async function gapFillRange({ wellId, from, to }) {
  //  query existing production records in window
  const production = await db.Connection.productionRecord.findMany({
    where: {
      well_id: wellId,
      timestamp: {
        gte: dayjs.tz(from).startOf('day').toDate(),
        lte: dayjs.tz(to).endOf('day').toDate(),
      },
    },
    select: {
      timestamp: true,
      oil_volume_bbl: true,
      gas_volume: true,
      water_volume: true,
      hours_present: true,
    },
    orderBy: { timestamp: 'asc' },
  })
  const byDay = new Map()
  for (const r of production) {
    const key = dayjs.tz(r.timestamp).format('YYYY-MM-DD')
    byDay.set(key, {
      oil_bbl: Number(r.oil_volume_bbl || 0),
      gas: Number(r.gas_volume || 0),
      water: Number(r.water_volume || 0),
      hours_present: Number(r.hours_present || 0),
    })
  }

  // 2) Build contiguous days and fill gaps with zeros
  const out = []
  let cursor = dayjs.tz(from).startOf('day')
  const last = dayjs.tz(to).startOf('day')
  while (!cursor.isAfter(last)) {
    const key = cursor.format('YYYY-MM-DD')
    if (byDay.has(key)) {
      const v = byDay.get(key)
      out.push({
        date: cursor.toDate(),
        oil_bbl: v.oil_bbl,
        gas: v.gas,
        water: v.water,
        hours_present: v.hours_present,
        is_gap: false,
      })
    } else {
      out.push({
        date: cursor.toDate(),
        oil_bbl: 0,
        gas: 0,
        water: 0,
        hours_present: 0,
        is_gap: true,
      })
    }
    cursor = cursor.add(1, 'day')
  }
  return out
}
