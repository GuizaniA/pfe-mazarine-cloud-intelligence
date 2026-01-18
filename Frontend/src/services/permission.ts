import api from '@/services/api'

export interface Permission{
    permission_id: string
    name: string   
    description: string

}

export async function listPermissions(): Promise<Permission[]> {
    try {
        const res = await api.get<Permission[]>('/permissions') 
        return res.data
    } catch (error) {
        console.error('Failed to fetch Permissions:', error);
        throw error;
    }

  }