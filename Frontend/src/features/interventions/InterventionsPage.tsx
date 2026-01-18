
import React from 'react'
import { toast } from 'sonner'
import { listWells, type Well } from '@/services/well'
import {listInterventions,getStats,type Intervention,type InterventionStatus,type InterventionsStats, createIntervention,updateIntervention,approveIntervention,rejectIntervention,cancelIntervention, completeIntervention} from '@/services/intervention'
import { getReportByIntervention,type InterventionReport,exportReportPdf,} from '@/services/interventionReport'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { MoreHorizontal } from 'lucide-react'
import { Link } from 'react-router-dom'

import InterventionForm, { type InterventionFormValues } from '@/components/InterventionForm'
import ReportEditor from '@/components/ReportEditor'

// helpers

const STATUS_OPTIONS: InterventionStatus[] = ['PENDING','APPROVED','REJECTED','CANCELLED','COMPLETED']
const ALL = '__ALL__' 

function fmt(iso?: string) {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    const pad = (n:number)=>String(n).padStart(2,'0')
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return iso }
}

//  input default for datetime
function toLocalInputValue(v?: string | null) {
  if (!v) return ''
  try {
    const d = new Date(v)
    const pad = (n:number)=>String(n).padStart(2,'0')
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return '' }
}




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

