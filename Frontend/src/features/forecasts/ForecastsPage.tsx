import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { listForecastRuns, type ForecastRunListItem } from '@/services/forecast'
import { listWells, type Well } from '@/services/well'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import api from '@/services/api'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

export default function ForecastsPage() {
    const [rows, setRows] = useState<ForecastRunListItem[]>([])
    const [loading, setLoading] = useState(false)
    const [page, setPage] = useState(1)
    const [pageSize, setPageSize] = useState(25)
    const [total, setTotal] = useState(0)
    const [wellId, setWellId] = useState<string>('ANY')
    const [wells, setWells] = useState<Well[]>([])
    const wellOptions = useMemo(
        () => [{ label: 'Any', value: 'ANY' as const }, ...wells.map(w => ({ label: w.name, value: w.well_id }))],
        [wells]
    )
    const wellNameById = (id?: string) => wells.find(w => w.well_id === id)?.name
    const [mode, setMode] = useState<'SAGEMAKER' | 'STUB' | ''>('')


    // Fetch well names for the select (adjust endpoint as needed)
    async function loadWellNames() {
        try {
            // adjust to your actual endpoint; expecting [{ well_id, name }]
            const resp = await api.get<{ well_id: string; name: string }[]>('/wells/names')
            const opts = [{ label: 'Any', value: 'ANY' }, ...resp.data.map(w => ({ label: w.name, value: w.well_id }))]
            setWellOptions(opts)
        } catch {
            // keep only 'Any' if endpoint is unavailable
            setWellOptions([{ label: 'Any', value: 'ANY' }])
        }
    }
    // Load wells once (same approach as Interventions)
    useEffect(() => {
        (async () => {
            try {
                const ws = await listWells()
                setWells(ws)
            } catch {
                setWells([]) // still keep “Any”
            }
        })()
    }, [])


    async function fetchData(p = page) {
        setLoading(true)
        try {
            const { items, total } = await listForecastRuns({
                wellId: (wellId && wellId !== 'ANY') ? wellId : undefined,
                mode: mode || undefined as any,
                page: p,
                pageSize
            })
            setRows(items); setTotal(total); setPage(p)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => { fetchData(1) }, [pageSize, mode]) // eslint-disable-line
    useEffect(() => { fetchData(1) }, [wellId]) // refetch when well changes

    const pages = Math.max(1, Math.ceil(total / pageSize))

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle>Forecast Runs</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    {/* Filters row */}
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">Well</span>
                            <Select value={wellId} onValueChange={(v) => { setWellId(v); fetchData(1) }}>
                                <SelectTrigger className="h-9 w-[260px]">
                                    <SelectValue placeholder="Any" />
                                </SelectTrigger>
                                <SelectContent>
                                    {wellOptions.map(opt => (
                                        <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">Mode</span>
                            <Select value={mode || 'ANY'} onValueChange={(v) => setMode(v === 'ANY' ? '' : (v as 'SAGEMAKER' | 'STUB'))}>
                                <SelectTrigger className="h-9 w-[140px]">
                                    <SelectValue placeholder="Any" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="ANY">Any</SelectItem>
                                    <SelectItem value="SAGEMAKER">SageMaker</SelectItem>
                                    <SelectItem value="STUB">Moving Average</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="ml-auto flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">Page size</span>
                            <Select value={String(pageSize)} onValueChange={v => setPageSize(Number(v))}>
                                <SelectTrigger className="h-9 w-[96px]"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="10">10</SelectItem>
                                    <SelectItem value="25">25</SelectItem>
                                    <SelectItem value="50">50</SelectItem>
                                    <SelectItem value="100">100</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Table */}
                    <div className="border rounded-md">
                        <Table>
                            <TableHeader className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
                                <TableRow>
                                    <TableHead className="text-sidebar-foreground">Run</TableHead>
                                    <TableHead className="text-sidebar-foreground">Status</TableHead>
                                    <TableHead className="text-sidebar-foreground">Mode</TableHead>
                                    <TableHead className="text-sidebar-foreground">Horizon</TableHead>
                                    <TableHead className="text-sidebar-foreground">Train</TableHead>
                                    <TableHead className="text-sidebar-foreground">Dates</TableHead>
                                    <TableHead className="text-sidebar-foreground">Well</TableHead>

                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map(r => (
                                    <TableRow  key={r.runTimestamp}>
                                        <TableCell className="tabular-nums">{new Date(r.runTimestamp).toLocaleString()}</TableCell>
                                        <TableCell>
                                            <span className={cn(
                                                "px-2 py-1 rounded text-xs",
                                                r.status === 'COMPLETED' && "bg-green-100 text-green-700",
                                                r.status === 'FAILED' && "bg-red-100 text-red-700",
                                                r.status === 'RUNNING' && "bg-amber-100 text-amber-700",
                                                r.status === 'QUEUED' && "bg-sky-100 text-sky-700",
                                            )}>{r.status}</span>
                                        </TableCell>
                                        <TableCell>{r.mode}</TableCell>
                                        <TableCell>{r.horizonDays ?? '—'}</TableCell>
                                        <TableCell className="tabular-nums">
                                            {r.trainStart ? new Date(r.trainStart).toLocaleDateString() : '—'} → {r.trainEnd ? new Date(r.trainEnd).toLocaleDateString() : '—'}
                                        </TableCell>
                                        <TableCell className="tabular-nums">
                                            {new Date(r.dates.from).toLocaleDateString()} → {new Date(r.dates.to).toLocaleDateString()}
                                        </TableCell>
                                        <TableCell>{r.wellName ?? '—'}</TableCell>
                                    </TableRow>
                                ))}
                                {!rows.length && !loading && (
                                    <TableRow>
                                        <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-6">
                                            No runs found.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Pagination */}
                    <div className="flex items-center justify-between pt-2">
                        <div className="text-sm text-muted-foreground">Total: {total}</div>
                        <div className="flex items-center gap-2">
                            <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => fetchData(page - 1)}>Prev</Button>
                            <div className="text-sm tabular-nums">{page} / {pages}</div>
                            <Button size="sm" variant="outline" disabled={page >= pages || loading} onClick={() => fetchData(page + 1)}>Next</Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
