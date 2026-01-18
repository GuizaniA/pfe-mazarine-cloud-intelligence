import * as React from "react"
import { useEffect, useMemo, useState } from "react"
import { getDailyProduction, type DailyRecord } from "@/services/production"
import { getForecastDaily, createForecastJob, type ForecastDailyRow, getForecastJobStatus } from "@/services/forecast"
import { ChartContainer, ChartLegend, ChartLegendItem, ChartTooltip } from "@/components/ui/chart"
import { ResponsiveContainer, BarChart, Bar, ComposedChart, XAxis, YAxis, CartesianGrid, Tooltip, Label, Line } from "recharts"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "@/components/ui/select"
import { toJpeg } from "html-to-image"

type Props = { wellId: string; from: string; to: string }
type OilUnit = "m3" | "bbl"
type Engine = "SAGEMAKER" | "STUB"
type Mode = "stacked-gas-right" | "multiple" | "oil" | "water" | "gas"

const BBL_PER_M3 = 6.28981077


type DailyChartRow = {
  dateISO: string
  date: string
  oil: number
  water: number
  gas: number
  hours: number
  // forecast fields
  forecast_oil?: number
  forecast_water?: number
  forecast_gas?: number
  band_lower?: number
  band_upper?: number
  oil_lower?: number
  oil_upper?: number
  water_lower?: number
  water_upper?: number
  gas_lower?: number
  gas_upper?: number
}

