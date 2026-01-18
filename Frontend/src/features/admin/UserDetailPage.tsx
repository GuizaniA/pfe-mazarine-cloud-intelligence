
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

import UserForm from '@/components/UserForm'
import UserRolesDialog from '@/components/UserRolesDialog'
import UserGroupsDialog from '@/components/UserGroupsDialog'

import {
  getUserById, getUserRoles, getUserPermissions, updateUser,
  type UserDetail
} from '@/services/user-admin'

type TabKey = 'overview' | 'roles' | 'permissions'
type ActionKey = 'all' | 'read' | 'create' | 'update' | 'delete'

export default function UserDetailPage() {
  const nav = useNavigate()
  const { userId } = useParams<{ userId: string }>()
  const [tab, setTab] = React.useState<TabKey>('overview')

  const [user, setUser] = React.useState<UserDetail | null>(null)
  const [loading, setLoading] = React.useState(true)

  const [rLoading, setRLoading] = React.useState(true)
  const [directRoles, setDirectRoles] = React.useState<string[]>([])
  const [groupRoles, setGroupRoles] = React.useState<string[]>([])
  const [allRoles, setAllRoles] = React.useState<string[]>([])

  const [pLoading, setPLoading] = React.useState(false)
  const [perms, setPerms] = React.useState<string[]>([])
  const [action, setAction] = React.useState<ActionKey>('all')
  const [domain, setDomain] = React.useState('')

  const [openEdit, setOpenEdit] = React.useState(false)
  const [openRoles, setOpenRoles] = React.useState(false)
  const [openGroups, setOpenGroups] = React.useState(false)

  React.useEffect(() => {
    if (!userId) return
    ;(async () => {
      try {
        const u = await getUserById(userId)
        setUser(u)
      } catch (e: any) {
        toast('Failed to load user', { description: e?.response?.data?.error ?? 'Server error' })
      } finally {
        setLoading(false)
      }
    })()
  }, [userId])

  React.useEffect(() => {
    if (!userId) return
    setRLoading(true)
    getUserRoles(userId)
      .then(({ directRoles, groupRoles, allRoles }) => {
        setDirectRoles(directRoles); setGroupRoles(groupRoles); setAllRoles(allRoles)
      })
      .finally(() => setRLoading(false))
  }, [userId])

  React.useEffect(() => {
    if (tab !== 'permissions' || !userId) return
    setPLoading(true)
    getUserPermissions(userId)
      .then(({ permissions }) => setPerms(permissions || []))
      .catch((e: any) => toast('Failed to load permissions', { description: e?.response?.data?.error ?? 'Server error' }))
      .finally(() => setPLoading(false))
  }, [tab, userId])

  async function submitEdit(payload: any) {
    if (!user) return
    try {
      const updated = await updateUser(user.user_id, payload)
      setUser(updated as any)
      toast('User updated')
      setOpenEdit(false)
    } catch (e: any) {
      toast('Update failed', { description: e?.response?.data?.error ?? 'Server error' })
    }
  }

  const filteredPerms = React.useMemo(() => {
    const list = perms || []
    return list.filter(name => {
      const [dom, act] = name.includes('.') ? (name.split('.') as [string, string]) : [name, '']
      if (action !== 'all' && act !== action) return false
      if (domain.trim() && !dom.toLowerCase().includes(domain.trim().toLowerCase())) return false
      return true
    }).sort((a, b) => a.localeCompare(b))
  }, [perms, action, domain])

  const fullName = user ? [user.first_name, user.last_name].filter(Boolean).join(' ') : ''

  return (
    <div className="space-y-6">
      {/* header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-semibold">{user?.email ?? 'User'}</h2>
            {user && (
              user.is_active ? <Badge className="bg-green-600">Active</Badge> : <Badge variant="outline">Inactive</Badge>
            )}
          </div>
          {fullName && <p className="text-sm text-muted-foreground mt-1">{fullName} — {user?.job_title || '—'}</p>}
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => nav('/users')}>Back to Users</Button>
          
          <Button variant="outline" onClick={() => setOpenGroups(true)} disabled={!user}>Manage groups</Button>
          <Button variant="outline" onClick={() => setOpenRoles(true)} disabled={!user}>Manage roles</Button>
          {user && !user.is_active && (
            <Button
              variant="destructive"
              onClick={async () => {
                if (!confirm(`Permanently delete ${user.email}? This cannot be undone.`)) return
                try {
                  const { purgeUser } = await import('@/services/user-admin')
                  await purgeUser(user.user_id)
                  toast('User purged'); nav('/users')
                } catch (e: any) {
                  toast('Purge failed', { description: e?.response?.data?.error ?? 'Server error' })
                }
              }}
            >
              Purge
            </Button>
          )}
        </div>
      </div>

      {/* tabs (pill style) */}
      <Tabs value={tab} onValueChange={v => setTab(v as TabKey)}>
        <TabsList className="p-1 rounded-md border bg-transparent w-fit">
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="overview">Overview</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="roles">Roles</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="permissions">Permissions</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview">
          {loading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : !user ? (
            <div className="text-sm text-muted-foreground">User not found.</div>
          ) : (
            <div className="grid gap-3">
              <div className="rounded-md border p-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div><span className="text-muted-foreground">Email:</span> <span className="ml-2">{user.email}</span></div>
                  <div><span className="text-muted-foreground">Name:</span> <span className="ml-2">{fullName || '—'}</span></div>
                  <div><span className="text-muted-foreground">Phone:</span> <span className="ml-2">{user.phone || '—'}</span></div>
                  <div><span className="text-muted-foreground">Job title:</span> <span className="ml-2">{user.job_title || '—'}</span></div>
                  <div><span className="text-muted-foreground">Field:</span> <span className="ml-2">{user.field?.name || '—'}</span></div>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Roles */}
        <TabsContent value="roles">
          {rLoading ? (
            <div className="text-sm text-muted-foreground">Loading roles…</div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {/* Direct roles */}
              <div className="rounded-md border overflow-hidden">
                <div className="px-3 py-2 bg-sidebar text-sidebar-foreground text-sm font-medium">Direct roles</div>
                <ul className="p-3 text-sm">
                  {directRoles.length === 0 ? <li className="text-muted-foreground">None</li> : directRoles.map(r => <li key={r}>{r}</li>)}
                </ul>
              </div>
              {/* Roles via groups (grouped) */}
              <div className="rounded-md border overflow-hidden">
                <div className="px-3 py-2 bg-sidebar text-sidebar-foreground text-sm font-medium">Roles via groups</div>
                <div className="p-0">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/60">
                        <th className="text-left px-3 py-2">Group</th>
                        <th className="text-left px-3 py-2">Roles</th>
                        <th className="text-right px-3 py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!user?.groups || user.groups.length === 0) ? (
                        <tr><td className="px-3 py-2 text-muted-foreground" colSpan={3}>No group roles.</td></tr>
                      ) : user.groups.map((g: any) => (
                        <tr key={g.group_id} className="border-t">
                          <td className="px-3 py-2">{g.name}</td>
                          <td className="px-3 py-2">{(g.roles ?? []).map((r:any) => r.name).join(', ') || '—'}</td>
                          <td className="px-3 py-2 text-right">
                            <Button variant="outline" size="sm" onClick={() => nav(`/groups/${g.group_id}`)}>Open group</Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Permissions */}
        <TabsContent value="permissions">
          <div className="space-y-3">
            <div className="flex gap-2 items-end flex-wrap">
              <div>
                <label className="block text-sm mb-1">Action</label>
                <Select value={action} onValueChange={(v) => setAction(v as ActionKey)}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="Action" /></SelectTrigger>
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
                <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="e.g. user, role, group…" />
              </div>
              <div className="flex gap-2 pb-0.5">
                <Button variant="outline" onClick={() => { setAction('all'); setDomain(''); }}>Clear</Button>
              </div>
            </div>

            {pLoading ? (
              <div className="text-sm text-muted-foreground">Loading permissions…</div>
            ) : (
              <div className="rounded-md border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                      <TableHead className="text-sidebar-foreground">Permission</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPerms.length === 0 ? (
                      <TableRow><TableCell className="h-16 text-sm text-muted-foreground">No permissions match your filters.</TableCell></TableRow>
                    ) : (
                      filteredPerms.map(p => (
                        <TableRow key={p}><TableCell className="text-sm">{p}</TableCell></TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* dialogs */}
      <Dialog open={openEdit} onOpenChange={setOpenEdit}>
        <DialogContent className="sm:max-w-2xl p-0 max-h-[85vh]">
          <div className="grid grid-rows-[auto,1fr] max-h-[85vh]">
            <DialogHeader className="px-6 pt-6 pb-3">
              <DialogTitle>Edit user{user ? ` — ${user.email}` : ''}</DialogTitle>
            </DialogHeader>
            <div className="overflow-y-auto px-6 pb-6">
              {user && (
                <UserForm
                  mode="edit"
                  initial={{
                    email: user.email,
                    firstName: user.first_name,
                    lastName: user.last_name,
                    phone: user.phone,
                    jobTitle: user.job_title,
                    fieldId: user.field?.field_id ?? undefined,
                  }}
                  onSubmit={submitEdit}
                  onCancel={() => setOpenEdit(false)}
                />
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <UserGroupsDialog
        open={openGroups}
        onOpenChange={setOpenGroups}
        userId={user?.user_id}
        onUpdated={async () => {
          if (userId) {
            const u = await getUserById(userId)
            setUser(u)
            if (tab === 'roles') {
              const r = await getUserRoles(userId)
              setDirectRoles(r.directRoles); setGroupRoles(r.groupRoles); setAllRoles(r.allRoles)
            }
          }
        }}
      />
      <UserRolesDialog
        open={openRoles}
        onOpenChange={setOpenRoles}
        userId={user?.user_id}
        onUpdated={async () => {
          if (userId) {
            const r = await getUserRoles(userId)
            setDirectRoles(r.directRoles); setGroupRoles(r.groupRoles); setAllRoles(r.allRoles)
            if (tab === 'permissions') {
              const p = await getUserPermissions(userId)
              setPerms(p.permissions || [])
            }
          }
        }}
      />
    </div>
  )
}
