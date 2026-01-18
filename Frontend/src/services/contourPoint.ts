import api from '@/services/api'


export interface ContourPoint {
    point_id:   string
    field_id:   string
    latitude:   number
    longitude:  number
    z:          number
  }
  
  //fetch all countour points
  export async function getAllContourPoints(): Promise<ContourPoint[]> {
    try {
        const response = await api.get<ContourPoint[]>('/contour-points/')
        return response.data
    } catch (error) {
        console.error('Failed to fetch ContourPoint:', error);
        throw error;
    }

  }


  //fetch ContourPoint by field
  export async function getContourPointsByField(fieldId: string): Promise<ContourPoint[]> {
    try {

        const response = await api.get<ContourPoint[]>(`/contour-points/field/${fieldId}`)
        return response.data
        
    } catch (error) {
        console.error('Failed to fetch ContourPoint by field:', error);
        throw error;
    }

  }

// Bulk-create contour points for a field 
  export async function createContourPoints(
    fieldId: string,
    points: Array<{
      latitude:  number
      longitude: number
      z?:        number
    }>
  ): Promise<{ count: number }> {
    console.log(fieldId)
    console.log(points)
    try {
        const response = await api.post<{ count: number }>('/contour-points/',{ fieldId, points })
        return response.data      
    } catch (error) {
        console.error('Failed to cretae ContourPoints :', error);
        throw error;
    }

  }
  

  //Update a single contour point
  export async function updateContourPoint(
    pointId: string,
    data: {
      latitude?:  number
      longitude?: number
      z?:         number
    }
  ): Promise<ContourPoint> {
    try {

        const response = await api.put<ContourPoint>(`/contour-points/${pointId}`,data)
        return response.data
        
    } catch (error) {
        console.error('Failed to update ContourPoint :', error);
        throw error;
    }

  }

  //Delete a single contour point
  export async function deleteContourPoint(
    pointId: string
  ): Promise<void> {
    try {
        await api.delete(`/contour-points/${pointId}`)
    } catch (error) {
        console.error('Failed to delete ContourPoint :', error);
        throw error;
    }
   
  }