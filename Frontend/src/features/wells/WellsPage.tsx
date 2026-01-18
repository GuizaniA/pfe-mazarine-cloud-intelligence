import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { toast } from "sonner"
import { getFields, type Field } from '@/services/field'
import {listWells,createWell,updateWell,deleteWell,type Well,type WellStatus,} from '@/services/well'
import WellForm from '@/components/WellForm'
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

const STATUS_OPTIONS: WellStatus[] = ['NEW','DRILLING','COMPLETED','PRODUCING','SHUT_IN','ABANDONED','MAINTENANCE']

type FormState = | { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; well: Well }



export default function WellsPage (){

    const [fields, setFields] = useState<Field[]>([])
    const [items, setItems] = useState<Well[]>([])
    const [loading, setLoading] = useState(true)
    const navigate = useNavigate()
  
    // Filters
    const [fieldId, setFieldId] = useState<string>('')
    const [status, setStatus]   = useState<WellStatus | ''>('')
    const [reservoir, setReservoir] = useState<string>('')
    const [q, setQ] = useState('')
 
    
    // sorting 
    const [sortKey, setSortKey] = useState<SortKey>('name')
    const [sortDir, setSortDir] = useState<SortDir>('asc')


    const [form, setForm] = useState<FormState>({ mode: 'closed' })
    const [busy, setBusy] = useState(false)
  
    async function fetchAll() {
      setLoading(true)
      try {
        const [fs, ws] = await Promise.all([
          getFields(),
          listWells({ fieldId: fieldId || undefined, status: status || undefined, reservoir: reservoir || undefined, name: q || undefined }),
        ])
        setFields(fs)
        setItems(ws)
      } catch (error) {
        setItems([])
      } finally {
        setLoading(false)
      }
    }
  
    useEffect(() => { fetchAll() }, []) // initial
    useEffect(() => { fetchAll() }, [fieldId, status, reservoir, q]) // refetch on filters

    const fieldById = useMemo(() => new Map(fields.map(f => [f.field_id, f])), [fields])
    
    
    const sorted = useMemo(() => {
      const out = [...items]
      out.sort((a, b) => {
        let av: any, bv: any
        if (sortKey === 'name') {
          av = a.name?.toLowerCase() ?? ''
          bv = b.name?.toLowerCase() ?? ''
        } else {
          // drilled_at
          av = a.drilled_at ? Date.parse(a.drilled_at) : -Infinity
          bv = b.drilled_at ? Date.parse(b.drilled_at) : -Infinity
        }
        const cmp = av < bv ? -1 : av > bv ? 1 : 0
        return sortDir === 'asc' ? cmp : -cmp
      })
      return out
    }, [items, sortKey, sortDir])
    
    function toggleSort(key: SortKey) {
      if (sortKey !== key) { setSortKey(key); setSortDir('asc'); return }
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    }
    
    function SortIcon({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) {
      if (!active) return <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
      return dir === 'asc'
        ? <ArrowUp className="h-4 w-4" />
        : <ArrowDown className="h-4 w-4" />
    }
  
    // Actions
    async function onCreate(payload: any) {
      setBusy(true)
      try {
        await createWell(payload)
        toast('Well created' )
        setForm({ mode: 'closed' })
        await fetchAll()
      } catch (error: any) {
        toast('Create failed', {description: error?.response?.data?.error ?? 'Server error'})
      } finally {
        setBusy(false)
      }
    }
  
    async function onUpdate(well: Well, payload: any) {
      setBusy(true)
      try {
        await updateWell(well.well_id, payload)
        toast('Well updated' )
        setForm({ mode: 'closed' })
        await fetchAll()
      } catch (error: any) {
        toast('Update failed',{ description: error?.response?.data?.error ?? 'Server error', variant: '' })
      } finally {
        setBusy(false)
      }
    }
  
    async function onDelete(well: Well) {
      if (!confirm(`Delete well "${well.name}"?`)) return
      setBusy(true)
      try {
        await deleteWell(well.well_id)
        toast( "Well deleted" )
        await fetchAll()
      } catch (err: any) {
        toast(  "Delete failed", {description: err?.response?.data?.error ?? 'Server error', variant: 'destructive' })
      } finally {
        setBusy(false)
      }
    }

    return (
        <div className="space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold">Wells</h1>
              <p className="text-sm text-muted-foreground">
                Manage well inventory
              </p>
            </div>
            <Dialog
              open={form.mode !== 'closed'}
              onOpenChange={(open) => !open && setForm({ mode: 'closed' })}
            >
              <DialogTrigger asChild>
                <Button onClick={() => setForm({ mode: 'create' })}>Add well</Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-xl">
                <DialogHeader>
                  <DialogTitle>{form.mode === 'edit' ? 'Edit well' : 'Create well'}</DialogTitle>
                </DialogHeader>
                {form.mode !== 'closed' && (
                  <WellForm
                    mode={form.mode}
                    fields={fields}
                    initial={form.mode === 'edit' ? form.well : undefined}
                    onCancel={() => setForm({ mode: 'closed' })}
                    onSubmit={(payload) =>
                      form.mode === 'edit'
                        ? onUpdate((form as any).well, payload)
                        : onCreate(payload)
                    }
                  />
                )}
              </DialogContent>
            </Dialog>
          </div>
    
          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {/* Field */}
            <div className="grid gap-1">
              <Label>Field</Label>
              <Select
                value={fieldId || ''} // '' = show placeholder
                onValueChange={(v) => setFieldId(v === '__ALL' ? '' : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All fields" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ALL">All</SelectItem>
                  {fields.map((f) => (
                    <SelectItem key={f.field_id} value={f.field_id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
    
            {/* Status */}
            <div className="grid gap-1">
              <Label>Status</Label>
              <Select
                value={status || ''} // '' = show placeholder
                onValueChange={(v) => setStatus(v === '__ANY' ? '' : (v as WellStatus))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Any status" />
                </SelectTrigger>
                <SelectContent>
                  {/* IMPORTANT: Radix requires non-empty value for items */}
                  <SelectItem value="__ANY">Any</SelectItem>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
    
            {/* Reservoir */}
            <div className="grid gap-1">
              <Label>Reservoir</Label>
              <Input
                value={reservoir}
                onChange={(e) => setReservoir(e.target.value)}
                placeholder="Contains…"
              />
            </div>
    
            {/* Search */}
            <div className="grid gap-1">
              <Label>Search</Label>
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name contains…"
              />
            </div>

          </div>

    
      {/* Table */}
      <div className="rounded-md border overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 ">
            <TableRow  className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="w-[48px] text-sidebar-foreground">#</TableHead>
              <TableHead className="text-sidebar-foreground">
                <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:underline">
                  Name <SortIcon active={sortKey === 'name'} dir={sortDir} />
                </button>
              </TableHead>
              <TableHead className="text-sidebar-foreground">Field</TableHead>
              <TableHead className="text-sidebar-foreground">Coordinates</TableHead>
              <TableHead className="text-sidebar-foreground">Status</TableHead>
              <TableHead className="text-sidebar-foreground">
                <button type="button" onClick={() => toggleSort('drilled_at')} className="inline-flex items-center gap-1 hover:underline">
                  Drilled <SortIcon active={sortKey === 'drilled_at'} dir={sortDir} />
                  </button>
                  </TableHead>
              <TableHead className="text-sidebar-foreground">Reservoir</TableHead>
              <TableHead className="w-[160px] text-right text-sidebar-foreground">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={8}>Loading…</TableCell></TableRow>
            ) : sorted.length === 0 ? (
              <TableRow><TableCell colSpan={8}>No wells found.</TableCell></TableRow>
            ) : (
              sorted.map((w, i) => (
                <TableRow key={w.well_id}>
                  <TableCell>{i + 1}</TableCell>
                  <TableCell className="font-medium">{w.name}</TableCell>
                  <TableCell>{fieldById.get(w.field_id)?.name ?? '—'}</TableCell>
                  <TableCell className="font-mono text-xs">{w.longitude}, {w.latitude}</TableCell>
                  <TableCell>{w.status}</TableCell>
                  <TableCell>{w.drilled_at ? String(w.drilled_at).slice(0,10) : '—'}</TableCell>
                  <TableCell>{w.reservoir ?? '—'}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => navigate(`/wells/${w.well_id}`)}>View </Button>
                      <Button variant="outline" size="sm" onClick={() => setForm({ mode: 'edit', well: w })}>Edit</Button>
                      <Button variant="destructive" size="sm" onClick={() => onDelete(w)} disabled={busy}>Delete</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
    
  )
} 
    
