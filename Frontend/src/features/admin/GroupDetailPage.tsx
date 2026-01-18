// src/features/admin/groups/GroupDetailPage.tsx
import * as React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from 'sonner'
import {getGroup,getGroupPermissions,updateGroup,deleteGroup,type Group,type GroupPermissions} from '@/services/group'
import GroupForm from '@/components/GroupForm'
import GroupMembersDialog from '@/components/GroupMembersDialog'
import GroupRolesDialog from '@/components/GroupRolesDialog'

type TabKey = 'members' | 'roles' | 'permissions'
type ActionKey = 'all' | 'read' | 'create' | 'update' | 'delete'

export default function GroupDetailPage() {
  const nav = useNavigate()
  const { groupId } = useParams<{ groupId: string }>()
  const [tab, setTab] = React.useState<TabKey>('members')

  const [group, setGroup] = React.useState<Group | null>(null)
  const [loading, setLoading] = React.useState(true)

  const [perms, setPerms] = React.useState<GroupPermissions | null>(null)
  const [pLoading, setPLoading] = React.useState(false)

  // dialogs 
  const [openEdit, setOpenEdit] = React.useState(false)
  const [openMembers, setOpenMembers] = React.useState(false)
  const [openRoles, setOpenRoles] = React.useState(false)

  // permission filters
  const [action, setAction] = React.useState<ActionKey>('all')
  const [domain, setDomain] = React.useState('')

  React.useEffect(() => {
    if (!groupId) return
    ;(async () => {
      try {
        const g = await getGroup(groupId)
        setGroup(g)
      } catch (e: any) {
        toast('Failed to load group', { description: e?.response?.data?.error ?? 'Server error' })
      } finally {
        setLoading(false)
      }
    })()
  }, [groupId])

  React.useEffect(() => {
    if (tab !== 'permissions' || !groupId) return
    setPLoading(true)
    getGroupPermissions(groupId)
      .then(setPerms)
      .catch((e: any) => toast('Failed to load permissions', { description: e?.response?.data?.error ?? 'Server error' }))
      .finally(() => setPLoading(false))
  }, [tab, groupId])

  async function submitEdit(payload: { name: string; description?: string | null }) {
    if (!group) return
    try {
      const updated = await updateGroup(group.group_id, { name: payload.name, description: payload.description })
      setGroup(updated)
      toast('Group updated')
      setOpenEdit(false)
    } catch (e: any) {
      toast('Update failed', { description: e?.response?.data?.error ?? 'Server error' })
    }
  }



  const isImported = !!group?.external_id

  const filteredPerms = React.useMemo(() => {
    if (!perms) return []
    return perms.permissions.filter(p => {
      const [dom, act] = p.name.includes('.') ? p.name.split('.') as [string, string] : [p.name, '']
      if (action !== 'all' && act !== action) return false
      if (domain.trim() && !dom.toLowerCase().includes(domain.trim().toLowerCase())) return false
      return true
    }).sort((a, b) => a.name.localeCompare(b.name))
  }, [perms, action, domain])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-semibold">{group?.name ?? 'Group'}</h2>
            {group && (
              <Badge variant="outline" className={isImported ? '' : 'bg-amber-50'}>
                {isImported ? 'Imported' : 'Local'}
              </Badge>
            )}
          </div>
          {group?.description && <p className="text-sm text-muted-foreground mt-1">{group.description}</p>}
        </div>

        <div className="flex gap-2">
          
          <Button variant="outline" onClick={() => nav('/groups')}>Back to Groups</Button>
          
          <Button variant="outline" onClick={() => setOpenEdit(true)} disabled={!group}>Edit</Button>
        </div>
      </div>

      {/* Tabs styled like badges */}
      <Tabs value={tab} onValueChange={v => setTab(v as TabKey)}>
        <TabsList className="p-1 rounded-md border bg-transparent w-fit">
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="members">Members</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="roles">Roles</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="permissions">Permissions</TabsTrigger>
        </TabsList>

        {/* Members */}
        <TabsContent value="members">
          <div className="flex justify-end mb-2">
            <Button variant="outline" onClick={() => setOpenMembers(true)} disabled={!group}>Manage members</Button>
          </div>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                  <TableHead className="text-sidebar-foreground">Email</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(group?.users || []).length === 0 ? (
                  <TableRow><TableCell className="h-16 text-sm text-muted-foreground">No members yet.</TableCell></TableRow>
                ) : (
                  group!.users.map(m => (
                    <TableRow key={m.user_id}>
                      <TableCell className="text-sm">{m.email}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Roles */}
        <TabsContent value="roles">
          <div className="flex justify-end mb-2">
            <Button variant="outline" onClick={() => setOpenRoles(true)} disabled={!group}>Manage roles</Button>
          </div>
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                  <TableHead className="text-sidebar-foreground">Role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(group?.roles || []).length === 0 ? (
                  <TableRow><TableCell className="h-16 text-sm text-muted-foreground">No roles assigned.</TableCell></TableRow>
                ) : (
                  group!.roles.map(r => (
                    <TableRow key={r.role_id}>
                      <TableCell className="text-sm">{r.name}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Effective permissions */}
        <TabsContent value="permissions">
          <div className="space-y-3">
            <div className="flex gap-2 items-end flex-wrap">
              {/* CHANGED: Select instead of pills */}
              <div>
                <label className="block text-sm mb-1">Action</label>
                <Select value={action} onValueChange={(v) => setAction(v as ActionKey)}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Action" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="read">read</SelectItem>
                    <SelectItem value="create">create</SelectItem>
                    <SelectItem value="update">update</SelectItem>
                    <SelectItem value="delete">delete</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="block text-sm mb-1">Filter domain</label>
                <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="e.g. field, well, group…" />
              </div>
              <div className="flex gap-2 pb-0.5">
                <Button variant="outline" onClick={() => { setAction('all'); setDomain('') }}>Clear</Button>
                
              </div>
            </div>

            {pLoading && <div className="text-sm text-muted-foreground">Loading permissions…</div>}
            {!pLoading && perms && (
              <div className="rounded-md border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                      <TableHead className="text-sidebar-foreground">Permission</TableHead>
                      <TableHead className="text-sidebar-foreground">Description</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPerms.length === 0 ? (
                      <TableRow><TableCell colSpan={2} className="h-16 text-sm text-muted-foreground">No permissions match your filters.</TableCell></TableRow>
                    ) : (
                      filteredPerms.map(p => (
                        <TableRow key={p.permission_id}>
                          <TableCell className="text-sm">{p.name}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{p.description}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Edit metadata only (SSO name locked) */}
      <Dialog open={openEdit} onOpenChange={setOpenEdit}>
        <DialogContent className="sm:max-w-2xl p-0 max-h-[85vh]">
          <div className="grid grid-rows-[auto,1fr] max-h-[85vh]">
            <DialogHeader className="px-6 pt-6 pb-3">
              <DialogTitle>Edit group{group ? ` — ${group.name}` : ''}</DialogTitle>
            </DialogHeader>
            <div className="overflow-y-auto px-6 pb-6">
              {group && (
                <GroupForm
                  mode="edit"
                  initial={{ name: group.name, description: group.description }}
                  onSubmit={submitEdit}
                  onCancel={() => setOpenEdit(false)}
                  lockedName={!!group.external_id}
                  hideRoles
                />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Members & Roles dialogs (same components, just launched from tabs) */}
      <GroupMembersDialog
        open={openMembers}
        onOpenChange={setOpenMembers}
        group={group}
        onUpdated={(g) => setGroup(g)}
      />
      <GroupRolesDialog
        open={openRoles}
        onOpenChange={setOpenRoles}
        group={group}
        onUpdated={(g) => {
          setGroup(g)
          if (tab === 'permissions' && groupId) {
            setPLoading(true)
            getGroupPermissions(groupId).then(setPerms).finally(() => setPLoading(false))
          }
        }}
      />
    </div>
  )
}
