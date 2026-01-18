import * as React from "react"
import { getFields } from "@/services/field"
import { getWellsGeoJson } from "@/services/well"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue,} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent, DropdownMenuCheckboxItem,} from "@/components/ui/dropdown-menu"
import { Funnel, Filter, X } from "lucide-react"

type WellLite = { id: string; name: string; status: string }
type Props = {
  fieldId: string | "all"
  onFieldIdChange: (v: string | "all") => void
  statuses: string[]
  onStatusesChange: (v: string[]) => void
  wellIds: string[]
  onWellIdsChange: (v: string[]) => void
}

const WELL_STATUSES = ["PRODUCING","SHUT_IN","MAINTENANCE","DRILLING","ABANDONED"]

export default function QuickFilterRibbon({
  fieldId, onFieldIdChange, statuses, onStatusesChange, wellIds, onWellIdsChange,
}: Props) {
  const [fields, setFields] = React.useState<{ field_id: string; name: string; _count?: { wells: number } }[]>([])
  const [allWells, setAllWells] = React.useState<WellLite[]>([])
  const [search, setSearch] = React.useState("")
  const [openPicker, setOpenPicker] = React.useState(false)
  const [loading, setLoading] = React.useState(false)

  // load fields once
  React.useEffect(() => { getFields().then(setFields).catch(() => setFields([])) }, [])

  // load wells when field or status changes
  React.useEffect(() => {
    setLoading(true)
    getWellsGeoJson({ fieldId: fieldId === "all" ? undefined : fieldId })
      .then((fc: any) => {
        let list: WellLite[] = fc.features.map((f: any) => ({
          id: f?.properties?.wellId,
          name: f?.properties?.name,
          status: f?.properties?.status,
        }))
        if (statuses.length) list = list.filter(w => statuses.includes(w.status))
        setAllWells(list)
      })
      .finally(() => setLoading(false))
  }, [fieldId, JSON.stringify(statuses)])

  const toggleStatus = (s: string) => {
    onStatusesChange(statuses.includes(s) ? statuses.filter(x => x !== s) : [...statuses, s])
  }

  const inScope = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = allWells
    return q ? base.filter(w => w.name?.toLowerCase().includes(q)) : base
  }, [allWells, search])

  const selectAllVisible = () => onWellIdsChange([...new Set(inScope.map(w => w.id))])
  const clearAll = () => onWellIdsChange([])
  const toggleWell = (id: string) => {
    onWellIdsChange(wellIds.includes(id) ? wellIds.filter(x => x !== id) : [...wellIds, id])
  }

  return (
    <section className="rounded-2xl border bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Funnel className="h-4 w-4" />
          <span>Filters</span>
        </div>

        {/* Field selector */}
        <div className="flex items-center gap-2">
          <Label className="text-sm">Field</Label>
          <Select
            value={fieldId}
            onValueChange={(v) => onFieldIdChange(v as any)}
          >
            <SelectTrigger className="w-52">
              <SelectValue placeholder="All fields" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All fields</SelectItem>
              {fields.map(f => (
                <SelectItem key={f.field_id} value={f.field_id}>
                  {f.name}{typeof f._count?.wells === "number" ? ` (${f._count.wells})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Separator orientation="vertical" className="h-6" />

        {/* Status chips */}
        <div className="flex items-center gap-2">
  <Label className="text-sm">Status</Label>
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button size="sm" variant="outline" className="h-8">
        {statuses.length ? `Status (${statuses.length})` : "Status (all)"}
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="w-48">
      {WELL_STATUSES.map((s) => (
        <DropdownMenuCheckboxItem
          key={s}
          checked={statuses.includes(s)}
          onCheckedChange={() => toggleStatus(s)}
        >
          {s}
        </DropdownMenuCheckboxItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
</div>

        <Separator orientation="vertical" className="h-6" />

        {/* Well picker */}
        <Popover open={openPicker} onOpenChange={setOpenPicker}>
          <PopoverTrigger asChild>
            <Button variant="secondary" size="sm" className="h-8">
              <Filter className="h-4 w-4 mr-2" />
              {wellIds.length ? `Wells (${wellIds.length})` : "Wells (all)"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-96">
            <div className="space-y-3">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search wells…"
              />
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={selectAllVisible} disabled={loading || inScope.length === 0}>
                  Select visible
                </Button>
                <Button size="sm" variant="ghost" onClick={clearAll}>
                  Clear
                </Button>
                <Badge variant="secondary" className="ml-auto">
                  {loading ? "loading…" : `${inScope.length} in scope`}
                </Badge>
              </div>
              <Separator />
              <div className="max-h-56 overflow-auto space-y-2 pr-1">
                {inScope.map(w => (
                  <label key={w.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={wellIds.includes(w.id)}
                      onCheckedChange={() => toggleWell(w.id)}
                    />
                    <span className="truncate">{w.name}</span>
                    <Badge variant="outline" className="ml-auto">{w.status}</Badge>
                  </label>
                ))}
                {inScope.length === 0 && (
                  <div className="text-sm text-muted-foreground">No wells match.</div>
                )}
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <Button
          size="sm"
          variant="ghost"
          className="ml-auto shrink-0"
          onClick={() => { onStatusesChange([]); onWellIdsChange([]) }}
        >
          <X className="h-4 w-4 mr-1" /> Reset
        </Button>
      </div>

      {/* Active filters summary */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline">
          Field: {fieldId === "all" ? "All" : (fields.find(f => f.field_id === fieldId)?.name ?? fieldId)}
        </Badge>
        {statuses.map(s => <Badge key={s} variant="secondary">{s}</Badge>)}
        {wellIds.length > 0 && <Badge>Wells: {wellIds.length}</Badge>}
      </div>
    </section>
  )
}
