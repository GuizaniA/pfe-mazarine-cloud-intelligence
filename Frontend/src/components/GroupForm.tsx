
import * as React from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { toast } from 'sonner'
import { listRoles, type Role } from '@/services/role'

export interface GroupFormProps {
  mode: 'create' | 'edit'
  initial?: { name?: string; description?: string | null; roleIds?: string[] }
  onSubmit: (payload: { name: string; description?: string | null; roleIds: string[] }) => Promise<void> | void
  onCancel: () => void
  defaultGuest?: boolean
  /** lock the name field (e.g., SSO/imported groups) */
  lockedName?: boolean
  /** hide the "Roles" checklist (we manage roles in a dedicated dialog) */
  hideRoles?: boolean
}

export default function GroupForm({
  mode,
  initial,
  onSubmit,
  onCancel,
  defaultGuest,
  lockedName,
  hideRoles,
}: GroupFormProps) {
  const [name, setName] = React.useState(initial?.name ?? '')
  const [description, setDescription] = React.useState(initial?.description ?? '')
  const [roles, setRoles] = React.useState<Role[]>([])
  const [selected, setSelected] = React.useState<Record<string, boolean>>({})
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const rs = await listRoles()
        if (!alive) return
        setRoles(rs)

        const map: Record<string, boolean> = {}
        if (mode === 'edit' && initial?.roleIds) {
          initial.roleIds.forEach(id => (map[id] = true))
        } else if (mode === 'create' && defaultGuest) {
          for (const r of rs) if (r.name === 'guest') map[r.role_id] = true
        }
        setSelected(map)
      } catch (error: any) {
        console.log('Failed to load roles',error)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [mode, defaultGuest, initial])

  function toggle(roleId: string) {
    setSelected(prev => ({ ...prev, [roleId]: !prev[roleId] }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const roleIds = Object.entries(selected).filter(([, v]) => v).map(([k]) => k)

    if (!name.trim()) return toast('Group name is required')
    // Only enforce "at least one role" on create; in edit flows we use the Roles dialog.
    if (mode === 'create' && !hideRoles && roleIds.length < 1) {
      return toast('Select at least one role')
    }

    setBusy(true)
    try {
      await onSubmit({ name: name.trim(), description: description.trim() || undefined, roleIds })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="grid grid-rows-[auto,1fr,auto] gap-6 max-h-[70vh]" onSubmit={submit}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label className="block mb-2" htmlFor="name">Name</Label>
          <Input
            id="name"
           
            value={name}
            onChange={e => setName(e.target.value)}
            required
            disabled={lockedName}
          />
          {lockedName && (
            <p className="mt-1 text-xs text-muted-foreground">
              This group name is managed by your identity provider.
            </p>
          )}
        </div>
        <div>
          <Label className="block mb-2" htmlFor="desc">Description</Label>
          <Input  id="desc" value={description} onChange={e => setDescription(e.target.value)} />
        </div>
      </div>

      {!hideRoles && (
        <div className="min-h-0 overflow-y-auto space-y-3 pr-1">
          <Label>Roles</Label>
          {loading ? (
            <div className="rounded-md border p-6 text-sm text-muted-foreground">Loading roles…</div>
          ) : (
            <div className="rounded-md border p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-64 overflow-y-auto">
                {roles.map(r => (
                  <label key={r.role_id} className="inline-flex items-center gap-2 text-sm">
                    <Checkbox checked={!!selected[r.role_id]} onCheckedChange={() => toggle(r.role_id)} />
                    <span>{r.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          {mode === 'create' && defaultGuest && (
            <p className="text-xs text-muted-foreground">Preselected: <span className="font-medium">guest</span>. Adjust as needed.</p>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={busy}>{mode === 'create' ? 'Create group' : 'Save changes'}</Button>
      </div>
    </form>
  )
}
