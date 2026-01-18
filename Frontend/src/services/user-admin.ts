
import api from './api'

export interface UserRow {
  user_id: string
  email: string
  first_name?: string | null
  last_name?: string | null
  phone?: string | null
  job_title?: string | null
  is_active: boolean
  field?: { field_id: string; name: string } | null
  roles?: { name: string }[]
  groups?: { name: string; roles?: { name: string }[] }[]
}

export interface UserDetail extends UserRow {}

export type UserStatus = 'all' | 'active' | 'inactive'
export interface Paged<T> { data: T[]; total: number }

export interface SearchUsersItem {
  user_id: string
  email: string
  first_name?: string | null
  last_name?: string | null
  job_title?: string | null
  is_active?: boolean
  field?: { name: string | null }
  roles: { name: string }[]
  groups: { group_id: string }[]
}


export async function searchUsersByEmail(email: string, pageSize = 20) {
  const params = new URLSearchParams()
  params.set('email', email)
  params.set('pageSize', String(pageSize))
  const { data } = await api.get<SearchUsersItem[]>(`/users/search?${params.toString()}`)
  return data
}

// List users (paged)
export async function listUsers(page = 1, pageSize = 20): Promise<Paged<UserRow>> {
  const { data, headers } = await api.get<UserRow[]>('/users', {
    params: { page, pageSize, t: Date.now() },
    headers: { 'Cache-Control': 'no-cache' },
  })
  const total = parseInt(headers['x-total-count'] || '0', 10) || data.length
  return { data, total }
}

// Search users with filters (email, role, group, status)
export async function searchUsers(params: {
  email?: string

  field?: string
  role?: string
  group?: string
  isActive?: 'true' | 'false'
  page?: number
  pageSize?: number
}): Promise<Paged<UserRow>> {
  const { data, headers } = await api.get<UserRow[]>('/users/search', {params: { ...params, t: Date.now() },headers: { 'Cache-Control': 'no-cache' },}
)
  const total = parseInt(headers['x-total-count'] || '0', 10) || data.length
  console.log(`total users : ${total}`)
  return { data, total }
}

// Detail
export async function getUserById(userId: string): Promise<UserDetail> {
  const { data } = await api.get<UserDetail>(`/users/${userId}`)
  return data
}

// Create (returns { message, user })
export async function createUser(payload: {
  email: string
  roleIds: string[]
  groupIds?: string[]
  fieldId?: string | null
  firstName?: string
  lastName?: string
  phone?: string
  isActive?: boolean
  jobTitle?: string
}) {
  const { data } = await api.post(`/users`, payload)
  return data as { message: string; user: UserRow }
}

// Update profile (no email change here)
export async function updateUser(userId: string, payload: {
  phone?: string
  firstName?: string
  lastName?: string
  jobTitle?: string
  fieldId?: string | null
}) {
  const { data } = await api.put(`/users/${userId}`, payload)
  return data as UserDetail
}

// Deactivate / Restore
export async function deleteUser(userId: string) {
  await api.delete(`/users/${userId}`)
}
export async function restoreUser(userId: string) {
  await api.post(`/users/${userId}/restore`, {})
}

// Roles
export async function getUserRoles(userId: string): Promise<{
  directRoles: string[]
  groupRoles: string[]
  allRoles: string[]
}> {
  const { data } = await api.get(`/users/${userId}/roles`)
  return data
}
export async function assignUserRole(userId: string, roleId: string) {
  const { data } = await api.post(`/users/${userId}/roles`, { roleId })
  return data
}
export async function removeUserRole(userId: string, roleId: string) {
  const { data } = await api.delete(`/users/${userId}/roles/${roleId}`)
  return data
}

// Effective permissions
export async function getUserPermissions(userId: string): Promise<{ email: string; permissions: string[] }> {
  const { data } = await api.get(`/users/${userId}/permissions`, {
    params: { t: Date.now() },
    headers: { 'Cache-Control': 'no-cache' },
  })
  return data
}

// Hard delete (only allowed when inactive; backend may refuse if referenced)
export async function purgeUser(userId: string) {
    await api.delete(`/users/${userId}/purge`)
  }