
import React from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import type { Well, WellStatus } from '@/services/well'
import Calendar16 from "@/components/calendar-16"


const PLANNED_STATUS_SUBSET: WellStatus[] = ['PRODUCING','SHUT_IN','ABANDONED','MAINTENANCE']

export type InterventionFormValues = {
  wellId: string
  scheduledStart: string
  scheduledEnd: string
  description: string
  type?: string
  costEstimate?: number
  affectsProduction: boolean
  plannedWellStatus: WellStatus 
}

export default function InterventionForm({
  wells,
  defaultValues,
  disableWell,
  onCancel,
  onSubmit,
}: {
  wells: Well[]
  defaultValues?: Partial<InterventionFormValues>
  disableWell?: boolean
  onCancel: () => void
  onSubmit: (dto: InterventionFormValues) => void
}) {
  const [values, setValues] = React.useState<InterventionFormValues>({
    wellId: defaultValues?.wellId || '',
    scheduledStart: defaultValues?.scheduledStart || '',
    scheduledEnd:   defaultValues?.scheduledEnd   || '',
    description:    defaultValues?.description    || '',
    type:           defaultValues?.type || '',
    costEstimate:   defaultValues?.costEstimate as any,
    affectsProduction: !!defaultValues?.affectsProduction,
    plannedWellStatus: (defaultValues?.plannedWellStatus as any) || '',
  })

  return (
    <form className="grid gap-6" onSubmit={(e)=>{ e.preventDefault(); onSubmit({
      wellId: values.wellId,
      scheduledStart: values.scheduledStart,
      scheduledEnd: values.scheduledEnd,
      description: values.description,
      type: values.type || undefined,
      costEstimate: values.costEstimate ? Number(values.costEstimate) : undefined,
      affectsProduction: !!values.affectsProduction,
      plannedWellStatus: values.plannedWellStatus || undefined,
    })}}>
      <div className='space-y-3'>
        <Label>Well</Label>
        <Select value={values.wellId} onValueChange={(v)=>setValues(s=>({...s, wellId: v}))} disabled={disableWell}>
          <SelectTrigger><SelectValue placeholder="Select well" /></SelectTrigger>
          <SelectContent>
            {wells.map(w => <SelectItem key={w.well_id} value={w.well_id}>{w.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
  <Calendar16
    id="scheduledStart"
    label="Start"
    value={values.scheduledStart}
    onChange={(v)=> setValues(s => ({ ...s, scheduledStart: v }))}
  />
  <Calendar16
    id="scheduledEnd"
    label="End"
    value={values.scheduledEnd}
    onChange={(v)=> setValues(s => ({ ...s, scheduledEnd: v }))}
  />
</div>

      <div className='space-y-3'>
        <Label>Description</Label>
        <Input  value={values.description} onChange={e=>setValues(s=>({...s, description: e.target.value}))} required />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className='space-y-3'>
          <Label>Type</Label>
          <Input maxLength={50} placeholder="Intervention Type" value={values.type || ''} onChange={e=>setValues(s=>({...s, type: e.target.value}))} />
        </div>
        <div className='space-y-3'>
          <Label>Cost estimate</Label>
          <Input type="number" step="0.01" value={values.costEstimate ?? ''} onChange={e=>setValues(s=>({...s, costEstimate: e.target.value as any}))} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className='space-y-3'>
          <Label>Affects production</Label>
          <Select value={values.affectsProduction ? 'true' : 'false'} onValueChange={(v)=>setValues(s=>({...s, affectsProduction: v==='true'}))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="true">Yes</SelectItem>
              <SelectItem value="false">No</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className='space-y-3'>
          <Label>Planned well status</Label>
          <Select
            value={values.plannedWellStatus }
            onValueChange={(v)=>setValues(s=>({...s, plannedWellStatus: v as WellStatus}))}
          >
            <SelectTrigger><SelectValue placeholder="(Choose)" /></SelectTrigger>
            <SelectContent>
              
              {PLANNED_STATUS_SUBSET.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit">Save</Button>
      </div>
    </form>
  )
}
