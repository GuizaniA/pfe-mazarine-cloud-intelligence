
import api from './api'

export interface UserProfile {
 
  email:      string
  first_name?:string
  last_name?: string
  job_title?: string
}


export async function getCurrentUser(): Promise<UserProfile> {
   
  const response = await api.get<UserProfile>('/users/me')
  return response.data
}
