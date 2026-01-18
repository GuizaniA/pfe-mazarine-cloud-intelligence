import api from "@/services/api"

export type DailyRecord = {
  well_id: string
  timestamp: string
  oil_volume: number
  oil_volume_bbl?: number
  water_volume: number
  gas_volume: number
  hours_present?: number
  is_complete?: boolean
  is_zero_filled?: boolean
  last_calculated_at?: string | null
}

export type MonthlyRecord = {
  well_id: string
  month: string
  month_start: string
  oil_m3: number
  oil_bbl?: number
  water_m3: number
  gas_avg_sm3ph: number
  days_present: number
  hours_present: number
  is_zero_filled?: boolean
}

export async function getDailyProduction(params: {
  wellId: string; from: string; to: string; page?: number; pageSize?: number
}) {
  const { wellId, from, to, page = 1, pageSize = 50 } = params
  const res = await api.get<DailyRecord[]>("/productionRecords", {
    params: { wellId, from, to, page, pageSize, fillGaps: true },
  })
  const total = Number(res.headers["x-total-count"] ?? res.data.length)
  return { data: res.data, total }
}

export async function getMonthlyProduction(params: {
  wellId: string; from: string; to: string; page?: number; pageSize?: number
}) {
  const { wellId, from, to, page = 1, pageSize = 50 } = params
  const res = await api.get<MonthlyRecord[]>("/productionRecords/monthly", {
    params: { wellId, from, to, page, pageSize },
  })
  const total = Number(res.headers["x-total-count"] ?? res.data.length)
  return { data: res.data, total }
}

export async function getMonthlyProductionByField(params: {
  fieldId: string; from: string; to: string; page?: number; pageSize?: number
}) {
  const { fieldId, from, to, page = 1, pageSize = 50 } = params
  const res = await api.get<MonthlyRecord[]>("/productionRecords/monthlyByField", {
    params: { fieldId, from, to, page, pageSize },
  })
  const total = Number(res.headers["x-total-count"] ?? res.data.length)
  return { data: res.data, total }
}