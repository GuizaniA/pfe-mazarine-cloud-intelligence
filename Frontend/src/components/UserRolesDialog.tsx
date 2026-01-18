
import * as React from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { listRoles } from '@/services/role'
import { getUserRoles, assignUserRole, removeUserRole, getUserById } from '@/services/user-admin'


export default function UserRolesDialog({
  open,
  onOpenChange,
  userId,
  onUpdated,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  userId?: string
  onUpdated?: () => void
}) {
  const [roles, setRoles] = React.useState<{ role_id: string; name: string }[]>([])
  const [direct, setDirect] = React.useState<Set<string>>(new Set())
  const [viaGroup, setViaGroup] = React.useState<Set<string>>(new Set())
  const [groupMap, setGroupMap] = React.useState<{ group_id: string; name: string; roles: string[] }[]>([])
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!open || !userId) return
    ;(async () => {
      try {
        const [all, current, user] = await Promise.all([listRoles(), getUserRoles(userId), getUserById(userId)])
        setRoles(all)
        setDirect(new Set(current.directRoles))
        setViaGroup(new Set(current.groupRoles))

        // Build group -> roles list for the read-only panel
        const gm = (user.groups ?? []).map((g: any) => ({
          group_id: g.group_id, // requires getUserById to include group_id (you patched backend)
          name: g.name,
          roles: (g.roles ?? []).map((r: any) => r.name),
        }))
        setGroupMap(gm)
      } catch (error: any) {
        console.error('Unable to load roles',error)
        onOpenChange(false)
      }
    })()
  }, [open, userId, onOpenChange])

  async function save() {
    if (!userId) return
    setBusy(true)
    try {
      // Only change direct roles (via-group are read-only here)
      const current = await getUserRoles(userId)
      const currentDirect = new Set(current.directRoles)

      const adds = Array.from(direct).filter((n) => !currentDirect.has(n) && !viaGroup.has(n))
      const removes = Array.from(currentDirect).filter((n) => !direct.has(n))

      for (const name of adds) {
        const role = roles.find((r) => r.name === name)
        if (role) {
          try {
            await assignUserRole(userId, role.role_id)
          } catch (error: any) {
            console.error('Assign failed', error)
          }
        }
      }
      for (const name of removes) {
        const role = roles.find((r) => r.name === name)
        if (role) {
          try {
            await removeUserRole(userId, role.role_id)
          } catch (error: any) {
            console.error('Remove failed',error)
          }
        }
      }

      toast('Roles updated')
      onOpenChange(false)
      onUpdated?.()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Manage roles</DialogTitle>
        </DialogHeader>

        <div className="grid md:grid-cols-2 gap-4">
          {/* Left: direct roles user can toggle */}
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Direct roles</p>
            <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto border rounded p-3">
              {roles.map((r) => {
                const isVia = viaGroup.has(r.name)
                const isDirect = direct.has(r.name)
                return (
                  <label key={r.role_id} className={`flex items-center gap-2 text-sm ${isVia ? 'opacity-70' : ''}`}>
                    <input
                      type="checkbox"
                      className="accent-amber-600"
                      checked={isDirect || isVia}
                      disabled={isVia} // via-group cannot be edited here
                      onChange={() => {
                        setDirect((prev) => {
                          const next = new Set(prev)
                          if (isDirect) next.delete(r.name)
                          else next.add(r.name)
                          return next
                        })
                      }}
                    />
                    {r.name}
                  </label>
                )
              })}
            </div>
          </div>

          {/* Right: read-only “roles via groups” with deep links */}
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Roles via groups</p>
            <div className="rounded border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-sidebar text-sidebar-foreground">
                  <tr>
                    <th className="text-left px-3 py-2">Group</th>
                    <th className="text-left px-3 py-2">Roles</th>
                    <th className="text-right px-3 py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {groupMap.length === 0 ? (
                    <tr>
                      <td className="px-3 py-2 text-muted-foreground" colSpan={3}>
                        No roles via groups.
                      </td>
                    </tr>
                  ) : (
                    groupMap.map((g) => (
                      <tr key={g.group_id} className="border-t">
                        <td className="px-3 py-2">{g.name}</td>
                        <td className="px-3 py-2">{g.roles.join(', ') || '—'}</td>
                        <td className="px-3 py-2 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => window.location.assign(`/groups/${g.group_id}`)}
                          >
                            View group
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
