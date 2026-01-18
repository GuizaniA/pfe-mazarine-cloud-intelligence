import api from '@/services/api'
import type {FeatureCollection} from 'geojson'

export interface Field {
    field_id: string
    name : string
    grant_date?: string;
    area?: number;
    location?: string;
    _count?:     { wells: number }   
}

export interface FieldDetail extends Field {
  contourPoints: any[]
  wells:         any[]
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


// List
export async function getFields(): Promise<Field[]> {
    try {
        
        const response= await api.get<Field[]>('/fields')
        return response.data
        
    } catch (error) {
        console.error('Failed to fetch fields:', error);
        throw error;
    }

}



export async function getFieldGeoJson(fieldId:string):Promise<FeatureCollection> {

    try {
        const response=await api.get<FeatureCollection>(`/fields/${fieldId}/geojson`)
        return response.data
    } catch (error) {
        console.error('Failed to fetch field GeoJson:', error);
        throw error;
        
    }
    
}



  // --- Create
  export interface CreateFieldDto {
    name:       string
    grantDate?: string | Date
    area?:      number
    location?:  string
  }

  export async function createField(data: CreateFieldDto): Promise<Field> {
    try {
        const res = await api.post<Field>('/fields', { ...data, grantDate: toYMD(data.grantDate) })
        return res.data
        
    } catch (error) {
        console.error('Failed to fetch field GeoJson:', error);
        throw error;
    }

  }
  
  // --- Update
  export interface UpdateFieldDto {
    name?:      string
    grantDate?: string | Date
    area?:      number
    location?:  string
  }

  export async function updateField(
    fieldId: string,
    data:    UpdateFieldDto
  ): Promise<Field> {
    try {
      const res = await api.put<Field>(`/fields/${fieldId}`, { ...data, grantDate: toYMD(data.grantDate) })
      return res.data
      
    } catch (error) {
      console.error('Failed to update field :', error);
      throw error;
    }

  }
  
  //Delete
  export async function deleteField(fieldId: string): Promise<void> {
    try {
      await api.delete(`/fields/${fieldId}`)
    } catch (error) {
      console.error('Failed to delete field :', error);
      throw error;
    }

  }
  
  

  // fetch a single field’s details
  
  export async function getFieldById(fieldId: string): Promise<FieldDetail> {
    try {
      const res = await api.get<FieldDetail>(`/fields/${fieldId}`)
      return res.data
      
    } catch (error) {
      console.error('Failed to fetch field details:', error);
      throw error;
    }

  }

 //ADD: fetch users assigned to a field
export interface User {
  first_name: string
  last_name:  string
  email:      string
  phone:      string
  job_title:  string
  }
  
  export async function getFieldPersonnel(fieldId: string): Promise<User[]> {
    try {
      const res = await api.get<User[]>(`/fields/${fieldId}/users`)
      return res.data
    } catch (error) {
      console.error('Failed to fetch field users:', error);
      throw error;
    }

  } 