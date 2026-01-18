import * as React from "react"
import { useEffect, useMemo, useState } from "react"
import { getMonthlyProduction, getMonthlyProductionByField, type MonthlyRecord } from "@/services/production"
import { ChartContainer, ChartLegend, ChartLegendItem, ChartTooltip } from "@/components/ui/chart"
import { ResponsiveContainer, BarChart, Bar, ComposedChart, XAxis, YAxis, CartesianGrid, Tooltip, Label, Line } from "recharts"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { getForecastMonthlyByWell, getForecastMonthlyByField, createForecastJob, type ForecastMonthlyRow, getForecastJobStatus } from "@/services/forecast"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import { toJpeg } from "html-to-image"

type Scope = "well" | "field"

type Props = { wellId?: string; fieldId?: string; from: string; to: string; variant?: Scope }

type OilUnit = "m3" | "bbl"
type Engine = "SAGEMAKER" | "STUB"
type Mode = "stacked-gas-right" | "multiple" | "oil" | "water" | "gas"

const BBL_PER_M3 = 6.28981077

type MonthlyChartRow = {
  monthISO: string
  month: string
  oil: number
  water: number
  gas: number
  days?: number
  hours?: number
  forecast_oil?: number
  forecast_water?: number
  forecast_gas?: number
}

