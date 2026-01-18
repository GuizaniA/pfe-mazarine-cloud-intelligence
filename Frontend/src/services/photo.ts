import api from '@/services/api'

export interface PresignResponse {
  url: string
  key: string
  expiresIn: number
}

export async function presignInterventionPhoto(interventionId: string, params: { phase: 'before'|'after'; fileName: string; contentType: string }): Promise<PresignResponse> {
  const { data } = await api.post<PresignResponse>(`/photos/interventions/${interventionId}/presign`, params)
  return data
}

export async function updateReportPhoto(reportId: string, params: { phase: 'before'|'after'; newKey: string; deleteOld?: boolean }) {
  const { data } = await api.put<{ photo_before?: string | null; photo_after?: string | null }>(`/photos/reports/${reportId}`, params)
  return data
}

export async function deleteReportPhoto(reportId: string, params: { phase: 'before'|'after' }) {
  const { data } = await api.delete<{ message: string; photo_before?: string | null; photo_after?: string | null }>(`/photos/reports/${reportId}`, { data: params as any })
  return data
}

// Direct upload helper (PUT or POST URL). Here we handle PUT URLs.
export async function directUpload(url: string, file: File, contentType: string) {
  const rsp = await fetch(url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
  if (!rsp.ok) {
    const text = await rsp.text().catch(() => '')
    throw new Error(`Upload failed: ${rsp.status} ${text}`)
  }
}


export async function uploadReportPhotoDirect(reportId: string, phase: 'before'|'after', file: File) {
  const form = new FormData();
  form.append('file', file);
  form.append('phase', phase);
  const { data } = await api.post(`/photos/reports/${reportId}/upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data as { message: string; key: string; viewUrl?: string; photo_before?: string; photo_after?: string };
}
