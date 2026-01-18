
import api from './api'

export interface Group {
  group_id: string
  external_id?: string | null
  name: string
  description?: string | null
  roles: { role_id: string; name: string }[]
  users: { user_id: string; email: string }[]
}

export async function listGroups(): Promise<Group[]> {
  const { data } = await api.get<Group[]>('/groups') // GET /groups
  return data
}

export async function getGroup(groupId: string): Promise<Group> {
  const { data } = await api.get<Group>(`/groups/${groupId}`) // GET /groups/:groupId
  return data
}

export async function createGroup(payload: { name: string; description?: string | null; roleIds: string[] }): Promise<Group> {
  const { data } = await api.post<Group>('/groups', payload) // POST /groups
  return data
}

export async function updateGroup(groupId: string, payload: { name?: string; description?: string | null }): Promise<Group> {
  const { data } = await api.put<Group>(`/groups/${groupId}`, payload) // PUT /groups/:groupId
  return data
}

export async function deleteGroup(groupId: string): Promise<void> {
  await api.delete(`/groups/${groupId}`) // DELETE /groups/:groupId
}

export async function assignRoles(groupId: string, roleIds: string[]): Promise<Group> {
  const { data } = await api.post<Group>(`/groups/${groupId}/roles`, { roleIds }) 
  return data
}

export async function removeRole(groupId: string, roleId: string): Promise<Group> {
  const { data } = await api.delete<Group>(`/groups/${groupId}/roles/${roleId}`) 
  return data
}

export async function addUser(groupId: string, userId: string): Promise<Group> {
  const { data } = await api.post<Group>(`/groups/${groupId}/users/${userId}`) 
  return data
}

export async function removeUser(groupId: string, userId: string): Promise<Group> {
  const { data } = await api.delete<Group>(`/groups/${groupId}/users/${userId}`) 
  return data
}

//Effective permissions response 
export interface GroupPermissions {
  group_id: string
  name: string
  external_id: string | null
  roles: { role_id: string; name: string }[]
  permissions: { permission_id: string; name: string; description: string }[]
  permissionNames: string[]
}

export async function getGroupPermissions(groupId: string): Promise<GroupPermissions> {
  const { data } = await api.get<GroupPermissions>(`/groups/${groupId}/permissions`, {
    headers: { 'Cache-Control': 'no-cache' },
    params: { t: Date.now() }, // avoid 304s after edits
  })
  return data
}
