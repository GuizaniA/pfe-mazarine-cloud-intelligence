
import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { listGroups, createGroup, updateGroup, deleteGroup, type Group } from '@/services/group'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import GroupForm from '@/components/GroupForm'

type Tab = 'imported' | 'local'

export default function GroupsPage() {
  const nav = useNavigate()
  const [all, setAll] = React.useState<Group[]>([])
  const [q, setQ] = React.useState('')
  const [tab, setTab] = React.useState<Tab>('local') // CHANGED: default to Local
  const [loading, setLoading] = React.useState(true)

  const [openCreate, setOpenCreate] = React.useState(false)
  const [openEdit, setOpenEdit] = React.useState(false)
  const [editGroup, setEditGroup] = React.useState<Group | null>(null)

  async function reload() {
    setLoading(true)
    try {
      const data = await listGroups()
      setAll(data)
    } catch (e: any) {
      toast('Failed to load groups', { description: e?.response?.data?.error ?? 'Server error' })
    } finally {
      setLoading(false)
    }
  }

  React.useEffect(() => { reload() }, [])

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase()
    return all
      .filter(g => (tab === 'imported' ? !!g.external_id : !g.external_id))
      .filter(g => !s || g.name.toLowerCase().includes(s) || (g.description ?? '').toLowerCase().includes(s))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [all, q, tab])

  function onOpenEdit(g: Group) {
    setEditGroup(g)
    setOpenEdit(true)
  }

  async function submitCreate(payload: { name: string; description?: string | null; roleIds: string[] }) {
    try {
      await createGroup(payload)
      toast('Group created')
      setOpenCreate(false)
      await reload()
      setTab('local')
    } catch (e: any) {
      const status = e?.response?.status
      const msg = status === 409 ? 'Group name already exists' : e?.response?.data?.error ?? 'Server error'
      toast('Create failed', { description: msg })
    }
  }

  async function submitEdit(payload: { name: string; description?: string | null }) {
    if (!editGroup) return
    try {
      await updateGroup(editGroup.group_id, { name: payload.name, description: payload.description })
      toast('Group updated')
      setOpenEdit(false)
      await reload()
    } catch (e: any) {
      toast('Update failed', { description: e?.response?.data?.error ?? 'Server error' })
    }
  }

  async function onDelete(g: Group) {
    if (!confirm(`Delete group "${g.name}"?`)) return
    try {
      await deleteGroup(g.group_id)
      toast('Group deleted')
      await reload()
    } catch (e: any) {
      const msg = e?.response?.data?.error ?? 'Server error'
      toast('Delete failed', { description: msg })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold">Groups</h2>
          <p className="text-sm text-muted-foreground">
            Imported (SSO) groups allow editing description, members, and roles. Local groups are fully editable.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search groups…" className="w-64" />
          <div className="inline-flex rounded-md border">
          <button
              className={`px-3 py-1.5 text-sm ${tab === 'local' ? 'bg-sidebar text-sidebar-foreground' : ''}`}
              onClick={() => setTab('local')}
            >Local</button>
            <button
              className={`px-3 py-1.5 text-sm ${tab === 'imported' ? 'bg-sidebar text-sidebar-foreground' : ''}`}
              onClick={() => setTab('imported')}
            >Imported</button>

          </div>

          {tab === 'local' && (
            <Dialog open={openCreate} onOpenChange={setOpenCreate}>
              <DialogTrigger asChild>
                <Button>New group</Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl p-0 max-h-[85vh]">
                <div className="grid grid-rows-[auto,1fr] max-h-[85vh]">
                  <DialogHeader className="px-6 pt-6 pb-3">
                    <DialogTitle>Create group</DialogTitle>
                  </DialogHeader>
                  <div className="overflow-y-auto px-6 pb-6">
                    <GroupForm
                      mode="create"
                      defaultGuest
                      onSubmit={submitCreate}
                      onCancel={() => setOpenCreate(false)}
                    />
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="rounded-md border overflow-hidden">
        <Table>
          <TableHeader className="sticky top-0">
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="w-[30%] text-sidebar-foreground">Name</TableHead>
              <TableHead className="w-[10%] text-sidebar-foreground">Type</TableHead>
              <TableHead className="w-[10%] text-sidebar-foreground">#Users</TableHead>
              <TableHead className="w-[20%] text-sidebar-foreground">Roles</TableHead>
              <TableHead className="w-[20%] text-sidebar-foreground">Description</TableHead>
              <TableHead className="w-[1%] text-right text-sidebar-foreground">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">Loading…</TableCell></TableRow>
            )}
            {!loading && filtered.length === 0 && (
              <TableRow><TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                {tab === 'imported' ? 'No SSO groups yet.' : 'No local groups yet.'}
              </TableCell></TableRow>
            )}
            {filtered.map(g => {
              const isImported = !!g.external_id
              return (
                <TableRow key={g.group_id}>
                  <TableCell className="font-medium">{g.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={isImported ? '' : 'bg-amber-50'}>{isImported ? 'Imported' : 'Local'}</Badge>
                  </TableCell>
                  <TableCell>{g.users?.length ?? 0}</TableCell>
                  <TableCell className="text-sm">
                    {(g.roles ?? []).map(r => (
                      <span key={r.role_id} className="inline-block mr-1 mb-1 rounded bg-muted px-2 py-0.5 text-xs">{r.name}</span>
                    ))}
                  </TableCell>
                  <TableCell className="text-sm">{g.description}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      {/* CHANGED: only Edit · View · Delete */}
                      <Button variant="outline" size="sm" onClick={() => onOpenEdit(g)}>Edit</Button>
                      <Button variant="outline" size="sm" onClick={() => nav(`/groups/${g.group_id}`)}>View</Button>
                      <Button variant="destructive" size="sm" onClick={() => onDelete(g)}>Delete</Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      {/* Edit Group (local or SSO) */}
      <Dialog open={openEdit} onOpenChange={setOpenEdit}>
        <DialogContent className="sm:max-w-2xl p-0 max-h-[85vh]">
          <div className="grid grid-rows-[auto,1fr] max-h-[85vh]">
            <DialogHeader className="px-6 pt-6 pb-3">
              <DialogTitle>Edit group{editGroup ? ` — ${editGroup.name}` : ''}</DialogTitle>
            </DialogHeader>
            <div className="overflow-y-auto px-6 pb-6">
              {editGroup && (
                <GroupForm
                  mode="edit"
                  initial={{ name: editGroup.name, description: editGroup.description }}
                  onSubmit={submitEdit}
                  onCancel={() => setOpenEdit(false)}
                  lockedName={!!editGroup.external_id}
                  hideRoles
                />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
