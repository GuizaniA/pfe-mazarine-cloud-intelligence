
import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'

import UserForm from '@/components/UserForm'

import {
  listUsers, searchUsers, createUser, updateUser, deleteUser, restoreUser,
  type UserRow, type UserStatus
} from '@/services/user-admin'
import { listRoles } from '@/services/role'
import { listGroups } from '@/services/group'


export default function UsersPage() {
  const nav = useNavigate()

  // table state
  const [rows, setRows] = React.useState<UserRow[]>([])
  const [loading, setLoading] = React.useState(true)
  const [page, setPage] = React.useState(1)
  const [pageSize] = React.useState(20)
  const [total, setTotal] = React.useState(0)

  // filters
  const [q, setQ] = React.useState('')
  const [role, setRole] = React.useState<string>('all')
  const [fieldQ, setFieldQ] = React.useState('')
  const [group, setGroup] = React.useState<string>('all')
  const [status, setStatus] = React.useState<UserStatus>('all')
  const [allRoles, setAllRoles] = React.useState<{ role_id: string; name: string }[]>([])
  const [allGroups, setAllGroups] = React.useState<{ group_id: string; name: string }[]>([])

  // dialogs
  const [openCreate, setOpenCreate] = React.useState(false)
  const [openEdit, setOpenEdit] = React.useState(false)
  const [editUser, setEditUser] = React.useState<UserRow | null>(null)



  React.useEffect(() => {
    listRoles().then(setAllRoles).catch(() => {})
    listGroups().then(gs => setAllGroups(gs.map(g => ({ group_id: g.group_id, name: g.name })))).catch(() => {})
  }, [])

  async function load(pageArg = page) {
    setLoading(true)
    try {
    
      const usingSearch =  q  || fieldQ  || (role !== 'all') || (group !== 'all') || (status !== 'all')
      if (usingSearch) {
        const { data, total } = await searchUsers({
          email: q || undefined,
          field: fieldQ || undefined,
          role: role !== 'all' ? role : undefined,
          group: group !== 'all' ? group : undefined,
          isActive: status === 'all' ? undefined : status === 'active' ? 'true' : 'false',
          page: pageArg,
          pageSize,
        })
        setRows(data)
        setTotal(total)
      } else {
        const { data, total } = await listUsers(pageArg, pageSize)
        setRows(data)
        setTotal(total)
      }
    } catch (error: any) {
      console.error('Failed to load users', error)
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => { load(1); setPage(1) }, [q,fieldQ, role, group, status]) // reload on filters
  React.useEffect(() => { load(page) }, [page])

  function onOpenEdit(u: UserRow) {
    setEditUser(u)
    setOpenEdit(true)
  }

  async function submitCreate(payload: any) {
    try {
      await createUser(payload)
      toast('Invite sent', { description: 'Link valid for 15 minutes.' })
      setOpenCreate(false)
      await load(1)
      setPage(1)
    } catch (error: any) {
      console.error('Create failed', error)
    }
  }

  async function submitEdit(payload: any) {
    if (!editUser) return
    try {
      await updateUser(editUser.user_id, payload)
      toast('User updated')
      setOpenEdit(false)
      await load(page)
    } catch (error: any) {
      console.error('Update failed', error)
    }
  }

  async function onDeactivate(u: UserRow) {
    if (!confirm(`Deactivate ${u.email}?`)) return
    try {
      await deleteUser(u.user_id)
      toast('User deactivated')
      await load(page)
    } catch (error: any) {
      console.error('Deactivate failed', error)
    }
  }
  async function onRestore(u: UserRow) {
    try {
      await restoreUser(u.user_id)
      toast('User restored')
      await load(page)
    } catch (error: any) {
      console.error('Restore failed', error)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold">Users</h2>
          <p className="text-sm text-muted-foreground">Invite local users, edit profiles, and manage status.</p>
        </div>
        <div className="flex items-center gap-3">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by email…" className="w-64" />
          <Input value={fieldQ} onChange={(e) => setFieldQ(e.target.value)} placeholder="Search by Field…" className="w-64" />
          <Select value={role} onValueChange={setRole}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Role" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {allRoles.map(r => <SelectItem key={r.role_id} value={r.name}>{r.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={group} onValueChange={setGroup}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Group" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All groups</SelectItem>
              {allGroups.map(g => <SelectItem key={g.group_id} value={g.name}>{g.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={(v) => setStatus(v as UserStatus)}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>

          <Dialog open={openCreate} onOpenChange={setOpenCreate}>
            <DialogTrigger asChild><Button>New user</Button></DialogTrigger>
            <DialogContent className="sm:max-w-2xl p-0 max-h-[85vh]">
              <div className="grid grid-rows-[auto,1fr] max-h-[85vh]">
                <DialogHeader className="px-6 pt-6 pb-3"><DialogTitle>Create user</DialogTitle></DialogHeader>
                <div className="overflow-y-auto px-6 pb-6">
                  <UserForm mode="create" onSubmit={submitCreate} onCancel={() => setOpenCreate(false)} />
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="rounded-md border overflow-hidden">
        <Table>
          <TableHeader className="sticky top-0">
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="text-sidebar-foreground">Email</TableHead>
              <TableHead className="text-sidebar-foreground">Name</TableHead>
              <TableHead className="text-sidebar-foreground">Job Title</TableHead>
              <TableHead className="text-sidebar-foreground">Field</TableHead>
              <TableHead className="text-sidebar-foreground">Status</TableHead>
              <TableHead className="text-sidebar-foreground">Direct roles</TableHead>
              <TableHead className="text-sidebar-foreground">Groups</TableHead> {/* FIX: added header to match cell below */}
              <TableHead className="text-right text-sidebar-foreground">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                {/* FIX: colSpan now 8 (matches headers) */}
                <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">Loading…</TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                {/* FIX: colSpan now 8 */}
                <TableCell colSpan={8} className="h-24 text-center text-sm text-muted-foreground">No users found.</TableCell>
              </TableRow>
            ) : rows.map(u => {
              const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ')
              return (
                <TableRow key={u.user_id}>
                  <TableCell className="font-medium">{u.email}</TableCell>
                  <TableCell>{fullName || '—'}</TableCell>
                  <TableCell>{u.job_title || '—'}</TableCell>
                  <TableCell>{u.field?.name || '—'}</TableCell>
                  <TableCell>{u.is_active ? <Badge className="bg-green-600">Active</Badge> : <Badge variant="outline">Inactive</Badge>}</TableCell>
                  <TableCell className="text-sm">
                    {(u.roles ?? []).map(r => (
                      <span key={r.name} className="inline-block mr-1 mb-1 rounded bg-muted px-2 py-0.5 text-xs">
                        {r.name}
                      </span>
                    ))}
                  </TableCell>
                  <TableCell className="text-sm">
                    {(u.groups ?? []).length === 0 ? '—' : (u.groups ?? []).map(g => g.name).join(', ')}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      
                      <Button variant="outline" size="sm" onClick={() => nav(`/users/${u.user_id}`)}>View</Button>
                      <Button variant="outline" size="sm" onClick={() => onOpenEdit(u)}>Edit</Button>
                      
                      {u.is_active
                        ? <Button variant="destructive" size="sm" onClick={() => onDeactivate(u)}>Deactivate</Button>
                        : <Button variant="outline" size="sm" onClick={() => onRestore(u)}>Restore</Button>}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* pagination */}
      <div className="flex justify-end items-center gap-2">
        <span className="text-xs text-muted-foreground">Page {page} / {Math.max(1, Math.ceil(total / pageSize))}</span>
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Prev</Button>
        <Button variant="outline" size="sm" disabled={page >= Math.max(1, Math.ceil(total / pageSize))} onClick={() => setPage(p => p + 1)}>Next</Button>
      </div>

      {/* Edit */}
      <Dialog open={openEdit} onOpenChange={setOpenEdit}>
        <DialogContent className="sm:max-w-2xl p-0 max-h-[85vh]">
          <div className="grid grid-rows-[auto,1fr] max-h-[85vh]">
            <DialogHeader className="px-6 pt-6 pb-3">
              <DialogTitle>Edit user{editUser ? ` — ${editUser.email}` : ''}</DialogTitle>
            </DialogHeader>
            <div className="overflow-y-auto px-6 pb-6">
              {editUser && (
                <UserForm
                  mode="edit"
                  initial={{
                    email: editUser.email,
                    firstName: editUser.first_name,
                    lastName: editUser.last_name,
                    phone: editUser.phone,
                    jobTitle: editUser.job_title,
                    fieldId: editUser.field?.field_id ?? undefined,
                  }}
                  onSubmit={submitEdit}
                  onCancel={() => setOpenEdit(false)}
                />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
