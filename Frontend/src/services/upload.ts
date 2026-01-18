
import api from '@/services/api'

export interface UploadResult {
  uploadId: string
  checksum?: string
  measurementCount: number
  measurementIds: string[]
}

export interface UploadListItem {
  file_name: string
  upload_at: string
  checksum: string
}

export interface UploadDetail extends UploadListItem {
  measurements: {
    measurement_id: string
    stage_id: string
    timestamp: string
    pressure: number | null
    temperature: number | null
    oil_flow: number | null
    water_flow: number | null
    gas_rate_Sm3: number | null
    gas_rate_SCF: number | null
    pressure_psig: number | null
    temp_f: number | null
    oil_rate: number | null
    water_rate: number | null
    ambient_temp_f: number | null
  }[]
}

export async function uploadSingle(file: File): Promise<UploadResult> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await api.post('/uploads/single', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  return data
}

export async function listUploads(): Promise<UploadListItem[]> {
  const { data } = await api.get('/uploads')
  return data
}

export async function getUpload(uploadId: string): Promise<UploadDetail> {
  const { data } = await api.get(`/uploads/${uploadId}`)
  return data
}

export async function deleteUpload(uploadId: string): Promise<void> {
  await api.delete(`/uploads/${uploadId}`)
}
