import api from '@/services/api'
import type { Intervention } from './intervention'

export interface InterventionReport {
  report_id: string
  intervention_id: string
  summary: string
  actual_start?: string | null
  actual_end?: string | null
  actual_cost?: number | null
  photo_before?: string | null
  photo_after?: string | null
  intervention?: Intervention
}

export async function getReportByIntervention(interventionId: string): Promise<InterventionReport | null> {

    const resp = await api.get<InterventionReport>( `/interventionReports/intervention/${interventionId}`,{ validateStatus: s => s === 200 || s === 404 })

    if (resp.status === 404) return null
    return resp.data

}

export interface CreateReportDTO {
  interventionId: string
  summary: string
  actualStart?: string | null
  actualEnd?: string | null
  actualCost?: number | null
  photoBefore?: string | null
  photoAfter?: string | null
}

export async function createReport(dto: CreateReportDTO): Promise<InterventionReport> {
  const { data } = await api.post<InterventionReport>('/interventionReports', dto)
  return data
}

export async function updateReport(reportId: string, dto: Partial<CreateReportDTO>): Promise<InterventionReport> {
  const { data } = await api.put<InterventionReport>(`/interventionReports/${reportId}`, dto)
  return data
}

export async function deleteReport(reportId: string): Promise<{ message: string }> {
  const { data } = await api.delete<{ message: string }>(`/interventionReports/${reportId}`)
  return data
}

// Convenience: open PDF in a new tab (requires BE export route added previously)
// src/services/interventionReport.ts


// Open PDF in new tab with auth 
export async function exportReportPdf(reportId: string) {
  const url = `/interventionReports/${reportId}/export.pdf`
  const { data } = await api.get(url, { responseType: 'blob' })
  const blob = new Blob([data], { type: 'application/pdf' })
  const blobUrl = URL.createObjectURL(blob)

  const w = window.open(blobUrl, '_blank', 'noopener,noreferrer')
  // Fallback to download if popup blocked
  if (!w) {
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = `intervention-report-${reportId}.pdf`
    a.rel = 'noopener'
    a.target = '_blank'
    a.click()
  }
  // Clean up
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000)
}
