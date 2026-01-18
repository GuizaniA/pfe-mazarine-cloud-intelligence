import * as React from 'react'
import { toast } from 'sonner'
import { Upload, Plus, Pencil,Trash} from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import Calendar28 from '@/components/calendar-28'

import { listWells, type Well } from '@/services/well'
import { listFacilityStages, getWellStage, type SeparatorStage } from '@/services/separatorStage'
import {type Measurement, type MeasurementSource, listMeasurements, createMeasurements, updateMeasurements, deleteMeasurement} from '@/services/measurement'
import { uploadSingle, type UploadResult } from '@/services/upload'

//  helpers
function toBackendDateTime(d: Date | undefined, hhmm: string): string | undefined {
  if (!d || !hhmm) return undefined
  const [hh, mm] = hhmm.split(':').map(n => parseInt(n || '0', 10))
  const dt = new Date(d); dt.setHours(hh, mm || 0, 0, 0)
  const M = dt.getMonth() + 1, D = dt.getDate(), Y = dt.getFullYear()
  const h24 = dt.getHours(), am = h24 < 12, h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const mm2 = String(dt.getMinutes()).padStart(2,'0')
  return `${M}/${D}/${Y} ${h12}:${mm2}:00 ${am ? 'AM' : 'PM'}`
}
// Production day helper: if hour < 08 → shift to next day for persistence
function toBackendDateTimeProdDay(d: Date | undefined, hhmm: string): string | undefined {
  if (!d || !hhmm) return undefined
  const [hh] = hhmm.split(':').map(n => parseInt(n || '0', 10))
  const base = new Date(d)
  if (hh < 8) base.setDate(base.getDate() + 1)
  return toBackendDateTime(base, hhmm)
}
//  full production-day window [08:00, next day 07:59]
function prodWindow(d?: Date): { from?: string; to?: string } {
  if (!d) return {}
  const from = toBackendDateTime(d, '08:00')!
  const next = new Date(d); next.setDate(next.getDate() + 1)
  const to   = toBackendDateTime(next, '07:59')!
  return { from, to }
}

