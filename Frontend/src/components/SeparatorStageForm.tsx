
import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  type CreateStageDTO,
  type UpdateStageDTO,
  createStage,
  updateStage,
} from '@/services/separatorStage'

type Mode = 'create' | 'edit'

type WellCtx = { kind: 'well'; wellId: string; wellName: string }
type FacilityCtx = { kind: 'facility' }

interface Props {
  mode: Mode
  context: WellCtx | FacilityCtx
  defaultValues: Partial<CreateStageDTO & { stage_id?: string }>
  onCancel: () => void
  onSaved: () => void
}

export default function SeparatorStageForm({
  mode,
  context,
  defaultValues,
  onCancel,
  onSaved,
}: Props) {
  const isWell = context.kind === 'well'

  const [name, setName] = React.useState<string>((defaultValues as any).name ?? '')
  const [sequence, setSequence] = React.useState<number>(
    (defaultValues as any).sequence ?? (isWell ? 1 : 2)
  )
  const [description, setDescription] = React.useState<string>(
    (defaultValues as any).description ?? ''
  )
  const stageId = (defaultValues as any).stage_id as string | undefined

  const [saving, setSaving] = React.useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    try {
      setSaving(true)

      if (mode === 'create') {
        const dto: CreateStageDTO = isWell
          ? { name: name.trim(), sequence: 1, well_id: (context as WellCtx).wellId, description: description || undefined }
          // NOTE: if your DTO currently types facility sequence as 2|3, loosen it to `number` in the service to remove this cast.
          : ({ name: name.trim(), sequence, description: description || undefined } as any)

        await createStage(dto)
        toast.success('Stage created')
      } else {
        if (!stageId) throw new Error('Missing stage id')
        const dto: UpdateStageDTO = isWell
          ? { name: name.trim(), sequence: 1, well_id: (context as WellCtx).wellId, description: description || null }
          : ({ name: name.trim(), sequence, description: description || null } as any)

        await updateStage(stageId, dto)
        toast.success('Stage saved')
      }

      onSaved()
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || 'Save failed'
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-3">
        {/* Name */}
        <div className="grid gap-1.5">
          <Label htmlFor="name">Name</Label>
          <Input
            id="name"
            placeholder={isWell ? 'HP1' : '2ND'}
            value={name}
            onChange={(e)=>setName(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">
            Free text is allowed. For CSV uploads, use names that match your file headers (e.g., <code>HP1</code>, <code>2ND</code>, <code>3RD</code>).
          </p>
        </div>

        {/* Sequence */}
        <div className="grid gap-1.5">
          <Label>Sequence</Label>
          {isWell ? (
            <Input value="1" disabled />
          ) : (
            <Input
              type="number"
              value={Number.isFinite(sequence) ? sequence : 2}
              onChange={(e)=>setSequence(Number(e.target.value || 2))}
              min={2}
              step={1}
              className="w-[160px]"
            />
          )}
          <p className="text-xs text-muted-foreground">
            1 = well stage (linked to a well). ≥2 = facility stages (no well).
          </p>
        </div>

        {/* Well (read-only label when seq=1) */}
        {isWell && (
          <div className="grid gap-1.5">
            <Label>Well</Label>
            <Input value={(context as WellCtx).wellName} disabled />
          </div>
        )}

        {/* Description */}
        <div className="grid gap-1.5">
          <Label htmlFor="desc">Description</Label>
          <Textarea id="desc" value={description} onChange={(e)=>setDescription(e.target.value)} placeholder="Optional" />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </form>
  )
}