function InterventionFilters({
  wells, status, wellId, typeFilter, onChange, onClear,
}: {
  wells: Well[]; status: InterventionStatus | ''; wellId: string; typeFilter: string
  onChange: (p: { status?: InterventionStatus|''; wellId?: string; typeFilter?: string }) => void
  onClear: () => void
}) {
  return (
    <div className="rounded-md border p-3 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
      <div className='space-y-2'>
        <Label>Status</Label>
        <Select
          value={status || ALL}
          onValueChange={(v) => onChange({ status: v === ALL ? '' : (v as InterventionStatus) })}
        >
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="All" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All</SelectItem>
            {STATUS_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className='space-y-2'>
        <Label>Well</Label>
        <Select
          value={wellId || ALL}
          onValueChange={(v) => onChange({ wellId: v === ALL ? '' : v })}
        >
          <SelectTrigger className="w-[220px]"><SelectValue placeholder="All wells" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All</SelectItem>
            {wells.map(w => <SelectItem key={w.well_id} value={w.well_id}>{w.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className='space-y-2'>
        <Label>Type</Label>
        <Input placeholder="contains…" value={typeFilter} onChange={e => onChange({ typeFilter: e.target.value })} />
      </div>

      <div className="flex gap-2">
        <Button variant="outline" onClick={onClear}>Clear</Button>
      </div>
    </div>
  )
}

function InterventionRowActions({
  item, onEdit, onReport, onExportPdf, onAction, onRefresh,
}: {
  item: Intervention
  onEdit: () => void
  onReport: () => void
  onExportPdf: () => void
  onAction: (a: 'approve'|'reject'|'cancel'|'complete') => void
  onRefresh: () => void
}) {
  // Business rules 
  const canEdit     = item.status === 'PENDING'
  const canApprove  = item.status === 'PENDING'
  const canReject   = item.status === 'PENDING'
  const canCancel   = item.status === 'PENDING'
  const canComplete = item.status === 'APPROVED' && !!item.interventionReport?.report_id
  const hasReport = !!item.interventionReport?.report_id
  const canCreateReportByStatus =!hasReport && (item.status === 'APPROVED' || item.status === 'CANCELLED' || item.status === 'REJECTED')
 const showReportItem = hasReport || canCreateReportByStatus
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild><Link to={`/wells/${item.well_id}`}>Open well</Link></DropdownMenuItem>
        {canEdit && <DropdownMenuItem onClick={()=>setTimeout(onEdit, 0)}>Edit</DropdownMenuItem>}
        {canApprove && <DropdownMenuItem onClick={()=>onAction('approve')}>Approve</DropdownMenuItem>}
        {canReject && <DropdownMenuItem onClick={()=>onAction('reject')}>Reject</DropdownMenuItem>}
        {canCancel && <DropdownMenuItem onClick={()=>onAction('cancel')}>Cancel</DropdownMenuItem>}
        {showReportItem && (
          <DropdownMenuItem onClick={()=>setTimeout(onReport, 0)}>
            {hasReport ? 'Open report' : 'Create report'}
          </DropdownMenuItem>
        )}
        {hasReport && <DropdownMenuItem onClick={onExportPdf}>Export PDF</DropdownMenuItem>}
        {canComplete && <DropdownMenuItem onClick={()=>onAction('complete')}>Mark completed</DropdownMenuItem>}
        <DropdownMenuItem onClick={onRefresh}>Refresh row</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function InterventionsTable({
  items, loading, wellNameById, onEdit, onReport, onExportPdf, onAction, onRefreshRow,
}: {
  items: Intervention[]
  loading: boolean
  wellNameById: (id: string) => string | undefined
  onEdit: (it: Intervention) => void
  onReport: (it: Intervention) => void
  onExportPdf: (it: Intervention) => void
  onAction: (it: Intervention, a: 'approve'|'reject'|'cancel'|'complete') => void
  onRefreshRow: (it: Intervention) => void
}) {
  return (
    <div className="rounded-md border overflow-x-auto">
      <Table >
        <TableHeader  className="sticky top-0">
          <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
            <TableHead className="text-sidebar-foreground">Well</TableHead>
            <TableHead className="text-sidebar-foreground">Time Window</TableHead>
            <TableHead className="text-sidebar-foreground">Type</TableHead>
            <TableHead className="text-sidebar-foreground">Affects Production</TableHead>
            <TableHead className="text-sidebar-foreground">Planned Status</TableHead>
            <TableHead className="text-sidebar-foreground">Intervention Status</TableHead>
            <TableHead className="text-sidebar-foreground">Requester</TableHead>
            <TableHead className="text-sidebar-foreground">Approver</TableHead>
            <TableHead className="text-right text-sidebar-foreground">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading ? (
            <TableRow><TableCell colSpan={9} className="text-center py-10 text-muted-foreground">Loading…</TableCell></TableRow>
          ) : items.length === 0 ? (
            <TableRow><TableCell colSpan={9} className="text-center py-10 text-muted-foreground">No interventions found.</TableCell></TableRow>
          ) : items.map(it => (
            <TableRow key={it.intervention_id}>
              <TableCell>{it.well?.name || wellNameById(it.well_id) || '—'}</TableCell>
              <TableCell className="whitespace-nowrap">{fmt(it.scheduled_start)} → {fmt(it.scheduled_end)}</TableCell>
              <TableCell>{it.type || '—'}</TableCell>
              <TableCell>{it.affects_production ? 'Yes' : 'No'}</TableCell>
              <TableCell>{it.planned_well_status || '—'}</TableCell>
              <TableCell><InterventionStatusBadge status={it.status as InterventionStatus} /></TableCell>
              <TableCell className="max-w-[200px] truncate">{it.requester?.email || '—'}</TableCell>
              <TableCell className="max-w-[200px] truncate">{it.processor?.email || '—'}</TableCell>
              <TableCell className="text-right">
                <InterventionRowActions
                  item={it}
                  onEdit={() => onEdit(it)}
                  onReport={() => onReport(it)}
                  onExportPdf={() => onExportPdf(it)}
                  onAction={(a)=> onAction(it, a)}
                  onRefresh={()=> onRefreshRow(it)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

//Main page


type FormMode =| { mode:'closed' }| { mode:'create' }| { mode:'edit'; item: Intervention }

type ReportMode =| { mode:'closed' }| { mode:'create'; intervention: Intervention } | { mode:'edit'; intervention: Intervention; report: InterventionReport }

export default function InterventionsPage() {
  const [wells, setWells]   = React.useState<Well[]>([])
  const [items, setItems]   = React.useState<Intervention[]>([])
  const [loading, setLoading] = React.useState(true)
  const [stats, setStats]   = React.useState({ PENDING:0, APPROVED:0, COMPLETED:0, CANCELLED:0, REJECTED:0,overdueApproved: 0,pendingPastStart: 0 })
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(50)
  const [total, setTotal] = React.useState(0)

  // filters
  const [status, setStatus]       = React.useState<InterventionStatus | ''>('')
  const [wellId, setWellId]       = React.useState<string>('')
  const [typeFilter, setTypeFilter] = React.useState<string>('')

  // dialogs
  const [form, setForm] = React.useState<FormMode>({ mode:'closed' })
  const [report, setReport] = React.useState<ReportMode>({ mode:'closed' })
  

  // load wells once
  React.useEffect(() => {
    (async () => {
      try {
        const ws = await listWells()
        setWells(ws)
      } catch (e:any) {
        toast.error(e?.response?.data?.error || 'Failed to load wells')
      }
    })()
  }, [])

  // central refresh (list + stats)

  const refresh = React.useCallback(async () => {
    try {
      setLoading(true)
      const [{ data, total }, s] = await Promise.all([listInterventions({ status, wellId, type: typeFilter, page, pageSize }),getStats(),
      ])
      setItems(data)
      setTotal(total)
      setStats(s)
    } catch (e:any) {
      toast.error(e?.response?.data?.error || 'Failed to load interventions')
    } finally {
      setLoading(false)
    }
  }, [status, wellId, typeFilter, page, pageSize])

  React.useEffect(() => { refresh() }, [refresh])

  // compute  defaults for the form 
  const formDefaultValues = React.useMemo<InterventionFormValues | undefined>(() => {
    if (form.mode === 'edit' && form.item) {
      return {
        wellId: form.item.well_id,
        scheduledStart: toLocalInputValue(form.item.scheduled_start),
        scheduledEnd:   toLocalInputValue(form.item.scheduled_end),
        description: form.item.description,
        type: form.item.type || '',
        costEstimate: form.item.cost_estimate ?? undefined,
        affectsProduction: !!form.item.affects_production,
        plannedWellStatus: form.item.planned_well_status || '',
      }
    }
    return undefined
  }, [form])

  const formDialogKey = form.mode === 'edit' && form.item
    ? `edit-${form.item.intervention_id}`
    : form.mode === 'create'
      ? 'create'
      : 'closed'

  const wellNameById = React.useCallback((id: string) => wells.find(w => w.well_id === id)?.name, [wells])

  return (
    <div className="space-y-4">
      {/* Header + New */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Interventions</h1>
          <p className="text-sm text-muted-foreground">Create, approve/reject/cancel, report, complete.</p>
        </div>

        <Button size="sm" onClick={() => setForm({ mode: 'create' })}>
          New intervention
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {(['PENDING','APPROVED','COMPLETED','CANCELLED','REJECTED'] as const).map(k => (
          <div key={k} className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">{k}</div>
            <div className="text-2xl font-semibold">{stats[k]}</div>
          </div>
        ))}
      </div>
      
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">

        <div className="rounded-md border p-3 bg-amber-50 dark:bg-amber-950/20">
          <div className="text-xs text-muted-foreground">Pending past start</div>
          <div className="text-2xl font-semibold">{stats.pendingPastStart}</div>
       </div>

        <div className="rounded-md border p-3 bg-rose-50 dark:bg-rose-950/20">
          <div className="text-xs text-muted-foreground">Overdue approved (no report)</div>
          <div className="text-2xl font-semibold">{stats.overdueApproved}</div>
        </div>
     </div>

      {/* Filters */}
      <InterventionFilters
        wells={wells}
        status={status}
        wellId={wellId}
        typeFilter={typeFilter}
        onChange={(p)=>{ if (p.status!==undefined) setStatus(p.status); if (p.wellId!==undefined) setWellId(p.wellId); if (p.typeFilter!==undefined) setTypeFilter(p.typeFilter) }}
        onClear={()=>{ setStatus(''); setWellId(''); setTypeFilter('') }}
      />
      

      {/* Table */}
      <InterventionsTable
        items={items}
        loading={loading}
        wellNameById={wellNameById}
        onEdit={(it)=> setForm({ mode:'edit', item: it })}
        onReport={async (it)=>{
            try {
                const r = await getReportByIntervention(it.intervention_id)
                if (r) {
                  setReport({ mode:'edit', intervention: it, report: r })
                  return
                }
                
              } catch (e:any) {
                if (e?.response?.status !== 404) {
                  toast.error(e?.response?.data?.error || 'Failed to open report')
                  return
                }
                
              }
              const allowed = (it.status === 'APPROVED' || it.status === 'CANCELLED' || it.status === 'REJECTED')
              if (!allowed) {
                toast.info('Reports can be created only for APPROVED, CANCELLED or REJECTED interventions')
                return
              }
              setReport({ mode:'create', intervention: it })
        }}
        onExportPdf={(it)=> {
          if (!it.interventionReport?.report_id) return toast.info('No report to export')
          exportReportPdf(it.interventionReport.report_id)
        }}
        onAction={async (it, action)=>{
          try {
            const id = it.intervention_id
            if (action==='approve')  await approveIntervention(id)
            if (action==='reject')   await rejectIntervention(id)
            if (action==='cancel')   await cancelIntervention(id)
            if (action==='complete') await completeIntervention(id)
            toast.success(`Intervention ${action}d`)
            // allow overlays to close / scroll lock to release
            requestAnimationFrame(() => requestAnimationFrame(() => { void refresh() }))
          } catch (e:any) { toast.error(e?.response?.data?.error || 'Action failed') }
        }}
        onRefreshRow={async ()=>{ await refresh() }}
      />
      
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm text-muted-foreground px-1">
          {total > 0 ? `Showing ${(page-1)*pageSize+1}–${Math.min(page*pageSize,total)} of ${total}` : '—'}
          </div>
          <div className="flex items-center gap-2">
            <Select value={String(pageSize)} onValueChange={(v)=>{ setPageSize(parseInt(v,10)); setPage(1) }}>
              <SelectTrigger className="w-[120px]"><SelectValue placeholder="Page size" /></SelectTrigger>
              <SelectContent>
                {[25,50,100].map(n => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}
                </SelectContent>
                </Select>
                <Button variant="outline" disabled={page<=1} onClick={()=>setPage(p=>Math.max(1,p-1))}>Prev</Button>
                <div className="w-16 text-center text-sm">{page}</div>
                <Button variant="outline" disabled={page>=Math.max(1, Math.ceil(total / pageSize))} onClick={()=>setPage(p=>p+1)}>Next</Button>
                <Button onClick={refresh}>Refresh</Button>
            </div>
       </div>

      {/* Edit/Create dialog */}
      {form.mode !== 'closed' && (
        <Dialog open onOpenChange={(o)=>!o && setForm({mode:'closed'})}>
          <DialogContent
            key={formDialogKey}
            className="sm:max-w-lg"
            onOpenAutoFocus={(e)=>e.preventDefault()}
            onCloseAutoFocus={(e)=>e.preventDefault()}
          >
            <DialogHeader>
              <DialogTitle>
                {form.mode==='create' ? 'New' : 'Edit'} intervention
              </DialogTitle>
            </DialogHeader>

            <InterventionForm
              wells={wells}
              defaultValues={formDefaultValues}
              disableWell={form.mode==='edit'}
              onCancel={()=>setForm({mode:'closed'})}
              onSubmit={async (dto: InterventionFormValues)=>{
                try {
                  if (form.mode==='create') {
                    await createIntervention(dto)
                    toast.success('Intervention created')
                  } else if (form.mode==='edit' && form.item) {
                    await updateIntervention(form.item.intervention_id, dto)
                    toast.success('Intervention updated')
                  } else {
                    toast.error('Intervention not found for editing')
                    return
                  }
                  setForm({mode:'closed'})
                  requestAnimationFrame(() => requestAnimationFrame(() => { void refresh() }))
                } catch (e:any) {
                  toast.error(e?.response?.data?.error || 'Save failed')
                }
              }}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Report create/edit */}
      {report.mode!=='closed' && (
        <Dialog open onOpenChange={(o)=>!o && setReport({mode:'closed'})}>
          <DialogContent
            key={report.mode==='edit' ? report.report.report_id : `create-${report.intervention.intervention_id}`}
            className="sm:max-w-2xl"
            onOpenAutoFocus={(e)=>e.preventDefault()}
            onCloseAutoFocus={(e)=>e.preventDefault()}
          >
            <DialogHeader><DialogTitle>{report.mode === 'create' ? 'Create report' : 'Edit report'}</DialogTitle></DialogHeader>
            <ReportEditor
              intervention={report.intervention}
              report={report.mode==='edit' ? report.report : undefined}
              onCancel={()=>setReport({mode:'closed'})}
              onSaved={() => {
                setReport({mode:'closed'})
                requestAnimationFrame(() => requestAnimationFrame(() => { void refresh() }))
              }}
            />
          </DialogContent>
        </Dialog>
      )}


    </div>
  )
}
