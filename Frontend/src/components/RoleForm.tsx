
import * as React from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import type { Permission } from '@/services/permission'
import { listPermissions } from '@/services/permission'
import RolePermissionGrid, { type GridSelection } from './RolePermissionGrid'

type Mode = 'create' | 'edit'

export interface RoleFormProps {
  mode: Mode
  initial?: { role_id: string; name: string; description: string; permissionIds?: string[] }
  onSubmit: (payload: { name: string; description: string; permissionIds: string[] }) => Promise<void> | void
  onCancel: () => void
  defaultGuest?: boolean // preselect guest perms on create
}

export default function RoleForm({ mode, initial, onSubmit, onCancel, defaultGuest }: RoleFormProps) {
  const [name, setName] = React.useState(initial?.name ?? '')
  const [description, setDescription] = React.useState(initial?.description ?? '')
  const [allPerms, setAllPerms] = React.useState<Permission[]>([])
  const [sel, setSel] = React.useState<GridSelection>({})
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const perms = await listPermissions()
        if (!alive) return
        setAllPerms(perms)

        // initialize selection
        const selected = new Map<string, boolean>()

        // EDIT: use initial.permissionIds if provided
        if (mode === 'edit' && initial?.permissionIds?.length) {
          initial.permissionIds.forEach(id => selected.set(id, true))
        }

        // CREATE: preselect guest defaults if requested
        if (mode === 'create' && defaultGuest) {
          const guestNames = new Set(['field.read', 'well.read'])
          for (const p of perms) {
            if (guestNames.has(p.name)) selected.set(p.permission_id, true)
          }
        }

        setSel(Object.fromEntries(Array.from(selected.entries())))
      } catch (error: any) {
        console.error('Failed to load permissions:', error)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [mode, initial, defaultGuest])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const permissionIds = Object.entries(sel).filter(([, v]) => v).map(([k]) => k)
    if (!name.trim() || !description.trim()) {
      toast('Name and description are required')
      return
    }
    if (permissionIds.length < 1) {
      toast('Role must have at least one permission')
      return
    }

    setBusy(true)
    try {
      await onSubmit({ name: name.trim(), description: description.trim(), permissionIds })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid grid-rows-[auto,1fr,auto] gap-4 max-h-[70vh]" onSubmit={handleSubmit}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label className="block mb-1" htmlFor="name">Name</Label>
          <Input id="name"  value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <Label className="block mb-1" htmlFor="desc">Description</Label>
          <Input id="desc"  value={description} onChange={(e) => setDescription(e.target.value)} required />
        </div>
      </div>

      <div className="space-y-2 min-h-0 overflow-y-auto pr-1">
        <Label>Permissions</Label>
        {loading ? (
          <div className="rounded-md border p-6 text-sm text-muted-foreground">Loading permissions…</div>
        ) : (
          <RolePermissionGrid allPermissions={allPerms} selection={sel} onChange={setSel} />
        )}
        {mode === 'create' && defaultGuest && (
          <p className="text-xs text-muted-foreground">Preselected: guest defaults (field.read, well.read). You can adjust below.</p>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" type="button" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{mode === 'create' ? 'Create role' : 'Save changes'}</Button>
      </div>
    </form>
  )
}
