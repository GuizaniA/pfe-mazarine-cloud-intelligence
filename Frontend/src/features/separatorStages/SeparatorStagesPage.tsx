
import * as React from 'react'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

import SeparatorStageForm from '@/components/SeparatorStageForm'
import { listWells, type Well } from '@/services/well'
import {type SeparatorStage,listFacilityStages,getWellStage,deleteStage} from '@/services/separatorStage'

export default function SeparatorStagesPage() {
  const [tab, setTab] = React.useState<'well' | 'facility'>('well')
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Separator Stages</h1>
      </div>

      <Tabs value={tab} onValueChange={(v)=>setTab(v as any)}>
        <TabsList className="p-1 rounded-md border bg-transparent w-fit">
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="well">Well stages (seq = 1)</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="facility">Facility stages (seq &gt; 1)</TabsTrigger>
        </TabsList>

        <TabsContent value="well" className="mt-4">
          <WellStagesView />
        </TabsContent>

        <TabsContent value="facility" className="mt-4">
          <FacilityStagesView />
        </TabsContent>
      </Tabs>
    </div>
  )
}

// -------------------------
// Well Stages (seq = 1)
// -------------------------
function WellStagesView() {
  const [wells, setWells] = React.useState<Well[]>([])
  const [wellId, setWellId] = React.useState<string>('')

  const [stage, setStage] = React.useState<SeparatorStage | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [dialog, setDialog] = React.useState<null | { mode: 'create' | 'edit' }>(null)

  // Load all wells
  React.useEffect(() => {
    ;(async () => {
      try {
        const ws = await listWells()
        setWells(ws)
        setWellId(ws[0]?.well_id || '')
      } catch (e:any) {
        toast.error(e?.response?.data?.error || 'Failed to load wells')
      }
    })()
  }, [])

  // Load the well's stage
  React.useEffect(() => {
    ;(async () => {
      if (!wellId) { setStage(null); return }
      try {
        setLoading(true)
        const s = await getWellStage(wellId)
        setStage(s)
      } catch (e:any) {
        toast.error(e?.response?.data?.error || 'Failed to load stage')
      } finally {
        setLoading(false)
      }
    })()
  }, [wellId])

  const wellName = wells.find(w => w.well_id === wellId)?.name || ''

  return (
    <div className="space-y-4">
      {/* Well selector (shadcn Select) */}
      <div className="flex flex-wrap gap-3">
        <div className="grid gap-1">
          <Label>Well</Label>
          <Select
            value={wellId}
            onValueChange={setWellId}
          >
            <SelectTrigger className="w-[280px]">
              <SelectValue placeholder="Select a well" />
            </SelectTrigger>
            <SelectContent>
              {wells.length === 0 ? (
                <SelectItem value="__NONE" disabled>No wells</SelectItem>
              ) : wells.map(w => (
                <SelectItem key={w.well_id} value={w.well_id}>{w.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grow" />

        <div className="self-end">
          <Button
            size="sm"
            onClick={()=>setDialog(stage ? {mode:'edit'} : {mode:'create'})}
            disabled={!wellId || wells.length === 0}
          >
            {stage ? <><Pencil className="mr-2 h-4 w-4" />Edit stage</> : <><Plus className="mr-2 h-4 w-4" />Create stage</>}
          </Button>
        </div>
      </div>

      {/* Content */}
      <Card>
        <CardHeader>
          <CardTitle>Well stage (sequence = 1)</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-muted-foreground py-6">Loading…</div>
          ) : wells.length === 0 ? (
            <div className="text-muted-foreground py-6">No wells yet. Create wells first.</div>
          ) : !wellId ? (
            <div className="text-muted-foreground py-6">Select a well.</div>
          ) : stage ? (
            <div className="flex flex-col gap-2">
              <div><span className="text-muted-foreground text-sm">Name:</span> <span className="font-medium">{stage.name}</span></div>
              <div><span className="text-muted-foreground text-sm">Sequence:</span> <span className="font-medium">{stage.sequence}</span></div>
              <div><span className="text-muted-foreground text-sm">Well:</span> <span className="font-medium">{wellName || stage.well_id}</span></div>
              <div><span className="text-muted-foreground text-sm">Description:</span> <span className="font-medium">{stage.description || '—'}</span></div>
              <div className="pt-2">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={async ()=>{
                    if (!stage) return
                    if (!confirm('Delete this stage? This is only allowed if it has no measurements.')) return
                    try {
                      await deleteStage(stage.stage_id)
                      toast.success('Stage deleted')
                      const s = await getWellStage(wellId)
                      setStage(s)
                    } catch (e:any) {
                      toast.error(e?.response?.data?.error || 'Delete failed')
                    }
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-muted-foreground py-6">This well has no separator stage yet.</div>
          )}
        </CardContent>
      </Card>

      {/* Dialog */}
      <Dialog open={!!dialog} onOpenChange={(o)=>!o && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialog?.mode==='edit' ? 'Edit stage' : 'Create stage'}</DialogTitle>
          </DialogHeader>
          <SeparatorStageForm
            mode={dialog?.mode || 'create'}
            context={{ kind: 'well', wellId, wellName }}
            defaultValues={stage ? {
              stage_id: stage.stage_id,
              name: stage.name,
              sequence: 1,
              well_id: stage.well_id!,
              description: stage.description || '',
            } : { sequence: 1, well_id: wellId }}
            onCancel={()=>setDialog(null)}
            onSaved={async ()=>{
              setDialog(null)
              const s = await getWellStage(wellId)
              setStage(s)
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

// -------------------------
// Facility Stages (seq > 1)
// -------------------------
function FacilityStagesView() {
  const [items, setItems] = React.useState<SeparatorStage[]>([])
  const [loading, setLoading] = React.useState(true)
  const [dialog, setDialog] = React.useState<null | { mode: 'create' | 'edit'; item?: SeparatorStage }>(null)

  const refresh = React.useCallback(async ()=>{
    try {
      setLoading(true)
      setItems(await listFacilityStages())
    } catch (e:any) {
      toast.error(e?.response?.data?.error || 'Failed to load facility stages')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(()=>{ refresh() }, [refresh])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">Facility-wide separator stages (no well linked)</div>
        <Button size="sm" onClick={()=>setDialog({mode:'create'})}><Plus className="mr-2 h-4 w-4" />New stage</Button>
      </div>

      <div className="rounded-md border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="text-sidebar-foreground">Name</TableHead>
              <TableHead className="text-sidebar-foreground">Sequence</TableHead>
              <TableHead className="text-sidebar-foreground">Description</TableHead>
              <TableHead className=" text-sidebar-foreground w-24 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={4} className="text-center py-10 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : items.length===0 ? (
              <TableRow><TableCell colSpan={4} className="text-center py-10 text-muted-foreground">No facility stages yet.</TableCell></TableRow>
            ) : items.map(it => (
              <TableRow key={it.stage_id}>
                <TableCell className="font-medium">{it.name}</TableCell>
                <TableCell>{it.sequence}</TableCell>
                <TableCell className="max-w-[480px] truncate">{it.description || '—'}</TableCell>
                <TableCell className="text-right">
                  <Button size="icon" variant="ghost" onClick={()=>setDialog({mode:'edit', item: it})}><Pencil className="h-4 w-4" /></Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async ()=>{
                      if (!confirm('Delete this stage? This is only allowed if it has no measurements.')) return
                      try {
                        await deleteStage(it.stage_id)
                        toast.success('Stage deleted')
                        refresh()
                      } catch (e:any) {
                        toast.error(e?.response?.data?.error || 'Delete failed')
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Dialog */}
      <Dialog open={!!dialog} onOpenChange={(o)=>!o && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{dialog?.mode==='edit' ? 'Edit stage' : 'New facility stage'}</DialogTitle></DialogHeader>
          <SeparatorStageForm
            mode={dialog?.mode || 'create'}
            context={{ kind: 'facility' }}
            defaultValues={dialog?.item ? {
              stage_id: dialog.item.stage_id,
              name: dialog.item.name,
              sequence: dialog.item.sequence as number,
              description: dialog.item.description || '',
            } : { sequence: 2 }}
            onCancel={()=>setDialog(null)}
            onSaved={()=>{ setDialog(null); refresh() }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
