
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'

import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'


import {
  getFieldById,
  type FieldDetail,
  getFieldPersonnel,
  type User as FieldUser,
} from '@/services/field'
import {
  getContourPointsByField,
  createContourPoints,
  deleteContourPoint,
} from '@/services/contourPoint'

type TabKey = 'overview' | 'contours' | 'wells' | 'team'

type ContourRow = {
  point_id: string
  longitude: number
  latitude: number
  z?: number
}

// Editable grid row (before submit)
type DraftRow = { longitude: string; latitude: string; z?: string; _k: string }
const BLANK_ROW = (): DraftRow => ({
  longitude: '',
  latitude: '',
  z: '',
  _k: crypto.randomUUID(),
})

export default function FieldDetailPage() {
  const { fieldId } = useParams<{ fieldId: string }>()
  const navigate = useNavigate()

  const [field, setField] = useState<FieldDetail | null>(null)

  // Existing contours
  const [contours, setContours] = useState<ContourRow[]>([])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const allSelected = useMemo(
    () => contours.length > 0 && selected.size === contours.length,
    [contours, selected]
  )

  // Personnel
  const [personnel, setPersonnel] = useState<FieldUser[]>([])

  // Uploader grid state
  const [draftRows, setDraftRows] = useState<DraftRow[]>([BLANK_ROW()])
  const [uploadBusy, setUploadBusy] = useState(false)
  const [parseError, setParseError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<TabKey>('overview')

  // file input ref for "Upload file" button
  const fileInputRef = useRef<HTMLInputElement>(null)

  //data loading
  async function reloadContours(fid: string) {
    const pts = await getContourPointsByField(fid)
    setContours(Array.isArray(pts) ? (pts as any) : [])
    setSelected(new Set())
  }

  useEffect(() => {
    if (!fieldId) return
    ;(async () => {
      setLoading(true)
      try {
        const f = await getFieldById(fieldId)
      
        setField(f)
      } catch {
        setField(null)
      }
      try {
        await reloadContours(fieldId)
      
      } catch {
        setContours([])
      }
      try {
        const team = await getFieldPersonnel(fieldId)
        setPersonnel(Array.isArray(team) ? team : [])
      } catch {
        setPersonnel([])
        
      }
      setLoading(false)
    })()
  }, [fieldId])

  //  grid helpers 
  function upsertRow(index: number, key: keyof DraftRow, val: string) {
    setDraftRows(prev => {
      const next = [...prev]
      next[index] = { ...next[index], [key]: val }
      // if editing the last row and any value typed, append a new blank row
      if (index === prev.length - 1) {
        const r = next[index]
        if (
          (r.longitude?.trim() ?? '') !== '' ||
          (r.latitude?.trim() ?? '') !== '' ||
          (r.z?.trim() ?? '') !== ''
        ) {
          next.push(BLANK_ROW())
        }
      }
      return next
    })
  }

  function addOneRow() {
    setDraftRows(prev => [...prev, BLANK_ROW()])
  }

  function clearGrid() {
    setDraftRows([BLANK_ROW()])
    setParseError(null)
  }

  //  file parsing (CSV or space-separated only)
  function looksLikeHeader(line: string) {
    const lower = line.toLowerCase()
    return (
      lower.includes('lon') ||
      lower.includes('long') ||
      lower.includes('lat') ||
      lower.includes('z')
    )
  }

  function parseTextTable(text: string): DraftRow[] {
    const lines = text
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean)
    if (lines.length === 0) return []
    const start = looksLikeHeader(lines[0]) ? 1 : 0

    const rows: DraftRow[] = []
    for (let i = start; i < lines.length; i++) {
      const line = lines[i]
      const parts = line.includes(',') ? line.split(',') : line.trim().split(/\s+/)
      const [lon, lat, z] = parts
      rows.push({
        longitude: (lon ?? '').toString().trim(),
        latitude: (lat ?? '').toString().trim(),
        z: (z ?? '').toString().trim(),
        _k: crypto.randomUUID(),
      })
    }
    return rows
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    try {
      // We intentionally ignore JSON for now; accept .csv/.txt only
      const rows = parseTextTable(text)
      if (!rows.length) throw new Error('No rows detected.')
      setDraftRows(prev => [...rows, ...prev])
      setParseError(null)
    } catch (err: any) {
      setParseError(err?.message || 'Failed to parse file.')
    } finally {
      e.target.value = ''
    }
  }

  // validation + submit
  type ValidRow = { longitude: number; latitude: number; z?: number }
  function parseNumberSafe(s: string): number | null {
    if (s == null) return null
    const n = Number(String(s).trim().replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }

  function normalizeValidRows(): { valid: ValidRow[]; errors: string[] } {
    const errors: string[] = []
    const valids: ValidRow[] = []

    const filled = draftRows.filter(
      r =>
        (r.longitude?.trim() || '') !== '' ||
        (r.latitude?.trim() || '') !== ''
    )

    filled.forEach((r, idx) => {
      const lon = parseNumberSafe(r.longitude)
      const lat = parseNumberSafe(r.latitude)
      const z = r.z != null && String(r.z).trim() !== '' ? parseNumberSafe(r.z!) : null

      if (lon == null || lat == null) {
        errors.push(`Row ${idx + 1}: longitude/latitude must be numeric.`)
        return
      }
      if (lon < -180 || lon > 180) errors.push(`Row ${idx + 1}: longitude out of range [-180, 180].`)
      if (lat < -90 || lat > 90) errors.push(`Row ${idx + 1}: latitude out of range [-90, 90].`)

      const prev = valids.at(-1)
      if (
        prev &&
        prev.longitude === lon &&
        prev.latitude === lat &&
        (prev.z ?? null) === (z ?? null)
      ) {
        errors.push(`Row ${idx + 1}: duplicate consecutive point.`)
      }

      if (errors.length === 0 || !errors[errors.length - 1].startsWith(`Row ${idx + 1}`)) {
        valids.push({ longitude: lon, latitude: lat, ...(z != null ? { z } : {}) })
      }
    })

    return { valid: valids, errors }
  }

  async function handleAppendPoints() {
    if (!fieldId) return
    const { valid, errors } = normalizeValidRows()
    if (errors.length) {
      setParseError(errors[0])
      
      return
    }
    if (valid.length === 0) {
      setParseError('Nothing to upload.')
      return
    }

    setUploadBusy(true)
    setParseError(null)
    try {
      await createContourPoints(fieldId, valid as any) // POST /contour-points/
      await reloadContours(fieldId)
      setDraftRows([BLANK_ROW()])
    } catch (e: any) {
      setParseError(e?.message || 'Upload failed.')
    } finally {
      setUploadBusy(false)
    }
  }

  // contours list helpers 
  function toggleAll() {
    setSelected(prev => (allSelected ? new Set() : new Set(contours.map(c => c.point_id))))
  }
  function toggleOne(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  async function bulkDeleteSelected() {
    if (!fieldId || selected.size === 0) return
    if (!confirm(`Delete ${selected.size} selected contour point(s)?`)) return
    for (const id of selected) {
      try {
        await deleteContourPoint(id)
      } catch {
        /* ignore */
      }
    }
    await reloadContours(fieldId)
  }
  function exportCsv() {
    if (contours.length === 0) return
    const header = 'point_id,longitude,latitude,z\n'
    const rows = contours
      .map(c => `${c.point_id},${c.longitude},${c.latitude},${c.z ?? ''}`)
      .join('\n')
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `contours-${field?.name ?? 'field'}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading || !field) return <p>Loading field…</p>

  const wells = Array.isArray(field.wells) ? field.wells : []
  const wellCount = field._count?.wells ?? wells.length

  return (
    <div className="space-y-6">
      {/* Page header (styled like FieldsPage) */}
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-semibold">Field — {field.name}</h2>
        <div className="space-x-2">
          <Button variant="outline" onClick={() => navigate('/fields')}>
            Back to Fields
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={v => setTab(v as TabKey)}>
        <TabsList className="p-1 rounded-md border bg-transparent w-fit">
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="overview">Overview</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="contours">Contour Points</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="wells">Wells</TabsTrigger>
          <TabsTrigger className="rounded px-3 py-1.5 data-[state=active]:bg-sidebar data-[state=active]:text-sidebar-foreground" value="team">Personnel</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <div className="text-sm text-muted-foreground">Grant Date</div>
              <div className="text-foreground">{field.grant_date?.split('T')[0] ?? '—'}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Area</div>
              <div className="text-foreground">{field.area ?? '—'}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Location</div>
              <div className="text-foreground">{field.location ?? '—'}</div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground"># Wells</div>
              <div className="text-foreground">{wellCount}</div>
            </div>
          </div>
        </TabsContent>

        {/* Contour Points */}
        <TabsContent value="contours" className="space-y-4">
          {/* Uploader toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Upload file as a button */}
            <div className="flex items-center gap-2">
              <Button
                onClick={() => fileInputRef.current?.click()}
                className="bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-accent"
              >
                Upload file
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt"
                onChange={handleFile}
                className="hidden"
              />
              <span className="text-sm text-muted-foreground">
                Accepts .csv or .txt (comma or space separated)
              </span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Button variant="outline" onClick={exportCsv} disabled={contours.length === 0}>
                Export CSV
              </Button>
              <Button
                variant="destructive"
                onClick={bulkDeleteSelected}
                disabled={selected.size === 0}
              >
                Delete selected ({selected.size})
              </Button>
            </div>
          </div>

          {/* Editable grid (first row empty; add one row) */}
          <div className="rounded-md border p-3 space-y-2">
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={addOneRow}>
                Add row
              </Button>
              <Button size="sm" variant="outline" onClick={clearGrid}>
                Clear grid
              </Button>
              <Button size="sm" onClick={handleAppendPoints} disabled={uploadBusy}>
                {uploadBusy ? 'Uploading…' : 'Append points'}
              </Button>
              {parseError && <span className="text-destructive text-sm ml-2">{parseError}</span>}
            </div>

            <div className="overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                  <TableRow>
                    <TableHead className="w-[64px] text-sidebar-foreground">#</TableHead>
                    <TableHead className="text-sidebar-foreground">Longitude</TableHead>
                    <TableHead className="text-sidebar-foreground">Latitude</TableHead>
                    <TableHead className="text-sidebar-foreground">Z</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {draftRows.map((r, i) => (
                    <TableRow key={r._k}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>
                        <Input
                          value={r.longitude}
                          onChange={e => upsertRow(i, 'longitude', e.target.value)}
                          placeholder="e.g., 8.670000"
                          className="font-mono text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={r.latitude}
                          onChange={e => upsertRow(i, 'latitude', e.target.value)}
                          placeholder="e.g., 33.210000"
                          className="font-mono text-sm"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={r.z ?? ''}
                          onChange={e => upsertRow(i, 'z', e.target.value)}
                          placeholder="optional"
                          className="font-mono text-sm"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground">
              Tip: longitude in [-180, 180], latitude in [-90, 90]. Duplicate consecutive points are ignored.
            </p>
          </div>

          {/* Existing contours */}
          {contours.length === 0 ? (
            <div className="flex items-start gap-4 rounded-md border p-6">
              <div className="h-12 w-12 shrink-0 rounded bg-muted" />
              <div className="space-y-2">
                <h3 className="text-lg font-medium">No contour points yet.</h3>
                <p className="text-sm text-muted-foreground">
                  Add points in the grid above or upload a .csv/.txt file.
                </p>
              </div>
            </div>
          ) : (
            <div className="overflow-auto rounded-md border">
              <Table>
                <TableHeader className="sticky top-0 bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                  <TableRow>
                    <TableHead className="w-[44px] text-sidebar-foreground">
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        checked={allSelected}
                        onChange={toggleAll}
                      />
                    </TableHead>
                    <TableHead className="w-[64px] text-sidebar-foreground">#</TableHead>
                    <TableHead className="text-sidebar-foreground">Longitude</TableHead>
                    <TableHead className="text-sidebar-foreground">Latitude</TableHead>
                    <TableHead className="text-sidebar-foreground">Z</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contours.map((c, idx) => (
                    <TableRow key={c.point_id} className={selected.has(c.point_id) ? 'bg-muted/40' : ''}>
                      <TableCell>
                        <input
                          type="checkbox"
                          aria-label={`Select row ${idx + 1}`}
                          checked={selected.has(c.point_id)}
                          onChange={() => toggleOne(c.point_id)}
                        />
                      </TableCell>
                      <TableCell>{idx + 1}</TableCell>
                      <TableCell>{c.longitude}</TableCell>
                      <TableCell>{c.latitude}</TableCell>
                      <TableCell>{c.z ?? 0}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* Wells (read-only) */}
        <TabsContent value="wells" className="space-y-4">
          {Array.isArray(wells) && wells.length > 0 ? (
            <Table>
              <TableHeader className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                <TableRow>
                  <TableHead className="text-sidebar-foreground">Name</TableHead>
                  <TableHead className="text-sidebar-foreground">Status</TableHead>
                  <TableHead className="text-sidebar-foreground">Drilled At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wells.map((w: any) => (
                  <TableRow key={w.well_id}>
                    <TableCell>{w.name}</TableCell>
                    <TableCell>{w.status}</TableCell>
                    <TableCell>{w.drilled_at?.split('T')[0] ?? '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p>No wells in this field.</p>
          )}
        </TabsContent>

        {/* Personnel (table w/ phone) */}
        <TabsContent value="team" className="space-y-4">
          {personnel.length === 0 ? (
            <p>No users assigned.</p>
          ) : (
            <div className="overflow-auto rounded-md border">
              <Table>
                <TableHeader className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                  <TableRow>
                    <TableHead className="text-sidebar-foreground">Name</TableHead>
                    <TableHead className="text-sidebar-foreground">Email</TableHead>
                    <TableHead className="text-sidebar-foreground">Phone</TableHead>
                    <TableHead className="text-sidebar-foreground">Job Title</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {personnel.map((u, i) => (
                    <TableRow key={u.email ?? i}>
                      <TableCell>{[u.first_name, u.last_name].filter(Boolean).join(' ') || '—'}</TableCell>
                      <TableCell>{u.email || '—'}</TableCell>
                      <TableCell>{u.phone || '—'}</TableCell>
                      <TableCell>{u.job_title || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