export default function MonthlyView({ wellId, fieldId, from, to, variant = "well" }: Props) {
  const [unit, setUnit] = useState<OilUnit>("m3")
  const [mode, setMode] = useState<Mode>("stacked-gas-right")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(12) // default: 1 year
  const [rows, setRows] = useState<MonthlyRecord[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chartRef = React.useRef<HTMLDivElement>(null)

  const [showForecast, setShowForecast] = useState(false)
  const [horizon, setHorizon] = useState<7 | 30 | 90 | 180 | 365>(30)
  const [forecast, setForecast] = useState<ForecastMonthlyRow[]>([])
  const [running, setRunning] = useState(false)
  const [serverAnchorStart, setServerAnchorStart] = useState<Date | null>(null)
  const [serverHorizonEnd, setServerHorizonEnd] = useState<Date | null>(null)
  const [engine, setEngine] = useState<Engine>("SAGEMAKER")
  const [runId, setRunId] = useState<string | null>(null)
  const [runStatus, setRunStatus] = useState<'idle' | 'submitting' | 'running' | 'completed' | 'failed'>('idle')
  const [statusMsg, setStatusMsg] = useState<string>('')
  const [elapsedSec, setElapsedSec] = useState(0)
  const pollRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const startedAtRef = React.useRef<number | undefined>()


  function toYMD(d: Date) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0")
    return `${y}-${m}-${day}`
  }

  function ymFirst(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1) }

  function ymLast(d: Date) { return new Date(d.getFullYear(), d.getMonth() + 1, 0) } // last day

  function addMonths(d: Date, m: number) {
    const x = new Date(d.getFullYear(), d.getMonth() + m, 1); return x
  }



  function stopPolling() { if (pollRef.current) { clearTimeout(pollRef.current); pollRef.current = null } }
  function nextIntervalMs(attempt: number) {
    if (attempt === 0) return 30_000
    if (attempt === 1) return 60_000
    if (attempt <= 5) return 120_000
    return 210_000
  }
  async function detectIngestion(): Promise<boolean> {
    const months = Math.max(1, Math.ceil(horizon / 30))
    const uiFromMonth = ymFirst(new Date(from))
    const uiToMonth = ymFirst(new Date(to))
    const uiToPlusH = addMonths(uiToMonth, months - 1)
    const fallBackFrom = uiFromMonth
    const fallBackTo = ymLast(uiToPlusH)
    const useFrom = serverAnchorStart ? ymFirst(serverAnchorStart) : fallBackFrom
    const useTo = serverHorizonEnd ? ymLast(serverHorizonEnd) : fallBackTo
    const futureFrom = toYMD(useFrom)
    const futureTo = toYMD(useTo)
    try {
      if (variant === "field") {
        const { data } = await getForecastMonthlyByField({ fieldId: fieldId!, from: futureFrom, to: futureTo, latest: true, mode: engine })
        if (Array.isArray(data) && data.length > 0) { setForecast(data); return true }
      } else {
        const { data } = await getForecastMonthlyByWell({ wellId: wellId!, from: futureFrom, to: futureTo, latest: true, mode: engine })
        if (Array.isArray(data) && data.length > 0) { setForecast(data); return true }
      }
    } catch { }
    return false
  }
  async function pollStatusAndResults() {
    let attempt = 0
    startedAtRef.current = Date.now()
    setElapsedSec(0)
    const tick = async () => {
      if (startedAtRef.current) setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000))
      if (runId) {
        const st = await getForecastJobStatus(runId)
        if (st) {
          if (st.smStatus === 'Failed' || st.smStatus === 'Stopped') {
            setRunStatus('failed'); setStatusMsg(st.failureReason || 'Job failed'); stopPolling(); return
          }
          if (st.smStatus === 'Completed') {
            setRunStatus('running'); setStatusMsg('Ingesting…')
            const done = await detectIngestion()
            if (done) { setRunStatus('completed'); setStatusMsg('Completed'); stopPolling(); return }
          } else {
            setRunStatus('running'); setStatusMsg('Running in SageMaker…')
          }
        }
      }
      const done = await detectIngestion()
      if (done) { setRunStatus('completed'); setStatusMsg('Completed'); stopPolling(); return }
      const wait = nextIntervalMs(attempt++)
      pollRef.current = setTimeout(tick, wait)
    }
    stopPolling()
    pollRef.current = setTimeout(tick, 30_000)
  }
  React.useEffect(() => () => stopPolling(), [])





  // Auto-fit to <=12 months
  useEffect(() => {
    const d1 = new Date(from)
    const d2 = new Date(to)
    const monthDiff = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth()) + 1
    if (monthDiff > 0 && monthDiff <= 12) {
      setPageSize(monthDiff)
      setPage(1)
    }
  }, [from, to])

  useEffect(() => {
    let mounted = true
    setLoading(true); setError(null)
    const run = variant === "field" ? getMonthlyProductionByField({ fieldId: fieldId!, from, to, page, pageSize }) : getMonthlyProduction({ wellId: wellId!, from, to, page, pageSize })

    run.then(({ data, total }) => { if (mounted) { setRows(data); setTotal(total) } })
      .catch(e => { if (mounted) setError(e?.response?.data?.error || e?.message || "Failed to load") })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [variant, wellId, fieldId, from, to, page, pageSize])


  useEffect(() => {
    let mounted = true
    if (!showForecast) { setForecast([]); return }
    const months = Math.max(1, Math.ceil(horizon / 30))
    const uiFromMonth = ymFirst(new Date(from))
    const uiToMonth = ymFirst(new Date(to))
    const uiToPlusH = addMonths(uiToMonth, months - 1)
    const fallBackFrom = uiFromMonth
    const fallBackTo = ymLast(uiToPlusH)

    const useFrom = serverAnchorStart ? ymFirst(serverAnchorStart) : fallBackFrom
    const useTo = serverHorizonEnd ? ymLast(serverHorizonEnd) : fallBackTo
    const futureFrom = toYMD(useFrom)
    const futureTo = toYMD(useTo)

    const run = variant === "field"
      ? getForecastMonthlyByField({ fieldId: fieldId!, from: futureFrom, to: futureTo, latest: true, mode: engine })
      : getForecastMonthlyByWell({ wellId: wellId!, from: futureFrom, to: futureTo, latest: true, mode: engine })
    run.then(({ data }) => { if (mounted) setForecast(data) }).catch(() => { if (mounted) setForecast([]) })
    return () => { mounted = false }
  }, [showForecast, variant, wellId, fieldId, from, to, horizon, engine, serverAnchorStart, serverHorizonEnd])


  const oilLabel = unit === "m3" ? "Oil (m³)" : "Oil (bbl)"
  const waterLabel = unit === "m3" ? "Water (m³)" : "Water (bbl)"
  const xLabel = "Date"
  const gasLabel = "Gas (Sm³/h)"
  const liquidsLabel = unit === "m3" ? "Oil & Water (m³)" : "Oil & Water (bbl)"


  const data = useMemo<MonthlyChartRow[]>(() => rows.map(r => {
    const oil_m3 = Number(r.oil_m3 ?? 0)
    const oil_bbl = Number(r.oil_bbl ?? (oil_m3 * BBL_PER_M3))
    const water_m3 = Number(r.water_m3 ?? 0)
    const water_disp = unit === "m3" ? water_m3 : Number((water_m3 * BBL_PER_M3).toFixed(3))
    const oil_disp = unit === "m3" ? oil_m3 : Number(oil_bbl.toFixed(3))
    return {
      monthISO: r.month_start,
      month: new Date(r.month_start).toLocaleDateString(undefined, { timeZone: "Africa/Tunis", year: "2-digit", month: "2-digit" }),
      oil: oil_disp,
      water: water_disp,
      gas: Number(r.gas_avg_sm3ph ?? 0),
      days: r.days_present,
      hours: r.hours_present,
    }
  }), [rows, unit])

  const combined = useMemo<MonthlyChartRow[]>(() => {
    const monthKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit' })
    // production keyed by Africa/Tunis YYYY-MM (matches BE)
    const map = new Map(data.map(d => [monthKey(d.monthISO), d]))
    for (const f of forecast) {
      const key = f.month
      const prev = map.get(key) ?? {
        monthISO: key + "-01",
        month: new Date(key + "-01").toLocaleDateString(undefined, { timeZone: "Africa/Tunis", year: "2-digit", month: "2-digit" }),
        oil: 0, water: 0, gas: 0, days: 0, hours: 0
      } as MonthlyChartRow
      const oilBbl = Number(f.oil ?? 0)
      const waterM3 = Number(f.water ?? 0)

      map.set(key, {
        ...prev,
        forecast_oil: unit === "bbl" ? oilBbl : oilBbl / BBL_PER_M3,
        forecast_water: unit === "bbl" ? waterM3 * BBL_PER_M3 : waterM3,
        forecast_gas: Number(f.gas ?? 0),
      })
    }
    return Array.from(map.keys()).sort().map(k => map.get(k)!)
  }, [data, forecast, unit])


  async function runForecastNow() {
    setRunning(true)
    try {
      setRunStatus('submitting')
      setStatusMsg('Submitting…')
  
      const job = await createForecastJob(
        variant === "field"
          ? {
              fieldId: fieldId!,
              horizonDays: horizon,
              mode: engine.toLowerCase() as "stub" | "sagemaker",
            }
          : {
              wellIds: [wellId!],
              horizonDays: horizon,
              mode: engine.toLowerCase() as "stub" | "sagemaker",
            }
      )
  
      // Reflect effective horizon from backend
      if (job?.horizonDays) {
        setHorizon(job.horizonDays as 7 | 30 | 90 | 180 | 365)
      }
  
      if (job?.anchorStart) setServerAnchorStart(new Date(job.anchorStart))
      if (job?.horizonEnd) setServerHorizonEnd(new Date(job.horizonEnd))
  
      const rid = String((job as any)?.runId ?? '')
      if (rid) {
        setRunId(rid)
        setRunStatus('running')
        setStatusMsg(
          job?.horizonDays
            ? `Running in SageMaker… (H=${job.horizonDays} days)`
            : 'Running in SageMaker…'
        )
        pollStatusAndResults()
      } else {
        setRunStatus('failed')
        setStatusMsg('No runId returned')
      }
    } catch (e: any) {
      const msg =
        e?.response?.data?.error ||
        e?.message ||
        'Failed to start forecast'
      setRunStatus('failed')
      setStatusMsg(msg)
    } finally {
      setRunning(false)
    }
  }
  


  const exportCsv = () => {
    const header = ["Month", oilLabel, waterLabel, "Gas avg (Sm³/h)", "Days present", "Hours present"]
    const lines = data.map(r => [
      new Date(r.monthISO).toISOString().slice(0, 7),
      r.oil, r.water, r.gas, r.days, r.hours
    ].join(","))
    const blob = new Blob([header.join(",") + "\n" + lines.join("\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob); const a = document.createElement("a")
    const id = variant === "field" ? fieldId : wellId
    a.href = url; a.download = `monthly_${variant}_${id}_${from}_${to}_${unit}.csv`; a.click(); URL.revokeObjectURL(url)
  }

  const exportJpeg = async () => {
    if (!chartRef.current) return
    const dataUrl = await toJpeg(chartRef.current, { quality: 0.95, backgroundColor: "#fff" })
    const a = document.createElement("a")
    a.href = dataUrl
    const id = variant === "field" ? fieldId : wellId
    a.download = `monthly_${variant}_${id}_${from}_${to}_${unit}.jpg`
    a.click()
  }

  return (
    <div className="flex flex-col gap-6">
    {/* Row 1 — forecast controls + status (mirrors Daily) */}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        {/* Engine */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Engine</span>
          <Select value={engine} onValueChange={v => setEngine(v as Engine)}>
            <SelectTrigger className="h-9 w-[200 px]"><SelectValue placeholder="SageMaker" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="SAGEMAKER">SageMaker (accurate)</SelectItem>
              <SelectItem value="STUB">Moving Average  (fast)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {/* Horizon */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Horizon</span>
          <Select value={String(horizon)} onValueChange={v => setHorizon(Number(v) as any)}>
            <SelectTrigger className="h-9 w-[110px]"><SelectValue placeholder="30" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7</SelectItem>
              <SelectItem value="30">30</SelectItem>
              <SelectItem value="90">90</SelectItem>
              <SelectItem value="180">180</SelectItem>
              <SelectItem value="365">365</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {/* Show + Refresh */}
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={showForecast} onCheckedChange={v => setShowForecast(!!v)} />
          Show forecast & extend
        </label>
        <Button size="sm" variant="outline" disabled={running} onClick={runForecastNow}>
          {running ? "Running…" : "Refresh forecast"}
        </Button>
        {/* Status pill */}
        <span className={
          "px-2 py-1 rounded text-sm " + (
            runStatus === 'completed' ? "bg-green-100 text-green-700" :
            runStatus === 'failed' ? "bg-red-100 text-red-700" :
            runStatus === 'running' ? "bg-amber-100 text-amber-700" :
            runStatus === 'submitting' ? "bg-sky-100 text-sky-700" :
            "bg-slate-100 text-slate-700"
          )
        }>
          {statusMsg || (runStatus === 'idle' ? "Idle" : runStatus)}
          {runStatus !== 'idle' && <span className="ml-2 tabular-nums">
            {String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:{String(elapsedSec % 60).padStart(2, '0')}
          </span>}
        </span>
      </div>
    </div>

    {/* Row 2 — units / months per page / exports (mirrors Daily) */}
    <div className="flex flex-wrap items-center justify-between gap-3">
      {/* Unit toggle */}
      <div className="flex items-center gap-2">
        <Button size="sm" variant={unit === "m3" ? "default" : "outline"} onClick={() => setUnit("m3")}>Oil m³</Button>
        <Button size="sm" variant={unit === "bbl" ? "default" : "outline"} onClick={() => setUnit("bbl")}>Oil bbl</Button>
      </div>
      {/* Months-per-page */}
      <div className="flex items-center gap-2">
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={pageSize}
          onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
          title="Months per page"
        >
          <option value={12}>1 year (12 months)</option>
          <option value={24}>2 years (24 months)</option>
          <option value={60}>5 years (60 months)</option>
          <option value={120}>10 years (120 months)</option>
        </select>
      </div>
      {/* Exports */}
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={exportCsv}>Export CSV</Button>
        <Button size="sm" variant="outline" onClick={exportJpeg}>Export JPEG</Button>
      </div>
    </div>

      {/* Chart modes (same as Daily) */}
      <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
        <TabsList className="grid w-full max-w-[680px] grid-cols-5 rounded-md border bg-transparent">
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="stacked-gas-right">Stacked + Gas Right</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="multiple">Multiple</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="oil">Oil</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="water">Water</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="gas">Gas</TabsTrigger>
        </TabsList>

        {/* Stacked Oil/Water (left) + Gas as BAR (right axis) */}
        <TabsContent value="stacked-gas-right" className="mt-4">
          <ChartContainer
            config={{
              oil: { label: oilLabel, color: "var(--chart-oil)" },
              water: { label: waterLabel, color: "var(--chart-water)" },
              gas: { label: "Gas (Sm³/h)", color: "var(--chart-gas)" },
            }}
          >
            <div className="h-[340px] w-full" ref={chartRef}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={combined} margin={{ left: 8, right: 8, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} interval="preserveStartEnd" >
                    <Label value={xLabel} position="insideBottom" offset={-6} />
                  </XAxis>
                  <YAxis yAxisId="left" tick={{ fontSize: 12 }} label={{ value: liquidsLabel, angle: -90, position: "insideLeft" }} />
                  <YAxis yAxisId="right" tick={{ fontSize: 12 }} orientation="right" label={{ value: gasLabel, angle: -90, position: "insideRight" }} />
                  <Tooltip content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null
                    const pick = (k: string) => payload.find(p => p.dataKey === k)?.value
                    const o = Number(pick("forecast_oil") ?? pick("oil")).toFixed(3)
                    const w = Number(pick("forecast_water") ?? pick("water")).toFixed(3)
                    const g = Number(pick("forecast_gas") ?? pick("gas")).toFixed(3)
                    return (
                      <ChartTooltip
                        title={label || ""}
                        entries={[
                          { name: oilLabel, value: String(o ?? 0), colorVar: "oil" },
                          { name: waterLabel, value: String(w ?? 0), colorVar: "water" },
                          { name: "Gas (Sm³/h)", value: String(g ?? 0), colorVar: "gas" },
                        ]}
                      />
                    )
                  }} />
                  <Bar yAxisId="left" dataKey="oil" stackId="liquids" fill="var(--color-oil)" radius={[4, 4, 0, 0]} barSize={14} />
                  <Bar yAxisId="left" dataKey="water" stackId="liquids" fill="var(--color-water)" radius={[4, 4, 0, 0]} barSize={14} />
                  <Bar yAxisId="right" dataKey="gas" fill="var(--color-gas)" radius={[4, 4, 0, 0]} barSize={14} />
                  {showForecast && (
                    <>
                      <Line dataKey="forecast_oil" yAxisId="left" stroke="var(--color-oil)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                      <Line dataKey="forecast_water" yAxisId="left" stroke="var(--color-water)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                      <Line dataKey="forecast_gas" yAxisId="right" stroke="var(--color-gas)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                    </>
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend>
              <ChartLegendItem colorVar="oil" label={oilLabel} />
              <ChartLegendItem colorVar="water" label={waterLabel} />
              <ChartLegendItem colorVar="gas" label="Gas (Sm³/h)" />
            </ChartLegend>
          </ChartContainer>
        </TabsContent>

        {/* Multiple side-by-side bars WITH dual axes (liquids left, gas right) */}
        <TabsContent value="multiple" className="mt-4">
          <ChartContainer
            config={{
              oil: { label: oilLabel, color: "var(--chart-oil)" },
              water: { label: waterLabel, color: "var(--chart-water)" },
              gas: { label: "Gas (Sm³/h)", color: "var(--chart-gas)" },
            }}
          >
            <div className="h-[340px] w-full" ref={chartRef}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={combined} margin={{ left: 8, right: 8, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} interval="preserveStartEnd" >
                    <Label value={xLabel} position="insideBottom" offset={-6} />
                  </XAxis>
                  <YAxis yAxisId="left" tick={{ fontSize: 12 }} label={{ value: liquidsLabel, angle: -90, position: "insideLeft" }} />
                  <YAxis yAxisId="right" tick={{ fontSize: 12 }} orientation="right" label={{ value: gasLabel, angle: -90, position: "insideRight" }} />
                  <Tooltip content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null
                    const pick = (k: string) => payload.find(p => p.dataKey === k)?.value
                    const o = Number(pick("forecast_oil") ?? pick("oil")).toFixed(3)
                    const w = Number(pick("forecast_water") ?? pick("water")).toFixed(3)
                    const g = Number(pick("forecast_gas") ?? pick("gas")).toFixed(3)
                    return (
                      <ChartTooltip
                        title={label || ""}
                        entries={[
                          { name: oilLabel, value: String(o ?? 0), colorVar: "oil" },
                          { name: waterLabel, value: String(w ?? 0), colorVar: "water" },
                          { name: "Gas (Sm³/h)", value: String(g ?? 0), colorVar: "gas" },
                        ]}
                      />
                    )
                  }} />
                  <Bar yAxisId="left" dataKey="oil" fill="var(--color-oil)" barSize={14} />
                  <Bar yAxisId="left" dataKey="water" fill="var(--color-water)" barSize={14} />
                  <Bar yAxisId="right" dataKey="gas" fill="var(--color-gas)" barSize={14} />
                  {showForecast && (
                    <>
                      <Line dataKey="forecast_oil" yAxisId="left" stroke="var(--color-oil)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                      <Line dataKey="forecast_water" yAxisId="left" stroke="var(--color-water)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                      <Line dataKey="forecast_gas" yAxisId="right" stroke="var(--color-gas)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                    </>
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend>
              <ChartLegendItem colorVar="oil" label={oilLabel} />
              <ChartLegendItem colorVar="water" label={waterLabel} />
              <ChartLegendItem colorVar="gas" label="Gas (Sm³/h)" />
            </ChartLegend>
          </ChartContainer>
        </TabsContent>

        {/* Single-series bars (oil / water / gas) */}
        {(["oil", "water", "gas"] as const).map(series => (
          <TabsContent key={series} value={series} className="mt-4">
            <ChartContainer
              config={{
                [series]: {
                  label: series === "oil" ? oilLabel : series === "water" ? waterLabel : "Gas (Sm³/h)",
                  color: `var(--chart-${series})`,
                },
              }}
            >
              <div className="h-[340px] w-full" ref={chartRef}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={combined} margin={{ left: 8, right: 8, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} interval="preserveStartEnd" >
                      <Label value={xLabel} position="insideBottom" offset={-6} />
                    </XAxis>
                    <YAxis tick={{ fontSize: 12 }} label={{
                      value: series === "oil" ? oilLabel : series === "water" ? waterLabel : gasLabel,
                      angle: -90,
                      position: "insideLeft"
                    }} />

                    <Tooltip content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null
                      const pref = payload.find(p => p.dataKey === `forecast_${series}`) || payload.find(p => p.dataKey === series)
                      const v = Number(pref?.value ?? 0).toFixed(3)
                      return (
                        <ChartTooltip
                          title={label || ""}
                          entries={[{
                            name: series === "oil" ? oilLabel : series === "water" ? waterLabel : "Gas (Sm³/h)",
                            value: String(v ?? 0),
                            colorVar: series
                          }]}
                        />
                      )
                    }} />
                    <Bar dataKey={series} fill={`var(--color-${series})`} radius={[4, 4, 0, 0]} barSize={14} />
                    {showForecast && (
                      <Bar dataKey={`forecast_${series}`} fill={`var(--color-${series})`} fillOpacity={0.45} barSize={10} />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ChartLegend>
                <ChartLegendItem
                  colorVar={series}
                  label={series === "oil" ? oilLabel : series === "water" ? waterLabel : "Gas (Sm³/h)"}
                />
              </ChartLegend>
            </ChartContainer>
          </TabsContent>
        ))}
      </Tabs>

      {/* Table */}
      <Card className="overflow-hidden">
        <div className="max-w-full overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                <TableHead className="text-sidebar-foreground">Month</TableHead>
                <TableHead className="text-sidebar-foreground">{oilLabel}</TableHead>
                <TableHead className="text-sidebar-foreground">{waterLabel}</TableHead>
                <TableHead className="text-sidebar-foreground">Gas avg (Sm³/h)</TableHead>
                <TableHead className="text-right text-sidebar-foreground">Days</TableHead>
                <TableHead className="text-right text-sidebar-foreground">Hours</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={6}>Loading…</TableCell></TableRow>}
              {error && !loading && <TableRow><TableCell colSpan={6} className="text-destructive">{error}</TableCell></TableRow>}
              {!loading && !error && rows.length === 0 && <TableRow><TableCell colSpan={6}>No data in this range.</TableCell></TableRow>}
              {!loading && !error && rows.map(r => {
                const m = new Date(r.month_start).toLocaleDateString(undefined, { timeZone: "Africa/Tunis", year: "numeric", month: "short" })
                const oil = unit === "m3" ? r.oil_m3 : (r.oil_bbl ?? (r.oil_m3 * BBL_PER_M3))
                const water = unit === "m3" ? r.water_m3 : Number((r.water_m3 * BBL_PER_M3).toFixed(3))
                return (
                  <TableRow key={r.month_start}>
                    <TableCell className="whitespace-nowrap">{m}</TableCell>
                    <TableCell className="tabular-nums">{oil.toFixed(3)}</TableCell>
                    <TableCell className="tabular-nums">{water.toFixed(3)}</TableCell>
                    <TableCell className="tabular-nums">{r.gas_avg_sm3ph.toFixed(3)}</TableCell>
                    <TableCell className="tabular-nums text-right">{r.days_present}</TableCell>
                    <TableCell className="tabular-nums text-right">{r.hours_present}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between p-3">
          <span className="text-sm text-muted-foreground">Total months: {total}{variant === "field" ? " (field sum)" : ""}</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Button>
            <span className="text-sm">Page {page}</span>
            <Button size="sm" variant="outline" disabled={page * pageSize >= total} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
