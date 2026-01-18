import React from "react"
import { getFields } from "@/services/field"
import { getWellsGeoJson } from "@/services/well"
import { getStats as getInterventionStats } from "@/services/intervention"
import AlertsDrawer from "@/components/AlertsDrawer"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Wrench, MapPin, BellRing, Droplet } from "lucide-react"
import { listMeasurements } from "@/services/measurement"


type Props = {
  fieldId?: string | "all"
  statuses?: string[]   // empty/undefined → all
  wellIds?: string[]    // empty/undefined → all
  alertsCount?: number  // wire from Alerts panel later
}

const STATUS_ORDER = ["PRODUCING", "SHUT_IN", "MAINTENANCE", "DRILLING", "ABANDONED"]
const fmt = (n: number) => new Intl.NumberFormat().format(n)

export default function KPITiles({ fieldId = "all", statuses = [], wellIds = [], alertsCount }: Props) {
  const [loading, setLoading] = React.useState(true)
  const [fieldsCount, setFieldsCount] = React.useState(0)
  const [wellsByStatus, setWellsByStatus] = React.useState<Record<string, number>>({})
  const [interv, setInterv] = React.useState<Record<string, number>>({})
  const [alertsOpen, setAlertsOpen] = React.useState(false)
  const [alertsCountState, setAlertsCountState] = React.useState<number | undefined>(undefined)
  const totalWells = Object.values(wellsByStatus).reduce((a, b) => a + b, 0)
  const avgWellsPerField = fieldsCount > 0 ? (totalWells / fieldsCount) : 0

  React.useEffect(() => {
    let mounted = true
    ;(async () => {
      try {
        const [fields, wellsFc, iv] = await Promise.all([
          getFields(),
          getWellsGeoJson({ fieldId: fieldId === "all" ? undefined : fieldId }),
          getInterventionStats(),
        ])

        if (!mounted) return
        setFieldsCount(Array.isArray(fields) ? fields.length : 0)

        let wells = wellsFc.features.map((f: any) => ({
          id: f?.properties?.wellId,
          status: f?.properties?.status,
        }))
        if (statuses?.length) wells = wells.filter((w: any) => statuses.includes(w.status))
        if (wellIds?.length) wells = wells.filter((w: any) => wellIds.includes(w.id))

        const grouped: Record<string, number> = {}
        for (const w of wells) grouped[w.status] = (grouped[w.status] ?? 0) + 1
        setWellsByStatus(grouped)

        setInterv(iv || {})
      } catch {
        setFieldsCount(0)
        setWellsByStatus({})
        setInterv({})
      } finally {
        setLoading(false)
      }
    })()
    return () => { mounted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldId, JSON.stringify(statuses), JSON.stringify(wellIds)])
  
  React.useEffect(() => {
    setAlertsCountState(undefined)
  }, [fieldId, JSON.stringify(wellIds)])

  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        // 1) wells in current scope (ignore status for alerts)
        const fc = await getWellsGeoJson({ fieldId: fieldId === "all" ? undefined : fieldId })
        let wells = (fc.features ?? []).map((f: any) => ({
          id: String(f?.properties?.wellId ?? f?.properties?.well_id ?? ""),
        })).filter(w => w.id)
        if (wellIds?.length) wells = wells.filter(w => wellIds.includes(w.id))

        if (wells.length === 0) { setAlertsCountState(0); return }

        // 2) fetch latest measurement per well in small batches; count >48h (or none)
        const now = Date.now()
        const batchSize = 10
        let count = 0
        for (let i = 0; i < wells.length; i += batchSize) {
          const batch = wells.slice(i, i + batchSize)
          const flags = await Promise.all(batch.map(async (w) => {
            try {
              const r = await listMeasurements({ wellId: w.id, limit: 1, sort: "timestamp:desc" })
              const m = (r?.data ?? [])[0]
              if (!m?.timestamp) return 1
              const ts = new Date(m.timestamp).getTime()
              const ageH = Math.floor((now - ts) / 36e5)
              return ageH > 48 ? 1 : 0
            } catch {
              return 1 // treat failures as alert to be conservative
            }
          }))
          count += flags.reduce((a, b) => a + b, 0)
          if (cancelled) return
        }
        if (!cancelled) setAlertsCountState(count)
      } catch {
        if (!cancelled) setAlertsCountState(0)
      }
    })()
    return () => { cancelled = true }
  }, [fieldId, JSON.stringify(wellIds)])


      
  return (
    <section className="space-y-2">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Wells — domain card */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Droplet className="size-4" />
                Wells
              </CardTitle>
              <Badge variant="secondary">Domain</Badge>
            </div>
            <CardDescription>Total wells & status mix</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 py-2">
            <BigValue loading={loading} value={totalWells} label="Total" />
            <Separator />
            <div className="grid grid-cols-2 gap-2">
              {STATUS_ORDER.filter(s => wellsByStatus[s]).map((s) => (
                <Row key={s} label={s} value={wellsByStatus[s]} />
              ))}
              {Object.keys(wellsByStatus).length === 0 && (
                <div className="col-span-2 text-sm text-muted-foreground">No wells in scope</div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Interventions — domain card */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Wrench className="size-4" />
                Interventions
              </CardTitle>
              <Badge variant="secondary">Domain</Badge>
            </div>
            <CardDescription>Status distribution & exceptions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 py-2">
            <div className="grid grid-cols-2 gap-2">
              <Row label="Pending" value={interv["PENDING"] ?? 0} />
              <Row label="Approved" value={interv["APPROVED"] ?? 0} />
              <Row label="Completed" value={interv["COMPLETED"] ?? 0} />
              <Row label="Cancelled" value={interv["CANCELLED"] ?? 0} />
              <Row label="Rejected" value={interv["REJECTED"] ?? 0} />
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-2">
              <Row label="Overdue approved" value={interv["overdueApproved"] ?? 0} tone="warn" />
              <Row label="Pending past start" value={interv["pendingPastStart"] ?? 0} tone="warn" />
            </div>
          </CardContent>
        </Card>

        {/* Fields — domain card */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <MapPin className="size-4" />
                Fields
              </CardTitle>
              <Badge variant="secondary">Domain</Badge>
            </div>
            <CardDescription>Inventory & coverage</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 py-2">
            <BigValue loading={loading} value={fieldsCount} label="Total fields" />
            <Separator />
            <Row label="Avg wells / field" value={Math.round(avgWellsPerField)} />
          </CardContent>
        </Card>

        {/* Alerts — domain card */}
        <Card className="cursor-pointer hover:shadow-md transition" onClick={() => setAlertsOpen(true)}>
          <CardHeader className="pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <BellRing className="size-4" />
                Alerts
              </CardTitle>
              <Badge variant="secondary">Domain</Badge>
            </div>
            <CardDescription>No measurement in the last 48h</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 py-2">
            <BigValue loading={alertsCountState === undefined}   value={alertsCountState ?? 0} label="Open alerts" />
            <div className="mt-1 text-xs text-muted-foreground">Click to review</div>
          </CardContent>
        </Card>
        <AlertsDrawer
        open={alertsOpen}
        onOpenChange={setAlertsOpen}
        fieldId={fieldId}
        selectedWellIds={wellIds}
        onCountChange={setAlertsCountState}
      />
      </div>
    </section>

  )
}

function BigValue({ value, label, loading }: { value: number; label: string; loading: boolean }) {
  return (
    <div>
      <div className="text-lg font-semibold tabular-nums">
        {loading ? <Skeleton className="h-[32px] w-20" /> : fmt(value)}
      </div>
      <div className="text-muted-foreground text-sm">{label}</div>
    </div>
  )
}

function Row({ label, value, tone }: { label: string; value: number; tone?: "warn" | "ok" }) {
  return (
    <div className="flex items-center justify-between rounded-md border px-3 py-2">
      <span className="text-sm">{label}</span>
      <Badge variant={tone === "warn" ? "destructive" : "secondary"}>{fmt(value)}</Badge>
    </div>
  )
}
