import * as React from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ChartContainer, ChartLegend, ChartLegendItem, ChartTooltip } from "@/components/ui/chart"
 import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Label } from "recharts"
 import { getLastDaySeries } from "@/services/measurement"
import { getWellsGeoJson } from "@/services/well"

const TZ = "Africa/Tunis"
const BBL_PER_M3 = 6.28981

type Props = { fieldId: string | "all"; statuses: string[]; wellIds: string[] }
type HourRow = { hour: string; oil_m3: number; gas_sm3: number }

function toBackendDateTime(d: Date, hhmm: string): string {
  const dd = new Date(d)
  const [hh, mm] = hhmm.split(":").map(n => parseInt(n || "0", 10))
  dd.setHours(hh, mm || 0, 0, 0)
  const M = dd.getMonth() + 1, D = dd.getDate(), Y = dd.getFullYear()
  const h24 = dd.getHours(), am = h24 < 12, h12 = h24 % 12 === 0 ? 12 : h24 % 12
  const mm2 = String(dd.getMinutes()).padStart(2, "0")
  return `${M}/${D}/${Y} ${h12}:${mm2}:00 ${am ? "AM" : "PM"}`
}
function calendarWindowStr(baseDay: Date) {
  const start = new Date(baseDay); start.setHours(0, 0, 0, 0)
  const end = new Date(baseDay);   end.setHours(23, 59, 0, 0)
  return { from: toBackendDateTime(start, "00:00"), to: toBackendDateTime(end, "23:59") }
}
function yyyymmdd(d: Date) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}
function tunisHour(iso: string): number {
  // 0..23 hour in Africa/Tunis, no dayjs
  const s = new Date(iso).toLocaleString("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false })
  return parseInt(s, 10)
}

export default function ProdBarChart({ fieldId, statuses, wellIds }: Props) {
  const [loading, setLoading] = React.useState(true)
   const [unit, setUnit] = React.useState<"m3" | "bbl">("m3")
   const [metric, setMetric] = React.useState<"oil" | "gas">("oil")
   const [lookback, setLookback] = React.useState<7|15|30>(7)     // NEW
   const [dayLabel, setDayLabel] = React.useState<string | null>(null)
   const [wellName, setWellName] = React.useState<string | null>(null) // NEW
   const [rows, setRows] = React.useState<HourRow[]>([])

  React.useEffect(() => {
    let mounted = true
    ;(async () => {
      setLoading(true)
           const singleWellId = (wellIds.length === 1 ? wellIds[0] : undefined)
           const params: any = { lookbackDays: lookback }
           if (singleWellId) params.wellId = singleWellId
           else if (fieldId !== "all") params.fieldId = fieldId
      
           const series = await getLastDaySeries(params)
           if (!mounted) return
           if (!series?.day) {
             setRows([]); setDayLabel(null); setWellName(null); setLoading(false); return
           }
      
           // map API payload to chart rows
           const buckets: HourRow[] = Array.from({ length: 24 }, (_, h) => ({
             hour: String(h).padStart(2, "0"),
             oil_m3: Number(series.points[h]?.oil_rate ?? 0),
             gas_sm3: Number(series.points[h]?.gas_rate_Sm3 ?? 0),
           }))
           setRows(buckets)
           setDayLabel(series.day)            // bold in header
           setWellName(series.wellName ?? "") // show chip

      setLoading(false)
    })()
    return () => { mounted = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fieldId, JSON.stringify(wellIds), lookback])

  const oilLabel = unit === "m3" ? "Oil (m³/h)" : "Oil (bbl/h)"
  const gasLabel = "Gas (Sm³/h)"
  const data = rows.map(r => ({
    hour: r.hour,
    value: metric === "oil" ? (unit === "m3" ? r.oil_m3 : r.oil_m3 * BBL_PER_M3) : r.gas_sm3
  }))
  const yLabel = metric === "oil" ? oilLabel : gasLabel

  return (
    <Card className="min-h-[340px]">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
          <CardTitle className="text-base">  Hourly production — last calendar day with field data </CardTitle>
           <CardDescription>
               {dayLabel ? <span><strong>{dayLabel}</strong> • 00:00 → 23:59 (Africa/Tunis)</span>
                            : `No data in the last ${lookback} days`}
                               {wellName ? <span className="ml-2">• Well: <strong>{wellName}</strong></span> : null}
            </CardDescription>

          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{metric === "oil" ? (unit === "m3" ? "m³/h" : "bbl/h") : "Sm³/h"}</Badge>
            <div className="hidden sm:flex items-center gap-2">
              <Button size="sm" variant={metric === "oil" ? "default" : "outline"} onClick={() => setMetric("oil")}>Oil</Button>
              <Button size="sm" variant={metric === "gas" ? "default" : "outline"} onClick={() => setMetric("gas")}>Gas</Button>
              {metric === "oil" && (
                <Button size="sm" variant="outline" onClick={() => setUnit(u => u === "m3" ? "bbl" : "m3")}>
                  {unit === "m3" ? "Show bbl/h" : "Show m³/h"}
                </Button>
              )}
                   {/* Lookback: 7 / 15 / 30 */}
                       <div className="ml-2 inline-flex rounded-md border">
                           {[7,15,30].map(v => (
                           <Button key={v} size="sm"
                            variant={lookback === v ? "default" : "ghost"}
                            onClick={() => setLookback(v as 7|15|30)}>
                            {v}d
                          </Button>
                         ))}
                        </div>

            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-6 w-80" />
            <Skeleton className="h-6 w-64" />
          </div>
        ) : (!dayLabel || data.every(d => (d.value || 0) === 0)) ? (
          <div className="text-sm text-muted-foreground">{`No hourly measurements found for the last ${lookback} days.`}</div>
        ) : (
          <ChartContainer
            config={{
              value: { label: yLabel, color: metric === "oil" ? "var(--chart-oil)" : "var(--chart-gas)" },
            }}
          >
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart  data={data} margin={{ left: 8, right: 8, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={0}>
                    <Label value="Hour (local)" position="insideBottom" offset={-6} />
                  </XAxis>
                  <YAxis tick={{ fontSize: 10 }} allowDecimals label={{ value: yLabel, angle: -90, position: "insideLeft" }} />
                  <Tooltip content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null
                    const v = Number(payload[0].value ?? 0).toFixed(3)
                    return <ChartTooltip title={`${dayLabel ?? ""} ${label}:00`} entries={[{ name: yLabel, value: v, colorVar: "value" }]} />
                  }} />
                      <Line type="monotone" dataKey="value" stroke="var(--color-value)" strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                 </LineChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend>
              <ChartLegendItem colorVar="value" label={yLabel} />
            </ChartLegend>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