export default function DailyView({ wellId, from, to }: Props) {

  const [unit, setUnit] = useState<OilUnit>("m3")
  const [mode, setMode] = useState<Mode>("stacked-gas-right")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(30)
  const [rows, setRows] = useState<DailyRecord[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chartRef = React.useRef<HTMLDivElement>(null)

  //forecast states

  const [showForecast, setShowForecast] = useState(false)
  const [horizon, setHorizon] = useState<7 | 30 | 90 | 180 | 365>(30)
  const [forecast, setForecast] = useState<ForecastDailyRow[]>([])
  const [running, setRunning] = useState(false)
  const [engine, setEngine] = useState<Engine>("SAGEMAKER")
  const [runId, setRunId] = useState<string | null>(null)
  const [runStatus, setRunStatus] = useState<'idle' | 'submitting' | 'running' | 'completed' | 'failed'>('idle')
  const [statusMsg, setStatusMsg] = useState<string>('')
  const [elapsedSec, setElapsedSec] = useState(0)
  const [showBandOil, setShowBandOil] = useState(true)
  const [showBandGas, setShowBandGas] = useState(false)
  const [showBandWater, setShowBandWater] = useState(false)
  const pollRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const startedAtRef = React.useRef<number | undefined>()

  function toYMD(d: Date) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0"), day = String(d.getDate()).padStart(2, "0")
    return `${y}-${m}-${day}`
  }
  function addDays(d: Date, n: number) {
    const x = new Date(d); x.setDate(x.getDate() + n); return x
  }
  function ymdAfricaTunis(iso: string) {
    return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Tunis' })
  }


  function stopPolling() {
    if (pollRef.current) { clearTimeout(pollRef.current); pollRef.current = null }
  }
  function nextIntervalMs(attempt: number) {
    if (attempt === 0) return 30_000
    if (attempt === 1) return 60_000
    if (attempt <= 5) return 120_000
    return 210_000
  }
  async function detectIngestion(): Promise<boolean> {
    // we just re-use your normal loader but with latest=true and horizon-extended window
    const extendedTo = toYMD(addDays(new Date(to), horizon))
    try {
      const { data } = await getForecastDaily({ wellId, from, to: extendedTo, latest: true, mode: engine })
      if (Array.isArray(data) && data.length > 0) {
        setForecast(data)
        return true
      }
    } catch {/* ignore */ }
    return false
  }
  async function pollStatusAndResults() {
    let attempt = 0
    startedAtRef.current = Date.now()
    setElapsedSec(0)
    const tick = async () => {
      // elapsed
      if (startedAtRef.current) setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000))
      // status first (if BE endpoint reachable)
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
      // fallback: detect ingestion via results polling only
      const done = await detectIngestion()
      if (done) { setRunStatus('completed'); setStatusMsg('Completed'); stopPolling(); return }
      // schedule next
      const wait = nextIntervalMs(attempt++)
      pollRef.current = setTimeout(tick, wait)
    }
    stopPolling()
    pollRef.current = setTimeout(tick, 30_000)
  }
  React.useEffect(() => () => stopPolling(), [])


  // Auto-fit page size when range changes (<=366 days)
  useEffect(() => {
    const d1 = new Date(from)
    const d2 = new Date(to)
    const diffDays = Math.max(1, Math.round((+d2 - +d1) / 86400000) + 1)
    if (diffDays <= 366) {
      setPageSize(diffDays)
      setPage(1)
    }
  }, [from, to])

  useEffect(() => {
    let mounted = true
    setLoading(true); setError(null)
    getDailyProduction({ wellId, from, to, page, pageSize })
      .then(({ data, total }) => { if (mounted) { setRows(data); setTotal(total) } })
      .catch(e => { if (mounted) setError(e?.response?.data?.error || e?.message || "Failed to load") })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [wellId, from, to, page, pageSize])


  useEffect(() => {
    let mounted = true
    if (!showForecast) { setForecast([]); return }

    const extendedTo = toYMD(addDays(new Date(to), horizon))
    getForecastDaily({ wellId, from, to: extendedTo, latest: true, mode: engine })
      .then(({ data }) => setForecast(data || []))
      .catch(() => { if (mounted) setForecast([]) })
    return () => { mounted = false }
  }, [showForecast, wellId, from, to, horizon, engine])

  async function runForecastNow() {
    setRunning(true)
    try {
      setRunStatus('submitting')
      setStatusMsg('Submitting…')
  
      const job = await createForecastJob({
        wellIds: [wellId],
        horizonDays: horizon,
        mode: engine.toLowerCase() as "stub" | "sagemaker",
      })
  
      // If backend adjusted the horizon, reflect it in the UI
      if (job?.horizonDays) {
        setHorizon(job.horizonDays as 7 | 30 | 90 | 180 | 365)
      }
  
      const rid = String((job as any)?.runId ?? '')
      if (rid) {
        setRunId(rid)
        setRunStatus('running')
        setStatusMsg(
          job?.horizonDays
            ? `Running in SageMaker… (H=${job.horizonDays} days)`
            : 'Running in SageMaker…'
        )
        // kick off polling; ingestion will refresh forecast and stop the loop
        pollStatusAndResults()
      } else {
        setRunStatus('failed')
        setStatusMsg('No runId returned')
      }
    } catch (e: any) {
      // Show backend error (e.g. "Not enough history to forecast well X")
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

  const oilLabel = unit === "m3" ? "Oil (m³)" : "Oil (bbl)"
  const waterLabel = unit === "m3" ? "Water (m³)" : "Water (bbl)"
  const xLabel = "Date"
  const gasLabel = "Gas (Sm³/h)"
  const liquidsLabel = unit === "m3" ? "Oil & Water (m³)" : "Oil & Water (bbl)"

  // Map + unit conversion for display (oil uses BE bbl if present; water converted on FE)
  const base = useMemo<DailyChartRow[]>(() => rows.map(r => {

    const oil_m3 = Number(r.oil_volume ?? 0)
    const oil_bbl = Number(r.oil_volume_bbl ?? (oil_m3 * BBL_PER_M3))
    const water_m3 = Number(r.water_volume ?? 0)
    const water_disp = unit === "m3" ? water_m3 : Number((water_m3 * BBL_PER_M3).toFixed(3))
    const oil_disp = unit === "m3" ? oil_m3 : Number(oil_bbl.toFixed(3))
    return {
      dateISO: r.timestamp,
      date: new Date(r.timestamp).toLocaleDateString(undefined, { timeZone: "Africa/Tunis", year: "2-digit", month: "2-digit", day: "2-digit" }),
      oil: oil_disp,
      water: water_disp,
      gas: Number(r.gas_volume ?? 0),
      hours: r.hours_present ?? 0,
    }
  }), [rows, unit])


  const combined = useMemo(() => {

    const map = new Map<string, DailyChartRow>(base.map(d => [ymdAfricaTunis(d.dateISO), d]))
    const allKeys = new Set<string>([...map.keys()])
    for (const f of forecast) {
      const key = ymdAfricaTunis(f.forecast_date)
      allKeys.add(key)
      const prev: DailyChartRow = map.get(key) ?? {
        dateISO: key,
        date: new Date(key).toLocaleDateString(undefined, { timeZone: "Africa/Tunis", year: "2-digit", month: "2-digit", day: "2-digit" }),
        oil: 0, water: 0, gas: 0, hours: 0
      } as DailyChartRow
      // forecast point values (respect unit conversion)
      const oilF = unit === "bbl" ? Number(f.predicted_oil) : Number(f.predicted_oil) / BBL_PER_M3
      const waterF = unit === "bbl" ? Number(f.predicted_water) * BBL_PER_M3 : Number(f.predicted_water)
      const gasF = Number(f.predicted_gas)

      // bands per commodity
      // Oil band from lower_bound/upper_bound (which are oil bounds in bbl on BE)
      const oilLowerBbl = Number(f.lower_bound ?? 0)
      const oilUpperBbl = Number(f.upper_bound ?? 0)
      const oilLower = unit === "bbl" ? oilLowerBbl : oilLowerBbl / BBL_PER_M3
      const oilUpper = unit === "bbl" ? oilUpperBbl : oilUpperBbl / BBL_PER_M3

      // Gas (Sm³/h) — pass through
      const gasLower = f.gas_lower_bound == null ? undefined : Number(f.gas_lower_bound)
      const gasUpper = f.gas_upper_bound == null ? undefined : Number(f.gas_upper_bound)

      // Water band (stored in m³ on BE; convert if user toggles bbl)
      const waterLowerM3 = f.water_lower_bound == null ? undefined : Number(f.water_lower_bound)
      const waterUpperM3 = f.water_upper_bound == null ? undefined : Number(f.water_upper_bound)
      const waterLower = waterLowerM3 == null ? undefined : (unit === "bbl" ? waterLowerM3 * BBL_PER_M3 : waterLowerM3)
      const waterUpper = waterUpperM3 == null ? undefined : (unit === "bbl" ? waterUpperM3 * BBL_PER_M3 : waterUpperM3)

      map.set(key, {
        ...prev,
        forecast_oil: oilF,
        forecast_water: waterF,
        forecast_gas: gasF,
        oil_lower: oilLower,
        oil_upper: oilUpper,
        gas_lower: gasLower,
        gas_upper: gasUpper,
        water_lower: waterLower,
        water_upper: waterUpper,
      })
    }

    // sort by date asc
    return Array.from(allKeys).sort().map(k => map.get(k)!)
  }, [base, forecast, unit])



  const exportCsv = () => {
    const header = ["Date", oilLabel, waterLabel, "Gas (Sm³/h)"]
    const lines = base.map(r => [
      new Date(r.dateISO).toISOString().slice(0, 10),
      r.oil, r.water, r.gas
    ].join(","))
    const blob = new Blob([header.join(",") + "\n" + lines.join("\n")], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob); const a = document.createElement("a")
    a.href = url; a.download = `daily_${wellId}_${from}_${to}_${unit}_${mode}.csv`; a.click(); URL.revokeObjectURL(url)
  }

  const exportJpeg = async () => {
    if (!chartRef.current) return
    const dataUrl = await toJpeg(chartRef.current, { quality: 0.95, backgroundColor: "#fff" })
    const a = document.createElement("a")
    a.href = dataUrl
    a.download = `daily_${wellId}_${from}_${to}_${unit}_${mode}.jpg`
    a.click()
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Controls row */}
      {/* Row 1 — forecast controls + status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            {/* Engine selector */}
            <span className="text-sm text-muted-foreground">Engine</span>
            <Select value={engine} onValueChange={v => setEngine(v as Engine)}>
              <SelectTrigger className="h-9 w-[200px]"><SelectValue placeholder="SageMaker" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="SAGEMAKER">SageMaker (accurate)</SelectItem>
                <SelectItem value="STUB">Moving Average (fast)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Horizon</span>
            <Select value={String(horizon)} onValueChange={v => setHorizon(Number(v) as any)}>
              <SelectTrigger className="h-9 w-[110px]"><SelectValue placeholder="30" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="7">7</SelectItem><SelectItem value="30">30</SelectItem>
                <SelectItem value="90">90</SelectItem><SelectItem value="180">180</SelectItem>
                <SelectItem value="365">365</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={showForecast} onCheckedChange={v => setShowForecast(!!v)} />
            Show forecast & extend
          </label>
          <Button size="sm" variant="outline" disabled={running} onClick={runForecastNow}>
            {running ? "Running…" : "Refresh forecast"}
          </Button>
          {/* status pill */}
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

          <div className="flex items-center gap-3 ml-2">
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={showBandOil} onCheckedChange={v => setShowBandOil(!!v)} />
              Oil band
            </label>
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={showBandGas} onCheckedChange={v => setShowBandGas(!!v)} />
              Gas band
            </label>
            <label className="flex items-center gap-2 text-xs">
              <Checkbox checked={showBandWater} onCheckedChange={v => setShowBandWater(!!v)} />
              Water band
            </label>
          </div>
        </div>
      </div>


      {/* Row 2 — existing data/exports/unit controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="sm" variant={unit === "m3" ? "default" : "outline"} onClick={() => setUnit("m3")}>Oil m³</Button>
          <Button size="sm" variant={unit === "bbl" ? "default" : "outline"} onClick={() => setUnit("bbl")}>Oil bbl</Button>
        </div>

        <div className="flex items-center gap-2">
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={pageSize}
            onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
            title="Days per page"
          >
            <option value={30}>1 month</option>
            <option value={90}>3 months</option>
            <option value={180}>6 months</option>
            <option value={366}>1 year</option>
          </select>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={exportCsv}>Export CSV</Button>
          <Button size="sm" variant="outline" onClick={exportJpeg}>Export JPEG</Button>
        </div>

      </div>

      {/* Chart mode tabs */}
      <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
        <TabsList className="grid w-full max-w-[680px] grid-cols-5  rounded-md border bg-transparent">
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="stacked-gas-right">Stacked + Gas Right</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="multiple">Multiple</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="oil">Oil</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="water">Water</TabsTrigger>
          <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="gas">Gas</TabsTrigger>
        </TabsList>

        {/* Stacked Oil/Water (left) + Gas as bar (right axis) */}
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
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" >
                    <Label value={xLabel} position="insideBottom" offset={-6} />
                  </XAxis>
                  <YAxis yAxisId="left" tick={{ fontSize: 10 }} allowDecimals label={{ value: liquidsLabel, angle: -90, position: "insideLeft" }} />
                  <YAxis yAxisId="right" tick={{ fontSize: 10 }} orientation="right" allowDecimals label={{ value: gasLabel, angle: -90, position: "insideRight" }} />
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
                  {/* stacked bars (same unit via toggle) */}
                  <Bar yAxisId="left" dataKey="oil" stackId="liquids" fill="var(--color-oil)" radius={[4, 4, 0, 0]} barSize={12} />
                  <Bar yAxisId="left" dataKey="water" stackId="liquids" fill="var(--color-water)" radius={[4, 4, 0, 0]} barSize={12} />
                  {/* gas as bar on right */}
                  <Bar yAxisId="right" dataKey="gas" fill="var(--color-gas)" radius={[4, 4, 0, 0]} barSize={12} />
                  {showForecast && (<>
                    <Line dataKey="forecast_oil" yAxisId="left" stroke="var(--color-oil)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                    <Line dataKey="forecast_water" yAxisId="left" stroke="var(--color-water)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                    <Line dataKey="forecast_gas" yAxisId="right" stroke="var(--color-gas)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                  </>
                  )}
                  {showForecast && showBandOil && (
                    <>
                      <Line yAxisId="left" dataKey="oil_upper" stroke="var(--color-oil)" strokeOpacity={0.45} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      <Line yAxisId="left" dataKey="oil_lower" stroke="var(--color-oil)" strokeOpacity={0.45} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                    </>
                  )}
                  {showForecast && showBandWater && (
                    <>
                      <Line yAxisId="left" dataKey="water_upper" stroke="var(--color-water)" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      <Line yAxisId="left" dataKey="water_lower" stroke="var(--color-water)" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                    </>
                  )}
                  {showForecast && showBandGas && (
                    <>
                      <Line yAxisId="right" dataKey="gas_upper" stroke="var(--color-gas)" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      <Line yAxisId="right" dataKey="gas_lower" stroke="var(--color-gas)" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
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
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" >
                    <Label value={xLabel} position="insideBottom" offset={-6} />
                  </XAxis>
                  <YAxis yAxisId="left" tick={{ fontSize: 10 }} allowDecimals label={{ value: liquidsLabel, angle: -90, position: "insideLeft" }} />
                  <YAxis yAxisId="right" tick={{ fontSize: 10 }} orientation="right" allowDecimals label={{ value: gasLabel, angle: -90, position: "insideRight" }} />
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
                  <Bar yAxisId="left" dataKey="oil" fill="var(--color-oil)" barSize={12} />
                  <Bar yAxisId="left" dataKey="water" fill="var(--color-water)" barSize={12} />
                  <Bar yAxisId="right" dataKey="gas" fill="var(--color-gas)" barSize={12} />
                  {showForecast && (
                    <>
                      <Line dataKey="forecast_oil" yAxisId="left" stroke="var(--color-oil)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                      <Line dataKey="forecast_water" yAxisId="left" stroke="var(--color-water)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                      <Line dataKey="forecast_gas" yAxisId="right" stroke="var(--color-gas)" strokeDasharray="4 3" dot={false} isAnimationActive={false} />
                    </>
                  )}
                  {showForecast && showBandOil && (
                    <>
                      <Line yAxisId="left" dataKey="oil_upper" stroke="var(--color-oil)" strokeDasharray="1 0" strokeOpacity={0.45} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      <Line yAxisId="left" dataKey="oil_lower" stroke="var(--color-oil)" strokeDasharray="1 0" strokeOpacity={0.45} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                    </>
                  )}
                  {showForecast && showBandWater && (
                    <>
                      <Line yAxisId="left" dataKey="water_upper" stroke="var(--color-water)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      <Line yAxisId="left" dataKey="water_lower" stroke="var(--color-water)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                    </>
                  )}
                  {showForecast && showBandGas && (
                    <>
                      <Line yAxisId="right" dataKey="gas_upper" stroke="var(--color-gas)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      <Line yAxisId="right" dataKey="gas_lower" stroke="var(--color-gas)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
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

        {/* Single series bars (oil / water / gas) */}
        {(["oil", "water", "gas"] as const).map(series => (
          <TabsContent key={series} value={series} className="mt-4">
            <ChartContainer
              config={{
                [series]: {
                  label: series === "oil" ? oilLabel : series === "water" ? waterLabel : "Gas (Sm³/h)",
                  color: `var(--chart-${series})`
                },
              }}
            >
              <div className="h-[340px] w-full" ref={chartRef}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={combined} margin={{ left: 8, right: 8, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd">
                      <Label value={xLabel} position="insideBottom" offset={-6} />
                    </XAxis>
                    <YAxis tick={{ fontSize: 10 }} allowDecimals label={{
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
                            value: String(v),
                            colorVar: series
                          }]}
                        />
                      )
                    }} />
                    <Bar dataKey={series} fill={`var(--color-${series})`} radius={[4, 4, 0, 0]} barSize={12} />
                    {showForecast && (<Bar dataKey={`forecast_${series}`} fill={`var(--color-${series})`} fillOpacity={0.45} barSize={8} />)}
                    {showForecast && showBandOil && (
                      <>
                        <Line yAxisId="left" dataKey="oil_upper" stroke="var(--color-oil)" strokeDasharray="1 0" strokeOpacity={0.45} strokeWidth={1} dot={false} isAnimationActive={true}  connectNulls />
                        <Line yAxisId="left" dataKey="oil_lower" stroke="var(--color-oil)" strokeDasharray="1 0" strokeOpacity={0.45} strokeWidth={1} dot={false} isAnimationActive={true}  connectNulls />
                      </>
                    )}
                    {showForecast && showBandWater && (
                      <>
                        <Line yAxisId="left" dataKey="water_upper" stroke="var(--color-water)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                        <Line yAxisId="left" dataKey="water_lower" stroke="var(--color-water)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      </>
                    )}
                    {showForecast && showBandGas && (
                      <>
                        <Line  dataKey="gas_upper" stroke="var(--color-gas)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls  />
                        <Line  dataKey="gas_lower" stroke="var(--color-gas)" strokeDasharray="1 0" strokeOpacity={0.35} strokeWidth={1} dot={false} isAnimationActive={false}  connectNulls />
                      </>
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
        <div className="max-w-full overflow-x-auto ">
          <Table>
            <TableHeader >
              <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                <TableHead className="text-sidebar-foreground">Date</TableHead>
                <TableHead className="text-sidebar-foreground"  >{oilLabel}</TableHead>
                <TableHead className="text-sidebar-foreground">{waterLabel}</TableHead>
                <TableHead className="text-sidebar-foreground">Gas (Sm³/h)</TableHead>
                <TableHead className="text-right text-sidebar-foreground">Recorded Hours</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={5}>Loading…</TableCell></TableRow>}
              {error && !loading && <TableRow><TableCell colSpan={5} className="text-destructive">{error}</TableCell></TableRow>}
              {!loading && !error && rows.length === 0 && <TableRow><TableCell colSpan={5}>No data in this range.</TableCell></TableRow>}
              {!loading && !error && base.map(r => (
                <TableRow key={r.dateISO}>
                  <TableCell className="whitespace-nowrap">{r.date}</TableCell>
                  <TableCell className="tabular-nums">{r.oil}</TableCell>
                  <TableCell className="tabular-nums">{r.water}</TableCell>
                  <TableCell className="tabular-nums">{r.gas}</TableCell>
                  <TableCell className="tabular-nums text-right">{r.hours}/24</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="flex items-center justify-between p-3">
          <span className="text-sm text-muted-foreground">Total days: {total}</span>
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
