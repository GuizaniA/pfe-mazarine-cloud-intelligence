import * as React from "react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Loader2, AlertTriangle, ExternalLink } from "lucide-react"
import { getWellsGeoJson } from "@/services/well"
import { listMeasurements } from "@/services/measurement"

type Props = {
  open: boolean
  onOpenChange: (v: boolean) => void
  // fieldId from ribbon
  fieldId: string
  // user-selected wells from ribbon  
  selectedWellIds: string[]
  onCountChange?: (n: number) => void
}


type AlertRow = {
  wellId: string
  name: string
  lastAt: string | null // ISO
  ageHours: number | null
}


async function mapInBatches<T, R>(items: T[], batchSize: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize)
    const res = await Promise.all(batch.map(fn))
    out.push(...res)
  }
  return out
}

export default function AlertsDrawer({ open, onOpenChange, fieldId, selectedWellIds, onCountChange }: Props) {
  const [loading, setLoading] = React.useState(false)
  const [rows, setRows] = React.useState<AlertRow[]>([])
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) return
    let mounted = true;
    (async () => {
      setLoading(true); setError(null)
      try {
        // Fetch wells in scope 
        const fc = await getWellsGeoJson({ fieldId: fieldId === "all" ? undefined : fieldId })
        const all = (fc.features ?? [])
          .map(f => ({ id: String(f.properties?.wellId ?? f.properties?.well_id), name: String(f.properties?.name ?? "Unknown") }))
          .filter(w => !!w.id)

        const scoped = selectedWellIds.length
          ? all.filter(w => selectedWellIds.includes(w.id))
          : all

        //  For each well, fetch the latest measurement (limit=1)
        const now = Date.now()
        const results = await mapInBatches(scoped, 10, async (w) => {
          try {
            const res = await listMeasurements({
              wellId: w.id,
              limit: 1,
              sort: "timestamp:desc",
            })
            const m = (res?.data ?? [])[0]
            if (!m?.timestamp) return { wellId: w.id, name: w.name, lastAt: null, ageHours: null } as AlertRow
            const ts = new Date(m.timestamp).getTime()
            const ageH = Math.floor((now - ts) / 36e5)
            return { wellId: w.id, name: w.name, lastAt: m.timestamp, ageHours: ageH } as AlertRow
          } catch {
            return { wellId: w.id, name: w.name, lastAt: null, ageHours: null } as AlertRow
          }
        })

        //  Only keep >48h (or never measured)
        const alerts = results
          .filter(r => r.ageHours == null || r.ageHours > 48)
          .sort((a, b) => (b.ageHours ?? 9e9) - (a.ageHours ?? 9e9))

        if (!mounted) return
        setRows(alerts)
         try { onCountChange?.(alerts.length) } catch {}
      } catch (e: any) {
        if (!mounted) return
        setError(e?.message ?? "Failed to load alerts")
      } finally {
        if (!mounted) return
        setLoading(false)
      }
    })()
    return () => { mounted = false }
  }, [open, fieldId, JSON.stringify(selectedWellIds)])

  const severity = (age: number | null) => {
    if (age == null) return <Badge variant="destructive">never</Badge>
    if (age > 168) return <Badge variant="destructive">{"> 7d"}</Badge>
    if (age > 72)  return <Badge variant="secondary">3–7d</Badge>
    return <Badge variant="outline">48–72h</Badge>
  }
    React.useEffect(() => {
        try { onCountChange?.(rows.length) } catch {}
      }, [rows.length])
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[420px] sm:w-[480px]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            Alerts — missing field data (&gt;48h)
          </SheetTitle>
          <SheetDescription>
            Scope: ribbon field/well filters. Status ignored.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4">
          {loading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking wells…
            </div>
          )}
          {error && <div className="text-sm text-destructive">{error}</div>}

          {!loading && !error && (
            rows.length === 0 ? (
              <div className="text-sm text-muted-foreground">All good in the last 48h 🎉</div>
            ) : (
              <ScrollArea className="h-[70vh]">
                <ul className="space-y-2 pr-2">
                  {rows.map(r => (
                    <li key={r.wellId} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between">
                        <div className="font-medium">{r.name}</div>
                        {severity(r.ageHours)}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Last measurement: {r.lastAt ? new Date(r.lastAt).toLocaleString() : "—"}
                      </div>
                      <div className="mt-2 flex gap-2">
                        <Button variant="outline" size="sm" asChild>
                          <a href={`/wells/${r.wellId}`}><ExternalLink className="mr-1 h-3 w-3" /> Open well</a>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <a href={`/measurements?wellId=${r.wellId}`}><ExternalLink className="mr-1 h-3 w-3" /> field data</a>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </ScrollArea>
            )
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
