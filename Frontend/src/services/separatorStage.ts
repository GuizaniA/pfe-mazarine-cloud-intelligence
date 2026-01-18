import api from './api' 
import type { Well } from './well' 

export type SeparatorStage = {
  stage_id: string
  name: string
  sequence: number
  description?: string | null
  well_id?: string | null
  well?: Pick<Well, 'well_id' | 'name'> | null
}

export type CreateStageDTO =
  | {
      // Well stage (seq=1)
      name: string
      sequence: 1
      well_id: string
      description?: string
    }
  | {
      // Facility stage (seq>1)
      name: string
      sequence: number
      description?: string
    }

export type UpdateStageDTO =
  | {
      // sequence=1 and require well_id
      name?: string
      sequence?: 1
      well_id?: string
      description?: string | null
    }
  | {
     
      name?: string
      sequence?: number
      description?: string | null
    }


export async function listFacilityStages(): Promise<SeparatorStage[]> {
  const { data } = await api.get('/separatorStages', { params: { facility: true } })
  return data
}

export async function getWellStage(wellId: string): Promise<SeparatorStage | null> {
  const { data } = await api.get('/separatorStages', { params: { well_id: wellId } })
  // API returns [] or [stage]; normalize to single or null
  return Array.isArray(data) ? (data[0] ?? null) : (data as any)
}

export async function getStageById(stageId: string): Promise<SeparatorStage> {
  const { data } = await api.get(`/separatorStages/${stageId}`)
  return data
}


export async function createStage(dto: CreateStageDTO): Promise<SeparatorStage> {
  const { data } = await api.post('/separatorStages', dto)
  return data
}

export async function updateStage(stageId: string, dto: UpdateStageDTO): Promise<SeparatorStage> {
  const { data } = await api.put(`/separatorStages/${stageId}`, dto)
  return data
}

export async function deleteStage(stageId: string): Promise<void> {
  await api.delete(`/separatorStages/${stageId}`)
}
