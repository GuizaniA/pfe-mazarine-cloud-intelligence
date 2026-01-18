
import * as React from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { listGroups, addUser as addUserToGroup, removeUser as removeUserFromGroup, type Group } from '@/services/group'
import { getUserById } from '@/services/user-admin'

export default function UserGroupsDialog({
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
  const [groups, setGroups] = React.useState<Group[]>([])
  const [userGroups, setUserGroups] = React.useState<Set<string>>(new Set())
  const [q, setQ] = React.useState('')
  const [busyId, setBusyId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open || !userId) return
    ;(async () => {
      try {
        const [gs, u] = await Promise.all([listGroups(), getUserById(userId)])
        setGroups(gs)
        setUserGroups(new Set((u.groups ?? []).map(g => g.name)))
      } catch (error: any) {
        console.error('Unable to load groups', error)
        onOpenChange(false)
      }
    })()
  }, [open, userId, onOpenChange])

  const filtered = React.useMemo(() => {
    const s = q.trim().toLowerCase()
    return groups
      .filter(g => !s || g.name.toLowerCase().includes(s))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [groups, q])

  async function add(g: Group) {
    if (!userId) return
    setBusyId(g.group_id)
    try {
      await addUserToGroup(g.group_id, userId)
      setUserGroups(prev => new Set(prev).add(g.name))
      toast(`Added to ${g.name}`)
      onUpdated?.()
    } catch (error: any) {
      console.error('Add failed', error)
    } finally {
      setBusyId(null)
    }
  }

  async function remove(g: Group) {
    if (!userId) return
    setBusyId(g.group_id)
    try {
      await removeUserFromGroup(g.group_id, userId)
      setUserGroups(prev => {
        const next = new Set(prev)
        next.delete(g.name)
        return next
      })
      toast(`Removed from ${g.name}`)
      onUpdated?.()
    } catch (error: any) {
      console.error('Remove failed', error)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>Manage groups</DialogTitle></DialogHeader>
        <div className="flex items-center justify-between gap-2 mb-3">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search group by name…" className="w-72" />
        </div>
        <div className="rounded-md border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-sidebar text-sidebar-foreground">
              <tr>
                <th className="text-left px-3 py-2">Name</th>
                <th className="text-left px-3 py-2">Type</th>
                <th className="text-right px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(g => {
                const has = userGroups.has(g.name)
                return (
                  <tr key={g.group_id} className="border-t">
                    <td className="px-3 py-2">{g.name}</td>
                    <td className="px-3 py-2">{g.external_id ? 'Imported' : 'Local'}</td>
                    <td className="px-3 py-2 text-right">
                      {has ? (
                        <Button variant="outline" size="sm" onClick={() => remove(g)} disabled={busyId === g.group_id}>Remove</Button>
                      ) : (
                        <Button size="sm" onClick={() => add(g)} disabled={busyId === g.group_id}>Add</Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex justify-end pt-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
