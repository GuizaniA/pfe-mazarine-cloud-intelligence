import api from '@/services/api'
import type { WellStatus } from '@/services/well'

export type InterventionStatus = 'PENDING'|'APPROVED'|'REJECTED'|'CANCELLED'|'COMPLETED'

export interface Intervention {
  intervention_id: string
  well_id: string
  status: InterventionStatus
  scheduled_start: string
  scheduled_end: string
  description: string
  type?: string | null
  affects_production: boolean
  planned_well_status: WellStatus | null
  cost_estimate?: number | null
  requester?: { user_id: string; email: string } | null
  processor?: { user_id: string; email: string } | null
  well?: { well_id: string; name: string; status: WellStatus } | null
  created_at?: string
  processed_at?: string | null
  interventionReport?: { report_id: string } | null
}

export interface InterventionsStats {
  PENDING: number
  APPROVED: number
  COMPLETED: number
  CANCELLED: number
  REJECTED: number
  overdueApproved: number
  pendingPastStart: number
}

export interface ListParams {
  wellId?: string
  status?: InterventionStatus | ''
  start?: string
  end?: string
  type?: string
  requesterEmail?: string
  processorEmail?: string
  affectsProduction?: '' | 'true' | 'false'
  plannedWellStatus?: WellStatus | ''
  page?: number
  pageSize?: number
}

export interface listOfInterventions{
  data: Intervention[]
  total: number
}
export async function listInterventions(params: ListParams = {}): Promise<listOfInterventions> {
  const response = await api.get<Intervention[]>('/interventions', { params })
  const total = Number(response.headers['x-total-count'] ?? '0')
  const data = Array.isArray(response.data) ? response.data : []
  
  return { data, total }
}

export async function getStats(): Promise<InterventionsStats> {
  const { data } = await api.get<InterventionsStats>('/interventions/stats')
  return data
}

export interface CreateInterventionDTO {
  wellId: string
  scheduledStart: string
  scheduledEnd: string
  description: string
  type?: string | null
  costEstimate?: number | null
  affectsProduction?: boolean
  plannedWellStatus?: WellStatus | null
}

export async function createIntervention(dto: CreateInterventionDTO): Promise<Intervention> {
  const { data } = await api.post<{ intervention: Intervention }>('/interventions', dto)
  return data.intervention
}

export async function updateIntervention(id: string, dto: Partial<CreateInterventionDTO>): Promise<Intervention> {
  const { data } = await api.put<Intervention>(`/interventions/${id}`, dto)
  return data
}

export async function approveIntervention(id: string): Promise<Intervention> {
  const { data } = await api.post<Intervention>(`/interventions/${id}/approve`)
  return data
}

export async function rejectIntervention(id: string): Promise<Intervention> {
  const { data } = await api.post<Intervention>(`/interventions/${id}/reject`)
  return data
}

export async function cancelIntervention(id: string): Promise<Intervention> {
  const { data } = await api.post<Intervention>(`/interventions/${id}/cancel`)
  return data
}

export async function completeIntervention(id: string): Promise<Intervention> {
  const { data } = await api.post<Intervention>(`/interventions/${id}/complete`)
  return data
}
