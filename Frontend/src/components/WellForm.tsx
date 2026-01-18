import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { WellStatus, CreateWellDto, UpdateWellDto, Well } from '@/services/well'
import type { Field } from '@/services/field'
import Calendar28 from '@/components/calendar-28'


const STATUS_OPTIONS: WellStatus[] = ['NEW','DRILLING','COMPLETED','PRODUCING','SHUT_IN','ABANDONED','MAINTENANCE']
type Mode = 'create' | 'edit'

interface Props {
  mode: Mode
  fields: Field[]
  initial?: Partial<Well> & { field_id?: string } // when edit, field_id shown but disabled
  onCancel: () => void
  onSubmit: (payload: CreateWellDto | UpdateWellDto) => Promise<void> | void
}

export default function WellForm({ mode, fields, initial, onCancel, onSubmit }: Props) {
    const [fieldId, setFieldId] = useState(initial?.field_id ?? '')
    const [name, setName] = useState(initial?.name ?? '')
    const [longitude, setLongitude] = useState(initial?.longitude?.toString() ?? '')
    const [latitude, setLatitude] = useState(initial?.latitude?.toString() ?? '')
    const [status, setStatus] = useState<WellStatus>(initial?.status ?? 'NEW')
    const [drilledAt, setDrilledAt] = useState<Date| undefined>(initial?.drilled_at ? new Date(initial.drilled_at) : undefined)
    const [reservoir, setReservoir] = useState<string>(initial?.reservoir ?? '')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)


  const fieldLocked = mode === 'edit'

  const canSubmit = useMemo(() => {
    const lon = Number(longitude); const lat = Number(latitude)
    if (!name.trim()) return false
    if (!fieldId) return false
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return false
    if (lon < -180 || lon > 180) return false
    if (lat < -90 || lat > 90) return false
    return true
  }, [name, fieldId, longitude, latitude])

  useEffect(() => {
    if (!fieldLocked && !fieldId && fields.length > 0) {
      setFieldId(fields[0].field_id)
    }
  }, [fields, fieldId, fieldLocked])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setBusy(true); setError(null)
    try {
      const payloadBase = {
        name: name.trim(),
        longitude: Number(longitude),
        latitude: Number(latitude),
        status,
        drilledAt:  drilledAt?? null,
        reservoir: reservoir?.trim() || null,
      }
      if (mode === 'create') {
        const createPayload: CreateWellDto = { fieldId: fieldId, ...payloadBase }
        await onSubmit(createPayload)
      } else {
        const updatePayload: UpdateWellDto = { ...payloadBase }
        await onSubmit(updatePayload)
      }
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to save well.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Field */}
      <div className="grid gap-2">
        <Label>Field</Label>
        <Select value={fieldId} onValueChange={setFieldId} disabled={fieldLocked}>
          <SelectTrigger><SelectValue placeholder="Select a field" /></SelectTrigger>
          <SelectContent>
            {fields.map(f => <SelectItem key={f.field_id} value={f.field_id}>{f.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Name */}
      <div className="grid gap-2">
        <Label htmlFor="name">Well name</Label>
        <Input id="name"  value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. CH-01" />
      </div>

      {/* Coordinates */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="grid gap-2">
          <Label htmlFor="lng">Longitude</Label>
          <Input id="lng"  type="number" step="0.000001" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="lat">Latitude</Label>
          <Input id="lat"  type="number" step="0.000001" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
        </div>
      </div>

      {/* Status / Drilled date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="grid gap-2">
          <Label>Status</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as WellStatus)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
               
          <Calendar28
            label="Drilled at"
            value={drilledAt ? new Date(drilledAt) : undefined}
            onChange={(date) => setDrilledAt(date)}
          />
        </div>
      </div>

      {/* Reservoir */}
      <div className="grid gap-2">
        <Label htmlFor="res">Reservoir (optional)</Label>
        <Input id="res"  value={reservoir ?? ''} onChange={(e) => setReservoir(e.target.value)} placeholder="e.g. Triassic" />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button type="submit" disabled={!canSubmit || busy}>{mode === 'create' ? 'Create well' : 'Save changes'}</Button>
      </div>
    </form>
  )

}