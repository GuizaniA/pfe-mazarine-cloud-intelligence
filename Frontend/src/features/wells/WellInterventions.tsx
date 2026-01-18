
import React from 'react'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { listInterventions, type Intervention, type InterventionStatus, createIntervention, updateIntervention } from '@/services/intervention'
import InterventionForm from '@/components/InterventionForm'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { exportReportPdf } from '@/services/interventionReport'

const ALL = '__ALL__'
const STATUS_OPTIONS: InterventionStatus[] = ['PENDING','APPROVED','REJECTED','CANCELLED','COMPLETED']


function InterventionStatusBadge({ status }: { status: InterventionStatus }) {
  const COLORS: Record<InterventionStatus, string> = {
    PENDING:   '#f59e0b',
    APPROVED:  '#22c55e',
    REJECTED:  '#ef4444',
    CANCELLED: '#94a3b8',
    COMPLETED: '#0ea5e9',
  }
  const c = COLORS[status]
  return (
    <span className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ background: `${c}20`, color: c }}>
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: c }} />
      {status}
    </span>
  )
}

export default function WellInterventions({ wellId, wellName }:{ wellId: string; wellName: string }) {
  const [items, setItems] = React.useState<Intervention[]>([])
  const [loading, setLoading] = React.useState(true)
  const [status, setStatus] = React.useState<InterventionStatus | ''>('')

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Intervention | null>(null)

  const refresh = React.useCallback(async () => {
    try {
      setLoading(true)
      const res = await listInterventions({ wellId, status })
      const rows = Array.isArray(res)? res :Array.isArray((res as any)?.items) ? (res as any).items :Array.isArray((res as any)?.data)  ? (res as any).data  :[]
      setItems(rows)
    } catch (e:any) {
      toast.error(e?.response?.data?.error || 'Failed to load interventions')
    } finally {
      setLoading(false)
    }
  }, [wellId, status])

  React.useEffect(()=>{ refresh() }, [refresh])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label>Interventions for {wellName}</Label>
        {/* always visible; BE will 403 if not allowed */}
        <Button size="sm" onClick={()=>{ setEditing(null); setFormOpen(true) }}>
          New intervention
        </Button>
      </div>

      <div className="flex gap-3">
        <div className='space-y-2'>
          <Label>Status</Label>
          <Select value={status || ALL} onValueChange={(v)=>setStatus(v === ALL ? '' as any : v as any)}>
            <SelectTrigger className="w-[200px]"><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All</SelectItem>
              {STATUS_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-md border overflow-x-auto overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="text-sidebar-foreground">Time Window</TableHead>
              <TableHead className="text-sidebar-foreground">Type</TableHead>
              <TableHead className="text-sidebar-foreground">Intervention Status</TableHead>
              <TableHead className="text-sidebar-foreground">Report</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={4} className="text-center py-10 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : items.length===0 ? (
              <TableRow><TableCell colSpan={4} className="text-center py-10 text-muted-foreground">No interventions yet.</TableCell></TableRow>
            ) : items.map(it => (
              <TableRow key={it.intervention_id}>
                <TableCell className="whitespace-nowrap">{fmt(it.scheduled_start)} → {fmt(it.scheduled_end)}</TableCell>
                <TableCell>{it.type || '—'}</TableCell>
                <TableCell><InterventionStatusBadge status={it.status} /></TableCell>
                <TableCell>
                  {it.interventionReport?.report_id
                    ? <Button size="sm" variant="outline" onClick={()=>exportReportPdf(it.interventionReport!.report_id!)}>Export PDF</Button>
                    : <span className="text-muted-foreground text-sm">No report</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg" onOpenAutoFocus={(e)=>e.preventDefault()} onCloseAutoFocus={(e)=>e.preventDefault()}>
          <DialogHeader><DialogTitle>{editing? 'Edit' : 'New'} intervention</DialogTitle></DialogHeader>
          <InterventionForm
            wells={[{ well_id: wellId, name: wellName, field_id: '', longitude: 0, latitude: 0, status: 'PRODUCING' } as any]}
            defaultValues={editing ? {
              wellId,
              scheduledStart: safeDate(editing.scheduled_start),
              scheduledEnd:   safeDate(editing.scheduled_end),
              description: editing.description,
              type: editing.type || '',
              costEstimate: editing.cost_estimate ?? undefined,
              affectsProduction: !!editing.affects_production,
              plannedWellStatus: editing.planned_well_status || '',
            } : { wellId }}
            disableWell
            onCancel={()=>setFormOpen(false)}
            onSubmit={async (dto)=>{
              try {
                if (editing) {
                  await updateIntervention(editing.intervention_id, dto)
                  toast.success('Intervention updated')
                } else {
                  await createIntervention(dto)
                  toast.success('Intervention created')
                }
                setFormOpen(false)
                requestAnimationFrame(()=>requestAnimationFrame(()=>{ void refresh() }))
              } catch (e:any) {
                toast.error(e?.response?.data?.error || 'Save failed')
              }
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

function fmt(iso?: string) {
  if (!iso) return '—'
  try { return new Date(iso).toISOString().replace('T',' ').slice(0,16) } catch { return iso }
}
function safeDate(v?: string | null) {
  if (!v) return ''
  try { return new Date(v).toISOString().slice(0,16) } catch { return '' }
}
