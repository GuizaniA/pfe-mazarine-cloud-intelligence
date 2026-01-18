
import * as React from 'react'
import { listRoles, getRoleById, createRole, deleteRole, replaceRolePermissions, type Role, type RoleWithPerms } from '@/services/role'
import { listPermissions } from '@/services/permission'
import type { Permission } from '@/services/permission'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { toast } from 'sonner'
import RoleForm from '@/components/RoleForm'
import RolePermissionGrid, { type GridSelection } from '@/components/RolePermissionGrid'

export default function RolesPage() {
  const [roles, setRoles] = React.useState<Role[]>([])
  const [q, setQ] = React.useState('')
  const [loading, setLoading] = React.useState(true)

  // create dialog
  const [openCreate, setOpenCreate] = React.useState(false)

  // edit dialog state
  const [openEdit, setOpenEdit] = React.useState(false)
  const [roleEdit, setRoleEdit] = React.useState<RoleWithPerms | null>(null)
  const [allPerms, setAllPerms] = React.useState<Permission[]>([])
  const [sel, setSel] = React.useState<GridSelection>({})

  async function reload() {
    setLoading(true)
    try {
      const data = await listRoles()
      setRoles(data)
    } catch (e: any) {
      toast('Failed to load roles', { description: e?.response?.data?.error ?? 'Server error' })
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => { reload() }, [])

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase()
    return roles.filter(r =>
      !s ||
      r.name.toLowerCase().includes(s) ||
      (r.description ?? '').toLowerCase().includes(s)
    ).sort((a, b) => a.name.localeCompare(b.name))
  }, [roles, q])

  function onOpenEdit(r: Role) {
    setOpenEdit(true)
    ;(async () => {
      try {
        const [detail, perms] = await Promise.all([
          getRoleById(r.role_id),
          listPermissions(),
        ])
        setRoleEdit(detail)
        setAllPerms(perms)
        const selected: GridSelection = {}
        detail.permissions.forEach(p => { selected[p.permission_id] = true })
        setSel(selected)
      } catch (e: any) {
        toast('Failed to load role', { description: e?.response?.data?.error ?? 'Server error' })
        setOpenEdit(false)
      }
    })()
  }

  async function submitCreate(payload: { name: string; description: string; permissionIds: string[] }) {
    try {
      await createRole(payload)
      toast('Role created')
      setOpenCreate(false)
      await reload()
    } catch (e: any) {
      const status = e?.response?.status
      const msg = status === 409 ? 'Role name already exists' : e?.response?.data?.error ?? 'Server error'
      toast('Create failed', { description: msg })
    }
  }

  async function submitSavePermissions() {
    if (!roleEdit) return
    const permissionIds = Object.entries(sel).filter(([, v]) => v).map(([k]) => k)
    if (permissionIds.length < 1) {
      toast('Role must keep at least one permission')
      return
    }
    try {
      await replaceRolePermissions(roleEdit.role_id, permissionIds)
      toast('Permissions updated')
      setOpenEdit(false)
      await reload()
    } catch (e: any) {
      toast('Update failed', { description: e?.response?.data?.error ?? 'Server error' })
    }
  }

  async function onDelete(r: Role) {
    if (!confirm(`Delete role "${r.name}"?`)) return
    try {
      await deleteRole(r.role_id)
      toast('Role deleted')
      await reload()
    } catch (e: any) {
      const msg = e?.response?.data?.error ?? 'Server error'
      toast('Delete failed', { description: msg })
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold">Roles</h2>
          <p className="text-sm text-muted-foreground">Define what users can do by assigning permissions to roles.</p>
        </div>

        <div className="flex items-center gap-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search roles…" className="w-64" />
          <Dialog open={openCreate} onOpenChange={setOpenCreate}>
            <DialogTrigger asChild>
              <Button>Create role</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-3xl p-0 max-h-[85vh]">
                <div className="grid grid-rows-[auto,1fr] max-h-[85vh]">
                    <DialogHeader className="px-6 pt-6 pb-3">
                        <DialogTitle>Create role</DialogTitle>
                        </DialogHeader>
                        <div className="overflow-y-auto px-6 pt-2 pb-6">
                            <RoleForm
                            mode="create"
                            onCancel={() => setOpenCreate(false)}
                            onSubmit={submitCreate}
                            defaultGuest
                            />
                        </div>
                 </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-md border overflow-hidden">
        <Table>
          <TableHeader className="sticky top-0">
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="w-[25%] text-sidebar-foreground">Name</TableHead>
              <TableHead className="text-sidebar-foreground">Description</TableHead>
              <TableHead className="w-[1%] text-sidebar-foreground text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">Loading…</TableCell></TableRow>
            )}
            {!loading && filtered.length === 0 && (
              <TableRow><TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">No roles match your search.</TableCell></TableRow>
            )}
            {filtered.map(r => (
              <TableRow key={r.role_id}>
                <TableCell className="font-medium">{r.name}</TableCell>
                <TableCell className="text-sm">{r.description}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => onOpenEdit(r)}>Edit</Button>
                    {r.name !== 'admin' && (
                      <Button variant="destructive" size="sm" onClick={() => onDelete(r)}>Delete</Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Edit dialog */}
      <Dialog open={openEdit} onOpenChange={setOpenEdit}>
        <DialogContent className="sm:max-w-4xl p-0 max-h-[85vh]">
            <div className="grid grid-rows-[auto,1fr,auto] max-h-[85vh]">
                <DialogHeader className="px-6 pt-6 pb-3">
                    <DialogTitle>Edit role permissions{roleEdit ? ` — ${roleEdit.name}` : ''}</DialogTitle>
                    </DialogHeader>
                    <div className="overflow-y-auto px-6 pt-2">
                        {roleEdit ? (
                            <>
                            {roleEdit.name === 'admin' && (
                                <div className="rounded-md border p-3 mb-2 text-xs text-muted-foreground">
                                    This role is protected. You may view but should not change its permissions.
                                    </div>
                                )}
                                <RolePermissionGrid allPermissions={allPerms} selection={sel} onChange={setSel} className="mt-2" />
                                </>
                                ) : (
                                <div className="p-6 text-sm text-muted-foreground">Loading…</div>
                                )}
                                </div>
                                <div className="flex justify-end gap-2 px-6 pb-6">
                                    <Button variant="outline" onClick={() => setOpenEdit(false)}>Close</Button>
                                    <Button onClick={submitSavePermissions} disabled={roleEdit?.name === 'admin'}>Save</Button>
                                </div>
                </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
