
import api from './api'
import type { Permission } from './permission'

export interface Role {
  role_id: string
  name: string
  description: string
}

export interface RoleWithPerms extends Role {
  permissions: Pick<Permission, 'permission_id' | 'name'>[]
  _count?: { users: number }
}

export async function listRoles(): Promise<Role[]> {
    try {
        const { data } = await api.get<Role[]>('/roles',{params:{t:Date.now()},headers:{'Cache-Control': 'no-cache' }})
        return data
    } catch (error) {
        console.error('Failed to fetch Roles:', error);
        throw error;
    }

}

export async function getRoleById(roleId: string): Promise<RoleWithPerms> {
    try {
        const { data } = await api.get<RoleWithPerms>(`/roles/${roleId}`)
        return data
    } catch (error) {
        console.error('Failed to fetch Role:', error);
        throw error;
    }

}

export async function createRole(payload: {
  name: string
  description: string
  permissionIds: string[]
}): Promise<RoleWithPerms> {
    try {
        const { data } = await api.post<RoleWithPerms>('/roles', payload)
        return data
    } catch (error) {
        console.error('Failed to create Role:', error);
        throw error;
    }

}

export async function updateRole(roleId: string, payload: {
  name?: string
  description?: string
}): Promise<Role> {
    try {
        const { data } = await api.put<{ updatedRole: Role }>(`/roles/${roleId}`, payload)
        return data.updatedRole ?? (data as unknown as Role)
    } catch (error) {
        console.error('Failed to update Role:', error);
        throw error;
    }

}

export async function deleteRole(roleId: string): Promise<void> {
  await api.delete(`/roles/${roleId}`)
}

export async function replaceRolePermissions(roleId: string, permissionIds: string[]) {
  const { data } = await api.put<RoleWithPerms>(`/roles/${roleId}/permissions`, { permissionIds })
  return data
}

export async function addPermissionToRole(roleId: string, permissionId: string) {
  const { data } = await api.post<RoleWithPerms>(`/roles/${roleId}/permissions`, { permissionId })
  return data
}

export async function revokePermissionFromRole(roleId: string, permissionId: string) {
  const { data } = await api.delete<RoleWithPerms>(`/roles/${roleId}/permissions/${permissionId}`)
  return data
}
