import api from '@/services/api'
import type { FeatureCollection} from 'geojson'


export type WellStatus =| 'NEW'|'DRILLING'| 'COMPLETED'| 'PRODUCING'| 'SHUT_IN'| 'ABANDONED'| 'MAINTENANCE'

export interface SeparatorStageLite {
  stage_id: string
  name: string
  sequence?: number
  well_id?: string
}

export interface Well {
  well_id:    string
  field_id:   string
  name:       string
  longitude:  number
  latitude:   number
  status:     WellStatus
  drilled_at?: string | null
  reservoir?: string | null
  field?: { field_id: string; name: string } // optional include
  separatorStages?: SeparatorStageLite[]
}

export interface ListWellsParams {
  fieldId?:   string
  status?:    WellStatus | ''
  reservoir?: string
  name?:         string   

}

function toYMD(value: Date | string | null | undefined): string | null | undefined {
  if (value == null) return value as null
  if (value instanceof Date) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}` 
  }
 
  return value
}


export async function listWells(params?: ListWellsParams): Promise<Well[]> {
  try {
    const res = await api.get<Well[]>('/wells', { params })
    return res.data
  } catch (error) {
    console.error('Failed to fetch Wells GeoJson:', error);
    throw error;
  }

}


export async function getWellById(wellId:string):Promise<Well> {
  try {
    const res= await api.get<Well>(`/wells/${wellId}`)
    return res.data
  } catch (error) {
    console.error('Failed to fetch Well:', error);
    throw error;
  }
  
}

export interface CreateWellDto {
  fieldId:   string
  name:       string
  longitude:  number
  latitude:   number
  status?:    WellStatus
  drilledAt?: Date | string | null
  reservoir?:  string | null
}

export async function createWell(data: CreateWellDto): Promise<Well> {
  try {
    const res = await api.post<Well>('/wells', { ...data, drilledAt: toYMD(data.drilledAt) })
    return res.data
  } catch (error) {
    console.error('Failed to create Well:', error);
    throw error;
  }

}

export interface UpdateWellDto {
  
  name?:       string
  longitude?:  number
  latitude?:   number
  status?:     WellStatus
  drilledAt?:  Date | string | null
  reservoir?:  string | null
}

export async function updateWell(wellId: string, data: UpdateWellDto): Promise<Well> {
  try {
    const res = await api.put<Well>(`/wells/${wellId}`, { ...data, drilledAt: toYMD(data.drilledAt) })
    return res.data
  } catch (error) {
    console.error('Failed to update Well:', error);
    throw error;
  }

}

export async function deleteWell(wellId: string): Promise<void> {
  try {
    await api.delete(`/wells/${wellId}`)
    
  } catch (error) {
    console.error('Failed to delete Well:', error);
    throw error;
  }
 
}



export async function getWellsGeoJson(params?: {fieldId?: string, status?: string, reservoir?: string}): Promise<FeatureCollection> {
  try {
    const response = await api.get<FeatureCollection>('/wells/geojson', { params })
    return response.data
    
  } catch (error) {
    console.error('Failed to fetch Wells GeoJson:', error);
    throw error;
  }

  }