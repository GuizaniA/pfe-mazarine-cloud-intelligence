import * as React from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { listRoles, type Role } from '@/services/role'
import { assignRoles, removeRole, type Group } from '@/services/group'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  group: Group | null
  onUpdated: (g: Group) => void
}

export default function GroupRolesDialog({ open, onOpenChange, group, onUpdated }: Props) {
  const [roles, setRoles] = React.useState<Role[]>([])
  const [filter, setFilter] = React.useState('')
  const [sel, setSel] = React.useState<Record<string, boolean>>({})
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    let alive = true
    if (!open || !group) return
    ;(async () => {
      try {
        const rs = await listRoles()
        if (!alive) return
        setRoles(rs)
        const map: Record<string, boolean> = {}
        group.roles.forEach(r => { map[r.role_id] = true })
        setSel(map)
      } catch (error: any) {
        console.error('Failed to load roles', error)
      }
    })()
    return () => { alive = false }
  }, [open, group])

  function toggle(id: string) {
    setSel(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const filtered = React.useMemo(() => {
    const s = filter.trim().toLowerCase()
    return s ? roles.filter(r => r.name.toLowerCase().includes(s)) : roles
  }, [roles, filter])

  function selectAllFiltered() {
    setSel(prev => {
      const next = { ...prev }
      for (const r of filtered) next[r.role_id] = true
      return next
    })
  }
  function clearFiltered() {
    setSel(prev => {
      const next = { ...prev }
      for (const r of filtered) next[r.role_id] = false
      return next
    })
  }

  async function save() {
    if (!group) return
    setBusy(true)
    try {
      const current = new Set(group.roles.map(r => r.role_id))
      const next = new Set(Object.entries(sel).filter(([, v]) => v).map(([k]) => k))
      const toAdd = Array.from(next).filter(id => !current.has(id))
      const toRemove = Array.from(current).filter(id => !next.has(id))

      let updated = group
      if (toAdd.length) {
        updated = await assignRoles(group.group_id, toAdd)
      }
      for (const rid of toRemove) {
        updated = await removeRole(group.group_id, rid)
      }
      onUpdated(updated)
      toast('Group roles updated')
      onOpenChange(false)
    } catch (error: any) {
     
      console.error('Update failed:', error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Manage roles {group ? `— ${group.name}` : ''}</DialogTitle>
        </DialogHeader>
        {!group ? (
          <div className="p-6 text-sm text-muted-foreground">No group selected.</div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-2">
              <div className="flex-1">
                <Label className="mb-1 block text-sm">Filter roles</Label>
                <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Type to filter…" />
              </div>
              <div className="flex items-center gap-2 pb-0.5">
                <Button variant="outline" size="sm" onClick={selectAllFiltered}>Select all</Button>
                <Button variant="outline" size="sm" onClick={clearFiltered}>Clear</Button>
              </div>
            </div>

            <div className="rounded-md border p-3 max-h-64 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filtered.map(r => (
                  <label key={r.role_id} className="inline-flex items-center gap-2 text-sm">
                    <Checkbox checked={!!sel[r.role_id]} onCheckedChange={() => toggle(r.role_id)} />
                    <span>{r.name}</span>
                  </label>
                ))}
                {filtered.length === 0 && (
                  <div className="text-sm text-muted-foreground">No roles match your filter.</div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
              <Button onClick={save} disabled={busy}>Save</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
