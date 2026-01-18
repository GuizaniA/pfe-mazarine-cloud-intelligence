import api from '@/services/api'

export type ForecastDailyRow = {
  well_id: string
  forecast_date: string
  predicted_oil: number
  predicted_water: number
  predicted_gas: number
  lower_bound: number | null
  upper_bound: number | null
  gas_lower_bound?: number | null
  gas_upper_bound?: number | null
  water_lower_bound?: number | null
  water_upper_bound?: number | null
  run_timestamp: string

}

export type ForecastMonthlyRow = {

  month: string
  oil: number
  water: number
  gas: number
  well_id?: string
  field_id?: string
  lower_bound: null
  upper_bound: null
  run_timestamp: string | null
}

export type ForecastRunSummary = {
  runTimestamp: string
  mode: "STUB" | "SAGEMAKER"
  status: "QUEUED" | "RUNNING" | "FAILED" | "COMPLETED"
  modelUsed: string
  horizonDays: number
  trainStart: string
  trainEnd: string
  startedAt: string
  completedAt: string
  wellsProcessed: number
  dates: { from: string; to: string }
  anchorStart?: string
  horizonEnd?: string
}

export type ForecastJobStatus = {
  runId: string
  smStatus: string
  failureReason?: string | null
  startedAt?: string | null
  completedAt?: string | null
  // backend currently doesn’t return these now
  ingested?: boolean
  insertedCount?: number
}

export type LatestRunResponse = {
  runId: string | null
  hasRows: boolean
  runTimestamp: string | null
  scope?: Record<string, unknown>
}


export type ForecastRunListItem = {
  runTimestamp: string
  wellId: string
  wellName: string | null
  mode: 'STUB' | 'SAGEMAKER'
  status: 'QUEUED' | 'RUNNING' | 'FAILED' | 'COMPLETED'
  modelUsed: string | null
  horizonDays: number | null
  trainStart: string | null
  trainEnd: string | null
  startedAt: string | null
  completedAt: string | null
  wellsProcessed: number
  dates: { from: string; to: string }

}


export async function getForecastDaily(params: { wellId: string, from: string, to: string, latest?: boolean, page?: number, pageSize?: number, mode?: "STUB" | "SAGEMAKER" }) {

  const { wellId, from, to, latest = true, page, pageSize, mode } = params
  const resp = await api.get<ForecastDailyRow[]>("/forecasts/results", { params: { wellId, from, to, latest, granularity: "daily", page, pageSize, mode } })

  const total = Number(resp.headers["x-total-count"] ?? resp.data.length)
  return { data: resp.data, total }

}

export async function getForecastMonthlyByWell(params: { wellId: string, from: string, to: string, latest?: boolean, page?: number, pageSize?: number, mode?: "STUB" | "SAGEMAKER" }) {
  const { wellId, from, to, latest = true, page, pageSize, mode } = params

  const resp = await api.get<ForecastMonthlyRow[]>("/forecasts/results", { params: { wellId, from, to, latest, granularity: "monthly", page, pageSize, mode } })
  const total = Number(resp.headers["x-total-count"] ?? resp.data.length)
  return { data: resp.data, total }
}

export async function getForecastMonthlyByField(params: { fieldId: string, from: string, to: string, latest?: boolean, page?: number, pageSize?: number, mode?: "STUB" | "SAGEMAKER" }) {
  const { fieldId, from, to, latest = true, page, pageSize, mode } = params
  const resp = await api.get<ForecastMonthlyRow[]>("/forecasts/results", { params: { fieldId, from, to, latest, granularity: "monthly", page, pageSize, mode } })
  const total = Number(resp.headers["x-total-count"] ?? resp.data.length)
  return { data: resp.data, total }
}


export async function createForecastJob(params: { wellIds?: string[], fieldId?: string, horizonDays: 7 | 30 | 90 | 180 | 365, mode?: "stub" | "sagemaker" }) {
  const load = { ...params, mode: params.mode ?? "stub" }
  const resp = await api.post<ForecastRunSummary>("/forecasts/jobs", load)
  return resp.data

}

export async function getForecastRunSummary(runTimestamp: string) {
  const resp = await api.get<ForecastRunSummary>(`/forecasts/jobs/${encodeURIComponent(runTimestamp)}`)
  return resp.data
}





export async function getForecastJobStatus(runId: string) {
  try {
    const res = await api.get<ForecastJobStatus>(
      `/forecasts/jobs/${encodeURIComponent(runId)}/status`,
      { headers: { 'x-suppress-global-toast': '1' } }
    )
    return res.data
  } catch {
    // endpoint not present or no access; caller should fallback to results polling
    return null
  }
}


export async function getLatestRun(params: { wellId?: string; fieldId?: string; mode?: 'SAGEMAKER' | 'STUB' } = {}) {
  const q = new URLSearchParams()
  if (params.wellId) q.set('wellId', params.wellId)
  if (params.fieldId) q.set('fieldId', params.fieldId)
  if (params.mode) q.set('mode', params.mode)

  try {
    const res = await api.get<LatestRunResponse>(
      `/forecasts/jobs/latest${q.toString() ? ('?' + q.toString()) : ''}`,
      { headers: { 'x-suppress-global-toast': '1' } }
    )
    return res.data
  } catch {
    return null
  }
}


export async function listForecastRuns(params: { wellId?: string; wellName?: string; mode?: 'STUB' | 'SAGEMAKER'; page?: number; pageSize?: number } = {}) {
  const q = new URLSearchParams()
  if (params.wellId) q.set('wellId', params.wellId)
  if (params.wellName) q.set('wellName', params.wellName)
  if (params.mode) q.set('mode', params.mode)
  if (params.page) q.set('page', String(params.page))
  if (params.pageSize) q.set('pageSize', String(params.pageSize))

  const resp = await api.get<{ items: ForecastRunListItem[]; page: number; pageSize: number; total: number }>(
    `/forecasts/jobs${q.toString() ? ('?' + q.toString()) : ''}`
  )
  const total = Number(resp.headers['x-total-count'] ?? resp.data.total ?? resp.data.items.length)
  return { ...resp.data, total }
}