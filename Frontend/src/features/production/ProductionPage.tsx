import * as React from "react"
import DailyView from "./DailyView"
import MonthlyView from "./MonthlyView"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { listWells, type Well } from "@/services/well"
import { getFields, type Field } from "@/services/field"
import  Calendar28  from "@/components/calendar-28" 

export default function ProductionPage() {
  const [tab, setTab] = React.useState<"daily"|"monthly">("daily")
  const [scope, setScope] = React.useState<"well"|"field">("well")
  const [wells, setWells] = React.useState<Well[]>([])
  const [fields, setFields] = React.useState<Field[]>([])
  const [wellId, setWellId] = React.useState<string>("")
  const [fieldId, setFieldId] = React.useState<string>("")
  const [fromDate, setFromDate] = React.useState<Date | undefined>(new Date(2025, 0, 1))
  const [toDate, setToDate]     = React.useState<Date | undefined>(new Date(2025, 11, 31))
  const [loadingWells, setLoadingWells] = React.useState<boolean>(false)
  const [loadingFields, setLoadingFields] = React.useState<boolean>(false)
  const [err, setErr] = React.useState<string | null>(null)

  React.useEffect(() => {
    let mounted = true
    setLoadingWells(true); setErr(null)
    // You can add filters later (by field, status...) — this gets all wells now.
    listWells()
      .then(data => { if (mounted) setWells(data) })
      .catch(e => { if (mounted) setErr(e?.response?.data?.error || e?.message || "Failed to load wells") })
      .finally(() => { if (mounted) setLoadingWells(false) })
    return () => { mounted = false }
  }, [])

    React.useEffect(() => {
        if (scope !== "field") return
        let mounted = true
        setLoadingFields(true)
        getFields()
          .then(data => { if (mounted) setFields(data) })
          .catch(e => { if (mounted) setErr(e?.response?.data?.error || e?.message || "Failed to load fields") })
          .finally(() => { if (mounted) setLoadingFields(false) })
        return () => { mounted = false }
      }, [scope])

  const selectedWell = wells.find(w => w.well_id === wellId)

    const toYMD = (d: Date) => {
        // Normalize to local date (no TZ shift); outputs YYYY-MM-DD
        const y = d.getFullYear()
        const m = String(d.getMonth()+1).padStart(2,"0")
        const day = String(d.getDate()).padStart(2,"0")
        return `${y}-${m}-${day}`
      }

  const from = fromDate ? toYMD(fromDate) : ""
  const to   = toDate   ? toYMD(toDate)   : ""

  return (
    <div className="flex flex-col gap-6">
      <Card className="p-4 md:p-6">
        <div className="flex flex-wrap items-end gap-3">
          {/* Scope selector */}
          <div className="flex flex-col">
            <label className="text-sm text-muted-foreground">Scope</label>
            <Select
              value={scope}
              onValueChange={(v)=>{ setScope(v as "well"|"field"); setWellId(""); setFieldId(""); if(v==="field") setTab("monthly") }}
            >
              <SelectTrigger className="w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="well">Well</SelectItem>
                <SelectItem value="field">Field</SelectItem>
              </SelectContent>
            </Select>
          </div>
        {/* Well OR Field selector */}
          {scope === "well" ? (
            <div className="flex flex-col">
              <label className="text-sm text-muted-foreground">Well</label>
              <Select
                value={wellId}
                onValueChange={setWellId}
                disabled={loadingWells || !!err}
              >
                <SelectTrigger className="w-[260px]">
                  <SelectValue placeholder={loadingWells ? "Loading wells…" : (err || "Select well")} />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {wells.map(w => (
                    <SelectItem key={w.well_id} value={w.well_id}>
                      {w.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedWell?.field?.name && (
                <span className="mt-1 text-xs text-muted-foreground">
                  Field: {selectedWell.field.name}
                </span>
              )}
            </div>
          ) : (
            <div className="flex flex-col">
              <label className="text-sm text-muted-foreground">Field</label>
              <Select
                value={fieldId}
                onValueChange={setFieldId}
                disabled={loadingFields || !!err}
              >
                <SelectTrigger className="w-[260px]">
                  <SelectValue placeholder={loadingFields ? "Loading fields…" : (err || "Select field")} />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {fields.map(f => (
                    <SelectItem key={f.field_id} value={f.field_id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Date range */}
                    <div className="flex flex-col">
            <Calendar28
              label="From"
              value={fromDate}
              onChange={(d)=>  setFromDate(d ?? undefined)}
            />
          </div>
          <div className="flex flex-col">
            <Calendar28
              label="To"
              value={toDate}
              onChange={(d)=> setToDate(d ?? undefined)}
            />
          </div>
          <Button className="ml-auto" disabled={(scope==="well" && !wellId) || (scope==="field" && !fieldId) || !fromDate || !toDate}>
             Apply
           </Button>
        </div>
        {err && <div className="mt-2 text-sm text-destructive">{err}</div>}
      </Card>

            {scope === "well" ? (
        <Tabs value={tab} onValueChange={(v)=>setTab(v as any)} className="w-full">
          <TabsList className="grid w-full max-w-[360px] grid-cols-2 rounded-md border bg-transparent ">
            <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="daily">Daily</TabsTrigger>
            <TabsTrigger className=" data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground"  value="monthly">Monthly</TabsTrigger>
          </TabsList>
          <TabsContent value="daily" className="mt-4">
            {wellId
              ? <DailyView wellId={wellId} from={from} to={to} />
              : <Card className="p-6 text-sm text-muted-foreground">Pick a well and date range to load daily production.</Card>}
          </TabsContent>
          <TabsContent value="monthly" className="mt-4">
            {wellId
              ? <MonthlyView wellId={wellId} from={from} to={to} />
              : <Card className="p-6 text-sm text-muted-foreground">Pick a well and date range to load monthly production.</Card>}
          </TabsContent>
        </Tabs>
      ) : (
        <div className="w-full mt-4">
          {fieldId
            ? <MonthlyView variant="field" fieldId={fieldId} from={from} to={to} />
            : <Card className="p-6 text-sm text-muted-foreground">Pick a field and date range to load monthly production.</Card>}
        </div>
      )}
    </div>
  )
}
