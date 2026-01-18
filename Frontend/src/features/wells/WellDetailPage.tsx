import * as React from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { getWellById as getWellById, type Well, type WellStatus } from '@/services/well' 
import WellInterventions from '@/features/wells/WellInterventions'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

const STATUS_COLORS: Record<WellStatus, string> = {
  NEW: '#94a3b8',
  DRILLING: '#f59e0b',
  COMPLETED: '#14b8a6',
  PRODUCING: '#22c55e',
  SHUT_IN: '#eab308',
  ABANDONED: '#ef4444',
  MAINTENANCE: '#3b82f6',
}
function StatusBadge({ status }: { status: WellStatus }) {
  const color = STATUS_COLORS[status] ?? '#94a3b8'
  return (
    <span className="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ background: `${color}20`, color }}>
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
      {status}
    </span>
  )
}

type TabKey = 'overview' | 'measurements' | 'production' | 'forecasts' | 'interventions'

export default function WellDetailPage() {
  const { wellId } = useParams<{ wellId: string }>()
  const navigate = useNavigate()
  const [tab, setTab] = React.useState<TabKey>('overview')
  const [well, setWell] = React.useState<Well | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        if (!wellId) return
        const w = await getWellById(wellId)
        if (alive) setWell(w)
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [wellId])

  if (loading) return <p>Loading well…</p>
  if (!well)   return <p>Well not found.</p>

  const drilled = well.drilled_at ? String(well.drilled_at).slice(0, 10) : '—'
  const coords = `${well.longitude}, ${well.latitude}`

  const stages =((well as any).separatorStages as Array<{ stage_id: string; name: string; sequence: number; well_id?: string | null }>) || []
  const stage = stages[0]

  return (
    <div className="space-y-6">
      
      <div className="flex justify-between items-center">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold">
            Well: {well.name} <span className="ml-2"><StatusBadge status={well.status} /></span>
          </h2>
          <div className="text-sm text-muted-foreground">
            field: &nbsp;
            <a className="underline" href={`/fields/${well.field_id}`}>{well.field?.name ?? well.field_id}</a>
          </div>
        </div>
        <div className="space-x-2">
          <Button variant="outline" onClick={() => navigate('/wells')}>
            Back to Wells
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={v => setTab(v as TabKey)}>
        <TabsList className="p-1 rounded-md border bg-transparent w-fit">
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="overview">Overview</TabsTrigger>
        

          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="interventions">Interventions</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <div className="text-sm text-muted-foreground">Field</div>
              <div className="text-foreground">
                <a className="underline" href={`/fields/${well.field_id}`}>{well.field?.name ?? well.field_id}</a>
              </div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Reservoir</div>
              <div className="text-foreground">{well.reservoir ?? '—'}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Drilled at</div>
              <div className="text-foreground">{drilled}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Coordinates</div>
              <div className="text-foreground font-mono text-xs">{coords}</div>
            </div>
          </div>
              {/* Separator Stage card */}
              <Card>
            <CardHeader>
              <CardTitle>Separator Stage (sequence = 1)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {stage ? (
                <>
                  <div>
                    <span className="text-sm text-muted-foreground">Name:</span>{' '}
                    <span className="font-medium">{stage.name}</span>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground">Sequence:</span>{' '}
                    <span className="font-medium">{stage.sequence}</span>
                  </div>
                  <div className="pt-2">
                    <Button size="sm" variant="outline" onClick={() => navigate('/separator-stages')}>
                      Manage
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-sm text-muted-foreground">
                    This well has no separator stage yet.
                  </div>
                  <Button
                    size="sm"
                    className="mt-2"
                    onClick={() => navigate('/separator-stages')}
                  >
                    Create stage
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

       




        <TabsContent value="interventions" className="space-y-3">

          <div className="rounded-md border p-6 text-sm text-muted-foreground">
          <TabsContent value="interventions" className="space-y-3">
             <WellInterventions wellId={well.well_id} wellName={well.name} />
             </TabsContent>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