function isoToLocal(iso?: string) {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    return `${d.getMonth()+1}/${d.getDate()}/${d.getFullYear()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
  } catch { return iso }
}
const toF = (c:number)=> (c * 9/5) + 32
const toC = (f:number)=> (f - 32) * 5/9
const toPsig = (bar:number)=> bar * 14.5037738

export default function MeasurementsPage() {
  const [tab, setTab] = React.useState<'browse' | 'manual' | 'uploads'>('browse')
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Measurements</h1>
      <Tabs value={tab} onValueChange={(v)=>setTab(v as any)}>
        <TabsList className="p-1 rounded-md border bg-transparent w-fit">
          <TabsTrigger  className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="browse">Browse</TabsTrigger>
          <TabsTrigger  className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="manual">Manual</TabsTrigger>
          <TabsTrigger  className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="uploads">Uploads</TabsTrigger>
        </TabsList>
        <TabsContent value="browse" className="mt-4"><BrowseTab /></TabsContent>
        <TabsContent value="manual" className="mt-4"><ManualTab /></TabsContent>
        <TabsContent value="uploads" className="mt-4"><UploadsTab /></TabsContent>
      </Tabs>
    </div>
  )
}

// Browse
function BrowseTab() {
  const [wells, setWells] = React.useState<Well[]>([])
  const [facilityStages, setFacilityStages] = React.useState<SeparatorStage[]>([])
  const [wellId, setWellId] = React.useState('')
  const [wellStage, setWellStage] = React.useState<SeparatorStage | null>(null)
  const [stageId, setStageId] = React.useState('')
  const [src, setSrc] = React.useState<'' | MeasurementSource>('')

  const [fromDate, setFromDate] = React.useState<Date | undefined>()
  const [fromTime, setFromTime] = React.useState('00:00')
  const [toDate, setToDate] = React.useState<Date | undefined>()
  const [toTime, setToTime] = React.useState('23:59')
  const [page, setPage] = React.useState(1)
  const [total, setTotal] = React.useState(0)
  const [pageSize, setPageSize] = React.useState(50)
  const [hasMore, setHasMore] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [items, setItems] = React.useState<Measurement[]>([])

  // Edit dialog state
  const [editOpen, setEditOpen] = React.useState(false)
  const [editRow, setEditRow] = React.useState<Measurement | null>(null)
  const [form, setForm] = React.useState({
    pressure: '', temperature: '', oil_flow: '', water_flow: '',
    gas_rate_Sm3: '', gas_rate_SCF: '', gas_flow_raw: '',
    ambient_c: '',
  })

  React.useEffect(()=>{ (async()=>{
    try { setWells(await listWells()); setFacilityStages(await listFacilityStages()) }
    catch(e:any){ toast.error(e?.response?.data?.error || 'Failed to load filters') }
  })() }, [])

  React.useEffect(()=>{ (async()=>{
    if (!wellId) { setWellStage(null); return }
    try { setWellStage(await getWellStage(wellId)) } catch { setWellStage(null) }
  })() }, [wellId])

  // stage & well name maps
  const wellNameById = React.useMemo(() => {
    const m = new Map<string, string>()
    wells.forEach(w => m.set(w.well_id, w.name))
    return m
  }, [wells])

  const stageNameById = React.useMemo(() => {
    const m = new Map<string, string>()
    facilityStages.forEach(s => m.set(s.stage_id, s.name))
    wells.forEach(w => w.separatorStages?.forEach(s => m.set(s.stage_id, s.name)))
    if (wellStage) m.set(wellStage.stage_id, wellStage.name)
    return m
  }, [facilityStages, wells, wellStage])

  // fetch function
  const fetchData = React.useCallback(async () => {                  
    try {
      setLoading(true)
      const { data, total } = await listMeasurements({
        wellId: wellId || undefined,
        stageId: stageId || undefined,
        source: src || undefined,
        timestampFrom: toBackendDateTime(fromDate, fromTime),
        timestampTo:   toBackendDateTime(toDate,   toTime),
        page, pageSize,
      })
      setItems(data)
      setTotal(total)
      setHasMore(total > 0 ? page < Math.ceil(total / pageSize) : data.length === pageSize)
      console.log(total > 0 ? page < Math.ceil(total / pageSize) : data.length === pageSize)
    } catch(e:any){ toast.error(e?.response?.data?.error || 'Failed to load'); setItems([]) }
    finally{ setLoading(false) }
  }, [wellId, stageId, src, fromDate, fromTime, toDate, toTime, page, pageSize]) 


  React.useEffect(() => {                                           
    if (items.length > 0 || total > 0) fetchData()
   
  }, [page, pageSize])

         

  function openEdit(row: Measurement) {
    setEditRow(row)
    setForm({
      pressure: row.pressure != null ? String(row.pressure) : '',
      temperature: row.temperature != null ? String(row.temperature) : '',
      oil_flow: row.oil_flow != null ? String(row.oil_flow) : '',
      water_flow: row.water_flow != null ? String(row.water_flow) : '',
      gas_rate_Sm3: row.gas_rate_Sm3 != null ? String(row.gas_rate_Sm3) : '',
      gas_rate_SCF: row.gas_rate_SCF != null ? String(row.gas_rate_SCF) : '',
      gas_flow_raw: row.gas_flow_raw != null ? String(row.gas_flow_raw) : '',
      ambient_c: row.ambient_temp_f != null ? toC(Number(row.ambient_temp_f)).toFixed(2) : '',
    })
    setEditOpen(true)
  }

  async function saveEdit() {
    if (!editRow) return
    try {
      const payload = {
        measurement_id: editRow.measurement_id,
        pressure: form.pressure === '' ? null : Number(form.pressure),
        temperature: form.temperature === '' ? null : Number(form.temperature),
        oil_flow: form.oil_flow === '' ? null : Number(form.oil_flow),
        water_flow: form.water_flow === '' ? null : Number(form.water_flow),
        gas_rate_Sm3: form.gas_rate_Sm3 === '' ? null : Number(form.gas_rate_Sm3),
        gas_rate_SCF: form.gas_rate_SCF === '' ? null : Number(form.gas_rate_SCF),
        gas_flow_raw: form.gas_flow_raw === '' ? null : Number(form.gas_flow_raw),
        ambient_temp_f: form.ambient_c === '' ? null : Number(toF(Number(form.ambient_c)).toFixed(2)),
      }
      await updateMeasurements([payload])
      toast.success('Updated')
      setEditOpen(false)
      fetchData()
    } catch (e:any) {
      toast.error(e?.response?.data?.error || 'Update failed')
    }
  }
  async function handleDelete(id: string) {
    try {
      await deleteMeasurement(id)
      toast.success('Deleted')
      // if you want: step back a page when last item is removed
      if (items.length === 1 && page > 1) setPage(p => p - 1)
      await fetchData()
    } catch (e:any) {
      toast.error(e?.response?.data?.error || 'Delete failed')
    }
  }
  return (
    <div className="space-y-4">
      {/* Filters card */}
      <Card>
        <CardHeader><CardTitle>Filters</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <div className="grid gap-1">
            <Label>Well (optional)</Label>
            <Select value={wellId} onValueChange={(v)=>{ setWellId(v==='__NONE'?'':v); setStageId('') }}>
              <SelectTrigger><SelectValue placeholder="All wells" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE">All</SelectItem>
                {wells.map(w => <SelectItem key={w.well_id} value={w.well_id}>{w.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label>Stage (optional)</Label>
            <Select value={stageId} onValueChange={setStageId}>
              <SelectTrigger><SelectValue placeholder="Any stage" /></SelectTrigger>
              <SelectContent>
                {wellId && wellStage && (
                  <>
                    <SelectItem value={wellStage.stage_id}>Well • {wellStage.name}</SelectItem>
                    <div className="px-2 py-1 text-xs text-muted-foreground">Facility stages</div>
                  </>
                )}
                {facilityStages.map(s => <SelectItem key={s.stage_id} value={s.stage_id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label>Source</Label>
            <Select value={src || '__ALL__'} onValueChange={(v)=> setSrc(v === '__ALL__' ? '' as any : (v as MeasurementSource))}>
              <SelectTrigger><SelectValue placeholder="All" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__ALL__">All</SelectItem>
                <SelectItem value="MANUAL">MANUAL</SelectItem>
                <SelectItem value="UPLOAD">UPLOAD</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1">
            <Calendar28 label="From date" value={fromDate} onChange={setFromDate} />
            <div className="flex items-center gap-2">
              <Label className="w-20">Time</Label>
              <Input type="time" value={fromTime} onChange={(e)=>setFromTime(e.target.value)} className="w-[160px]" />
            </div>
          </div>
          <div className="grid gap-1">
            <Calendar28 label="To date" value={toDate} onChange={setToDate} />
            <div className="flex items-center gap-2">
              <Label className="w-20">Time</Label>
              <Input type="time" value={toTime} onChange={(e)=>setToTime(e.target.value)} className="w-[160px]" />
            </div>
          </div>
          <div className="grid gap-2 items-end">
            <div className="flex gap-2">
              <Button onClick={()=>{ setPage(1); fetchData() }}>Search</Button>
              <Button variant="outline" onClick={()=>{
                setWellId(''); setStageId(''); setSrc('');
                setFromDate(undefined); setFromTime('00:00');
                setToDate(undefined);   setToTime('23:59');
                setItems([]); setTotal(0); setHasMore(false); setPage(1)               
              }}>Reset</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead rowSpan={2} className="align-middle text-sidebar-foreground">Timestamp</TableHead>
              <TableHead rowSpan={2} className="align-middle text-sidebar-foreground">Stage</TableHead>
              <TableHead rowSpan={2} className="align-middle text-sidebar-foreground">Well</TableHead>
              <TableHead rowSpan={2} className="align-middle text-sidebar-foreground">Source</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Pressure</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Temp</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Oil (m³/h)</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Water (m³/h)</TableHead>
              <TableHead rowSpan={2} className="align-middle text-sidebar-foreground border-l">Gas rate (Sm³)</TableHead>
              <TableHead rowSpan={2} className="align-middle text-sidebar-foreground">Gas rate (SCF)</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Ambient Temp</TableHead>
              <TableHead rowSpan={2} className="w-16 text-right align-middle text-sidebar-foreground border-l">Actions</TableHead>
            </TableRow>
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="text-center text-sidebar-foreground border-l">Bar</TableHead>
              <TableHead className="text-center text-sidebar-foreground">Psig</TableHead>
              <TableHead className="text-center text-sidebar-foreground border-l">°C</TableHead>
              <TableHead className="text-center text-sidebar-foreground">°F</TableHead>
              <TableHead className="text-center text-sidebar-foreground border-l">Flowmeter</TableHead>
              <TableHead className="text-center text-sidebar-foreground">Rate</TableHead>
              <TableHead className="text-center text-sidebar-foreground border-l">Flowmeter</TableHead>
              <TableHead className="text-center text-sidebar-foreground">Rate</TableHead>
              <TableHead className="text-center text-sidebar-foreground border-l">°C</TableHead>
              <TableHead className="text-center text-sidebar-foreground">°F</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={17} className="text-center py-12 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : items.length === 0 ? (
              <TableRow><TableCell colSpan={17} className="text-center py-12 text-muted-foreground">No measurements.</TableCell></TableRow>
            ) : items.map(m => {
              const wellNm = m.well_id ? (wellNameById.get(m.well_id) || m.well_id) : '—'
              const stageNm = stageNameById.get(m.stage_id) || m.stage_id
              return (
                <TableRow key={m.measurement_id}>
                  <TableCell>{isoToLocal(m.timestamp)}</TableCell>
                  <TableCell>{stageNm}</TableCell>
                  <TableCell>{wellNm}</TableCell>
                  <TableCell>{m.source}</TableCell>
                  <TableCell className="text-center">{m.pressure ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.pressure_psig ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.temperature ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.temp_f ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.oil_flow ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.oil_rate ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.water_flow ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.water_rate ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.gas_rate_Sm3 ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.gas_rate_SCF ?? '—'}</TableCell>
                  <TableCell className="text-center">{m.ambient_temp_f != null ? toC(Number(m.ambient_temp_f)).toFixed(2) : '—'}</TableCell>
                  <TableCell className="text-center">{m.ambient_temp_f ?? '—'}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                    <Button size="icon" variant="ghost" onClick={()=>openEdit(m)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={()=>handleDelete(m.measurement_id)} aria-label="Delete">
                      <Trash className="h-4 w-4" />
                      </Button>
                    </div>

                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between gap-2">       
        <div className="text-sm text-muted-foreground px-1">
          {total > 0
            ? `Showing ${(page-1)*pageSize+1}–${Math.min(page*pageSize,total)} of ${total}`
            : '—'}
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
          <Button variant="outline" disabled={!hasMore} onClick={()=>setPage(p => p + 1)}>Next</Button>
          <Button onClick={fetchData}>Refresh</Button>
        </div>
      </div>

      {/* Edit dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg max-h-[80vh]">
          <DialogHeader><DialogTitle>Edit measurement</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Pressure (bar)</Label>
                <Input inputMode="decimal" value={form.pressure} onChange={(e)=>setForm(f=>({...f, pressure:e.target.value}))} />
              </div>
              <div>
                <Label>Temperature (°C)</Label>
                <Input inputMode="decimal" value={form.temperature} onChange={(e)=>setForm(f=>({...f, temperature:e.target.value}))} />
              </div>
              <div>
                <Label>Oil flowmeter</Label>
                <Input inputMode="decimal" value={form.oil_flow} onChange={(e)=>setForm(f=>({...f, oil_flow:e.target.value}))} />
              </div>
              <div>
                <Label>Water flowmeter</Label>
                <Input inputMode="decimal" value={form.water_flow} onChange={(e)=>setForm(f=>({...f, water_flow:e.target.value}))} />
              </div>
              <div>
                <Label>Gas rate (Sm³)</Label>
                <Input inputMode="decimal" value={form.gas_rate_Sm3} onChange={(e)=>setForm(f=>({...f, gas_rate_Sm3:e.target.value}))} />
              </div>
              <div>
                <Label>Gas rate (SCF)</Label>
                <Input inputMode="decimal" value={form.gas_rate_SCF} onChange={(e)=>setForm(f=>({...f, gas_rate_SCF:e.target.value}))} />
              </div>
              <div>
                <Label>Gas raw</Label>
                <Input inputMode="decimal" value={form.gas_flow_raw} onChange={(e)=>setForm(f=>({...f, gas_flow_raw:e.target.value}))} />
              </div>
              <div>
                <Label>Ambient (°C)</Label>
                <Input inputMode="decimal" value={form.ambient_c} onChange={(e)=>setForm(f=>({...f, ambient_c:e.target.value}))} placeholder="e.g. 24" />
                <div className="text-xs text-muted-foreground mt-1">
                  Stored as °F: {form.ambient_c !== '' && !Number.isNaN(Number(form.ambient_c)) ? toF(Number(form.ambient_c)).toFixed(2) : '—'}
                </div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setEditOpen(false)}>Cancel</Button>
            <Button onClick={saveEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// Manual
type DraftRow = {
  measurement_id?: string
  time: string
  pressure?: string
  temperature?: string
  oil_flow?: string
  water_flow?: string
  gas_rate_Sm3?: string
  gas_rate_SCF?: string
  gas_flow_raw?: string
  pressure_psig?: string
  temp_f?: string
  oil_rate?: string
  water_rate?: string
  noShift?: boolean
}

function ManualTab() {
  const [wells, setWells] = React.useState<Well[]>([])
  const [facilityStages, setFacilityStages] = React.useState<SeparatorStage[]>([])
  const [wellId, setWellId] = React.useState('')
  const [wellStage, setWellStage] = React.useState<SeparatorStage | null>(null)
  const [stageId, setStageId] = React.useState('')
  const [day, setDay] = React.useState<Date | undefined>()
  const [rows, setRows] = React.useState<DraftRow[]>([])
  const [saving, setSaving] = React.useState(false)
  const [addTime, setAddTime] = React.useState('08:00')

  React.useEffect(()=>{ (async()=>{
    try { setWells(await listWells()); setFacilityStages(await listFacilityStages()) }
    catch(e:any){ toast.error(e?.response?.data?.error || 'Failed to load') }
  })() }, [])

  React.useEffect(()=>{ (async()=>{
    if (!wellId) { setWellStage(null); return }
    try { const s = await getWellStage(wellId); setWellStage(s); if (!stageId) setStageId(s.stage_id) } catch { setWellStage(null) }
  })() }, [wellId])

  function gen24() {
    if (!day || !stageId) { toast.message('Pick a day and a stage'); return }
    const start = 8
    const times = Array.from({length:24}, (_,i)=> ((start + i) % 24))
      .map(h => `${String(h).padStart(2,'0')}:00`)
    setRows(times.map(t => ({ time: t })))
 // Prefill first totalizer from last reading before 08:00
  ;(async () => {
    try {
      const base = toBackendDateTime(day, '07:59')!
      const { data } = await listMeasurements({ stageId, timestampTo: base, page: 1, pageSize: 200 })
      if (!data.length) return
      const prev = data[data.length - 1]
      setRows(cur => cur.map((r, i) => i === 0
        ? { ...r,
            oil_flow:    prev.oil_flow != null ? String(prev.oil_flow)     : r.oil_flow,
            water_flow:  prev.water_flow != null ? String(prev.water_flow) : r.water_flow }
        : r))
    } catch (error:any ){toast.error(error)}
  })()
  }

  //  load existing across production-day window (08:00 → next-day 07:59)
  async function loadExisting() {
    if (!day || !stageId) { toast.message('Pick a day and a stage'); return }
    const { from, to } = prodWindow(day)
    try {
      const { data } = await listMeasurements({              
        stageId,
        timestampFrom: from,
        timestampTo: to,
        page:1,
        pageSize:200
      })
      const mapped: DraftRow[] = data
        .sort((a,b)=> new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
        .map(m => { const d=new Date(m.timestamp); return {
          measurement_id: m.measurement_id,
          time: `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`,
          pressure: m.pressure?.toString() ?? '',
          temperature: m.temperature?.toString() ?? '',
          oil_flow: m.oil_flow?.toString() ?? '',
          water_flow: m.water_flow?.toString() ?? '',
          gas_rate_Sm3: m.gas_rate_Sm3?.toString() ?? '',
          gas_rate_SCF: m.gas_rate_SCF?.toString() ?? '',
          gas_flow_raw: m.gas_flow_raw?.toString() ?? '',
          pressure_psig: m.pressure_psig != null ? String(m.pressure_psig) : '',
          temp_f:        m.temp_f        != null ? String(m.temp_f)        : '',
          oil_rate:      m.oil_rate      != null ? String(m.oil_rate)      : '',
          water_rate:    m.water_rate    != null ? String(m.water_rate)    : '',
        }})
      setRows(recomputeAll(mapped))
      toast.success(`Loaded ${mapped.length} rows`)
    } catch(e:any){ toast.error(e?.response?.data?.error || 'Load failed') }
  }


  

  // rate(i) = current(i) − previous(i-1), if no previous rate=0
  function recomputeAll(cur: DraftRow[]): DraftRow[] {
    const out = cur.map(r => ({ ...r }))

    for (let i=0;i<out.length;i++) {
      const r = out[i]
      const pBar = r.pressure !== '' && r.pressure != null ? Number(r.pressure) : undefined
      const tC   = r.temperature !== '' && r.temperature != null ? Number(r.temperature) : undefined
      r.pressure_psig = pBar != null && !Number.isNaN(pBar) ? toPsig(pBar).toFixed(3) : ''
      r.temp_f        = tC   != null && !Number.isNaN(tC)   ? toF(tC).toFixed(2)        : ''
    }

    for (let i=0;i<out.length;i++) {
      const curOil  = out[i].oil_flow !== '' && out[i].oil_flow != null ? Number(out[i].oil_flow) : undefined
      const prevOil = i>0 && out[i-1].oil_flow !== '' && out[i-1].oil_flow != null ? Number(out[i-1].oil_flow) : undefined
      if (curOil == null || Number.isNaN(curOil)) {
        out[i].oil_rate = ''
      } else if (prevOil != null && !Number.isNaN(prevOil)) {
        const rate = (curOil - prevOil)
        out[i].oil_rate = Number.isFinite(rate) ? rate.toFixed(3) : ''
      } else {
        out[i].oil_rate = '0.000'
      }

      const curWat  = out[i].water_flow !== '' && out[i].water_flow != null ? Number(out[i].water_flow) : undefined
      const prevWat = i>0 && out[i-1].water_flow !== '' && out[i-1].water_flow != null ? Number(out[i-1].water_flow) : undefined
      if (curWat == null || Number.isNaN(curWat)) {
        out[i].water_rate = ''
      } else if (prevWat != null && !Number.isNaN(prevWat)) {
        const rate = (curWat - prevWat)
        out[i].water_rate = Number.isFinite(rate) ? rate.toFixed(3) : ''
      } else {
        out[i].water_rate = '0.000'
      }
    }
    return out
  }

  function updateRow<K extends keyof DraftRow>(idx:number, key:K, val:string) {
    setRows(prev => {
      const next = [...prev]
      next[idx] = { ...next[idx], [key]: val } as DraftRow
      return recomputeAll(next)
    })
  }

  async function saveAll() {
    if (!day || !stageId) { toast.message('Pick a day and a stage'); return }
    try {
      setSaving(true)
      const stage = (wellStage && stageId===wellStage.stage_id) ? wellStage : facilityStages.find(s=>s.stage_id===stageId) || null
      const targetWellId = stage?.sequence === 1 ? (wellStage?.well_id ?? wellId) : null

      const toCreate = rows.filter(r => !r.measurement_id)
      const toUpdate = rows.filter(r => !!r.measurement_id)

      if (toCreate.length) {
        const payload = toCreate.map(r => ({
          well_id: targetWellId,
          stage_id: stageId,
          timestamp:(r as any).noShift?toBackendDateTime(day, r.time): toBackendDateTimeProdDay(day, r.time)!,
          source: 'MANUAL' as const,
          pressure: r.pressure ? Number(r.pressure) : null,
          temperature: r.temperature ? Number(r.temperature) : null,
          oil_flow: r.oil_flow ? Number(r.oil_flow) : null,
          water_flow: r.water_flow ? Number(r.water_flow) : null,
          gas_rate_Sm3: r.gas_rate_Sm3 ? Number(r.gas_rate_Sm3) : null,
          gas_rate_SCF: r.gas_rate_SCF ? Number(r.gas_rate_SCF) : null,
          gas_flow_raw: r.gas_flow_raw ? Number(r.gas_flow_raw) : null,
         ...(r.oil_rate !== '' && r.oil_rate != null ? { oil_rate: Number(r.oil_rate) } : {}),
         ...(r.water_rate !== '' && r.water_rate != null ? { water_rate: Number(r.water_rate) } : {}),
        }))
        const { insertedCount, measurementIds } = await createMeasurements(payload)
        if (insertedCount) {
          let idx = 0
          setRows(prev => prev.map(p => p.measurement_id ? p : ({ ...p, measurement_id: measurementIds[idx++] || p.measurement_id })))
        }
      }

      if (toUpdate.length) {
        const payload = toUpdate.map(r => ({
          measurement_id: r.measurement_id!,
          pressure: r.pressure === '' ? null : Number(r.pressure),
          temperature: r.temperature === '' ? null : Number(r.temperature),
          oil_flow: r.oil_flow === '' ? null : Number(r.oil_flow),
          water_flow: r.water_flow === '' ? null : Number(r.water_flow),
          gas_rate_Sm3: r.gas_rate_Sm3 === '' ? null : Number(r.gas_rate_Sm3),
          gas_rate_SCF: r.gas_rate_SCF === '' ? null : Number(r.gas_rate_SCF),
          gas_flow_raw: r.gas_flow_raw === '' ? null : Number(r.gas_flow_raw),
        }))
        await updateMeasurements(payload)
      }

      toast.success(`Saved ${toCreate.length + toUpdate.length} rows`)
      await loadExisting()
    } catch(e:any){ toast.error(e?.response?.data?.error || 'Save failed') }
    finally{ setSaving(false) }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Setup</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <div className="grid gap-1">
            <Label>Well (optional for facility)</Label>
            <Select value={wellId} onValueChange={(v)=>{ setWellId(v==='__NONE'?'':v) }}>
              <SelectTrigger><SelectValue placeholder="Pick well (for seq=1)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__NONE">— None —</SelectItem>
                {wells.map(w => <SelectItem key={w.well_id} value={w.well_id}>{w.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label>Stage</Label>
            <Select value={stageId} onValueChange={setStageId}>
              <SelectTrigger><SelectValue placeholder="Pick a stage" /></SelectTrigger>
              <SelectContent>
                {wellStage && <SelectItem value={wellStage.stage_id}>Well • {wellStage.name}</SelectItem>}
                {facilityStages.length>0 && <div className="px-2 py-1 text-xs text-muted-foreground">Facility stages</div>}
                {facilityStages.map(s => <SelectItem key={s.stage_id} value={s.stage_id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1"><Calendar28 label="Day" value={day} onChange={setDay} /></div>
          <div className="grid gap-2 items-end">
            <div className="flex flex-wrap gap-2 items-center">
              <Button onClick={gen24}><Plus className="h-4 w-4 mr-2" />Generate 24 rows</Button>
              <Button variant="outline" onClick={loadExisting}>Load existing</Button>
              <div className="flex items-center gap-2">
                <Label className="whitespace-nowrap">Time</Label>
                <Input type="time" value={addTime} onChange={(e)=>setAddTime(e.target.value)} className="w-[140px]"/>
                <Button variant="secondary"  onClick={()=>{if (!day || !stageId) { toast.message('Pick a day and a stage'); return } setRows(prev => [...prev, { time: addTime || '08:00', noShift: true }])}}>Add by row</Button>
                </div>
                <div className="text-xs text-muted-foreground">
                   Note: single rows are saved at the exact date/time (no 08→07 shift). The 24-row generator shifts times &lt; 08:00 to the next day.
                </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead rowSpan={2} className="align-middle text-center text-sidebar-foreground">Time</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Pressure</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Temp</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Oil (m³/h)</TableHead>
              <TableHead colSpan={2} className="text-center text-sidebar-foreground border-l">Water (m³/h)</TableHead>
              <TableHead rowSpan={2} className="align-middle text-center text-sidebar-foreground border-l">Gas rate (Sm³)</TableHead>
              <TableHead rowSpan={2} className="align-middle text-center text-sidebar-foreground">Gas rate (SCF)</TableHead>
              <TableHead rowSpan={2} className="align-middle text-center text-sidebar-foreground">Gas raw</TableHead>
            </TableRow>
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="text-center text-sidebar-foreground border-l">Bar</TableHead>
              <TableHead className="text-center text-sidebar-foreground">Psig</TableHead>
              <TableHead className="text-center text-sidebar-foreground border-l">°C</TableHead>
              <TableHead className="text-center text-sidebar-foreground">°F</TableHead>
              <TableHead className="text-center text-sidebar-foreground border-l">Flowmeter</TableHead>
              <TableHead className="text-center text-sidebar-foreground">Rate</TableHead>
              <TableHead className="text-center text-sidebar-foreground border-l">Flowmeter</TableHead>
              <TableHead className="text-center text-sidebar-foreground">Rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow><TableCell colSpan={11} className="text-center py-12 text-muted-foreground">No rows yet.</TableCell></TableRow>
            ) : rows.map((r, idx) => (
              <TableRow key={idx}>
                <TableCell className="whitespace-nowrap">{r.time}</TableCell>
                <TableCell><Input inputMode="decimal" value={r.pressure ?? ''} onChange={(e)=>updateRow(idx,'pressure',e.target.value)} /></TableCell>
                <TableCell className="text-center text-muted-foreground">{r.pressure_psig ?? '—'}</TableCell>
                <TableCell><Input inputMode="decimal" value={r.temperature ?? ''} onChange={(e)=>updateRow(idx,'temperature',e.target.value)} /></TableCell>
                <TableCell className="text-center text-muted-foreground">{r.temp_f ?? '—'}</TableCell>
                <TableCell><Input inputMode="decimal" value={r.oil_flow ?? ''} onChange={(e)=>updateRow(idx,'oil_flow',e.target.value)} /></TableCell>
                <TableCell className="text-center text-muted-foreground">{r.oil_rate ?? '—'}</TableCell>
                <TableCell><Input inputMode="decimal" value={r.water_flow ?? ''} onChange={(e)=>updateRow(idx,'water_flow',e.target.value)} /></TableCell>
                <TableCell className="text-center text-muted-foreground">{r.water_rate ?? '—'}</TableCell>
                <TableCell><Input inputMode="decimal" value={r.gas_rate_Sm3 ?? ''} onChange={(e)=>updateRow(idx,'gas_rate_Sm3',e.target.value)} /></TableCell>
                <TableCell><Input inputMode="decimal" value={r.gas_rate_SCF ?? ''} onChange={(e)=>updateRow(idx,'gas_rate_SCF',e.target.value)} /></TableCell>
                <TableCell><Input inputMode="decimal" value={r.gas_flow_raw ?? ''} onChange={(e)=>updateRow(idx,'gas_flow_raw',e.target.value)} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={()=>setRows([])}>Clear</Button>
        <Button onClick={saveAll} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </div>
  )
}

//  Uploads
function UploadsTab() {
  const [file, setFile] = React.useState<File | null>(null)
  const [uploading, setUploading] = React.useState(false)
  const [result, setResult] = React.useState<UploadResult | null>(null)

  async function doUpload() {
    if (!file) { toast.message('Choose a file'); return }
    try {
      setUploading(true)
      const rsp = await uploadSingle(file)
      setResult(rsp)
      toast.success(`Upload received. Processing in background…`)
    } catch (e:any) { toast.error(e?.response?.data?.error || 'Upload failed') }
    finally { setUploading(false) }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Upload CSV/XLSX</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input type="file" accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" onChange={(e)=>setFile(e.target.files?.[0] || null)} className="max-w-md" />
            <Button onClick={doUpload} disabled={!file || uploading}><Upload className="h-4 w-4 mr-2" />{uploading ? 'Uploading…' : 'Upload'}</Button>
          </div>

          {result && (
            <div className="rounded-md border p-3">
              <div className="text-sm">Upload ID: <span className="font-mono">{result.uploadId}</span></div>
              {result.checksum && <div className="text-sm text-muted-foreground">Checksum: {result.checksum}</div>}
              <div className="text-sm">Measurements: <span className="font-medium">{result.measurementCount}</span></div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
