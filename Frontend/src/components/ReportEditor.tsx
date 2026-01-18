
import React from 'react'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import type { Intervention } from '@/services/intervention'
import type { InterventionReport } from '@/services/interventionReport'
import { createReport, updateReport, exportReportPdf } from '@/services/interventionReport'
import { presignInterventionPhoto, directUpload, updateReportPhoto,uploadReportPhotoDirect } from '@/services/photo'

export default function ReportEditor({ intervention,report,onCancel, onSaved,}: {
  intervention: Intervention
  report?: InterventionReport
  onCancel: () => void
  onSaved: (r: InterventionReport) => void
}) {

const [values, setValues] = React.useState({
  summary: report?.summary || '',
  actualStart: (report?.actual_start?.slice(0,16)) || (intervention.scheduled_start?.slice(0,16) || ''),
  actualEnd:   (report?.actual_end?.slice(0,16))   || (intervention.scheduled_end?.slice(0,16)   || ''),
  actualCost: (report?.actual_cost as any) ?? '',
})

  const [saving, setSaving] = React.useState(false)
  const [photoBeforeKey, setPhotoBeforeKey] = React.useState<string | null>(report?.photo_before ?? null)
  const [photoAfterKey, setPhotoAfterKey] = React.useState<string | null>(report?.photo_after ?? null)
  
  const [pendingBeforeFile, setPendingBeforeFile] = React.useState<File | null>(null)
  const [pendingAfterFile,  setPendingAfterFile]  = React.useState<File | null>(null)
  const status = intervention.status
  const hidden = status === 'CANCELLED' || status === 'REJECTED'

  async function handleSave() {
    try {
      setSaving(true)
      const base = {
        summary: values.summary,
        photoBefore: photoBeforeKey || undefined,
        photoAfter:  photoAfterKey  || undefined,
      }
      const actuals = hidden ? {} : {
        actualStart: values.actualStart || undefined,
        actualEnd:   values.actualEnd   || undefined,
        actualCost:  values.actualCost ? Number(values.actualCost) : undefined,
      }

      if (!report) {

        const created = await createReport({ interventionId: intervention.intervention_id,...base,...actuals})
        //toast.success('Report created')
        //onSaved(created)
        try {
          if (pendingBeforeFile) {
            const d1 = await uploadReportPhotoDirect(created.report_id, 'before', pendingBeforeFile)
            setPhotoBeforeKey(d1.photo_before ?? d1.key)
            setPendingBeforeFile(null)
          }
          if (pendingAfterFile) {
            const d2 = await uploadReportPhotoDirect(created.report_id, 'after', pendingAfterFile)
            setPhotoAfterKey(d2.photo_after ?? d2.key)
            setPendingAfterFile(null)
          }
        } catch (e) {
          // Even if photo upload fails, the report was created; surface a toast and continue
          toast.error('Report saved, but photo upload failed')
        }
        toast.success('Report created')
        onSaved(created)


      } else {
        const updated = await updateReport(report.report_id, {...base,...actuals })
        toast.success('Report updated')
        onSaved(updated)
      }
    } catch (error:any) {
      console.error(error?.response?.data?.error || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function uploadAndAttach(phase: 'before'|'after', file: File) {
    /*
    try {
      const presign = await presignInterventionPhoto(intervention.intervention_id, {
        phase,
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
      })
      await directUpload(presign.url, file, file.type || 'application/octet-stream')
      
      if (!report) {
        if (phase==='before') setPhotoBeforeKey(presign.key)
        else setPhotoAfterKey(presign.key)
        toast.success('Photo prepared; save the report to persist the key')
        return
      }
      
      const r = await updateReportPhoto(report.report_id, { phase, newKey: presign.key, deleteOld: true })
      if (phase==='before') setPhotoBeforeKey(r.photo_before ?? presign.key)
      else setPhotoAfterKey(r.photo_after ?? presign.key)
      toast.success('Photo updated')
    } catch (e:any) {
      toast.error(e?.message || e?.response?.data?.error || 'Photo upload failed')
    }*/
      try {
        // If report already exists → upload immediately via backend
        if (report?.report_id) {
          const data = await uploadReportPhotoDirect(report.report_id, phase, file)
          if (phase === 'before') setPhotoBeforeKey(data.photo_before ?? data.key)
          else setPhotoAfterKey(data.photo_after ?? data.key)
          toast.success('Photo uploaded')
          return
        }
        // Otherwise stage it; we’ll upload right after the report is created
        if (phase === 'before') setPendingBeforeFile(file)
        else setPendingAfterFile(file)
        toast.success('Photo staged; it will upload when you save the report')
      } catch (e:any) {
        toast.error(e?.message || e?.response?.data?.error || 'Photo upload failed')
      }
  }

  React.useEffect(() => {
    setValues(v => ({
      ...v,
      summary: report?.summary || '',
      actualStart: hidden ? '' : (report?.actual_start?.slice(0,16)) || (intervention.scheduled_start?.slice(0,16) || ''),
      actualEnd: hidden ? '' :  (report?.actual_end?.slice(0,16))   || (intervention.scheduled_end?.slice(0,16)   || ''),
      actualCost: hidden ? '' :(report?.actual_cost as any) ?? '',
    }))
  }, [report?.report_id, intervention.intervention_id,hidden])

  return (
    <div className="space-y-12">
      <div className="grid gap-3 space-y-3">
        <div className='space-y-3'>
          <Label>Summary</Label>
          <Input value={values.summary} onChange={e=>setValues(s=>({...s, summary: e.target.value}))} required />
        </div>
        {!hidden ? (
          <>
        <div className="grid grid-cols-2 gap-3">
          <div className='space-y-3'>
            <Label>Actual start</Label>
            <Input type="datetime-local" value={values.actualStart} onChange={e=>setValues(s=>({...s, actualStart: e.target.value}))} />
          </div>
          <div className='space-y-3'>
            <Label>Actual end</Label>
            <Input type="datetime-local" value={values.actualEnd} onChange={e=>setValues(s=>({...s, actualEnd: e.target.value}))} />
          </div>
        </div>
        <div className='space-y-3'>
          <Label className='space-y-3'>Actual cost</Label>
          <Input type="number" step="0.01" value={values.actualCost} onChange={e=>setValues(s=>({...s, actualCost: e.target.value}))} />
        </div>
         </>
         ) : (
         <div className="text-xs text-muted-foreground">This intervention is <span className="font-medium">{status}</span>; actual start/end/cost don’t apply.
         </div>
        )} 
      </div>
      


      <div className="rounded-md border p-3">
        <div className="font-medium mb-2">Photos</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <PhotoSlot label="Before" currentKey={photoBeforeKey} onFile={(f)=>uploadAndAttach('before', f)} />
          <PhotoSlot label="After"  currentKey={photoAfterKey}  onFile={(f)=>uploadAndAttach('after',  f)} />
        </div>
      </div>

      <div className="flex justify-between">
        {report?.report_id && (
          <Button variant="outline" type="button" onClick={()=>exportReportPdf(report.report_id!)}>
            Export PDF
          </Button>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" type="button" onClick={onCancel}>Close</Button>
          <Button disabled={saving} onClick={handleSave}>{saving ? 'Saving…' : 'Save'}</Button>
        </div>
      </div>
    </div>
  )
}

function PhotoSlot({ label, currentKey, onFile }:{ label: string; currentKey: string | null; onFile:(f:File)=>void }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-sm mb-2">{label}</div>
      <div className="text-xs text-muted-foreground break-all mb-2">{currentKey || 'No file'}</div>
      <Input type="file" accept="image/*" onChange={e=>{ const f = e.target.files?.[0]; if (f) onFile(f) }} />
    </div>
  )
}
