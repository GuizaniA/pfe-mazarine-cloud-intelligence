
import api from '@/services/api'

export type MeasurementSource = 'UPLOAD' | 'MANUAL'

export interface Measurement {
  measurement_id: string
  well_id: string | null
  stage_id: string
  source: MeasurementSource
  timestamp: string
  pressure: number | null
  temperature: number | null
  oil_flow: number | null
  water_flow: number | null
  gas_flow_raw?: number | null
  gas_rate_Sm3: number | null
  gas_rate_SCF?: number | null
  ambient_temp_f?: number | null
  pressure_psig?: number | null
  temp_f?: number | null
  oil_rate?: number | null
  water_rate?: number | null
}

export interface ListParams {
  wellId?: string
  stageId?: string
  source?: MeasurementSource
  timestampFrom?: string // 'M/D/YYYY h:mm:ss A'
  timestampTo?: string   // 'M/D/YYYY h:mm:ss A'
  page?: number
  pageSize?: number
}

export async function listMeasurements(params: ListParams): Promise< {data: Measurement[]; total: number}> {

  const response = await api.get('/measurements', { params })
  const total = Number(response.headers['x-total-count'] ?? '0')
  const data = Array.isArray(response.data) ? response.data : []
  console.log(`total :${total}`)
  return { data, total };


}

export async function createMeasurements(rows: Array<Partial<Measurement> & { stage_id: string; timestamp: string; well_id: string | null }>): Promise<{ insertedCount: number; measurementIds: string[] }> {
  const { data } = await api.post('/measurements', rows.length === 1 ? rows[0] : rows)
  return data
}

export async function updateMeasurements(rows: Array<Partial<Measurement> & { measurement_id: string }>): Promise<{ updatedCount: number; measurementIds: string[] }> {
  const { data } = await api.put('/measurements', rows.length === 1 ? rows[0] : rows)
  return data
}

export async function deleteMeasurement(id: string): Promise<void> {
  await api.delete(`/measurements/${id}`)
}



export async function getLastDaySeries(params: { wellId?: string; fieldId?: string; lookbackDays?: 7|15|30 }) {
  const res = await api.get('/measurements/last-day-series', { params })
  return res.data as {
    day: string | null
    timezone: string
    wellId: string | null
    wellName: string | null
    points: { hour: number; oil_rate: number|null; water_rate: number|null; gas_rate_Sm3: number|null }[]
  }
}