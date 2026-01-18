
import * as React from 'react'
import { listPermissions, type Permission } from '@/services/permission'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { toast } from 'sonner'
import { ArrowUpDown, ArrowUp, ArrowDown } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from '@/components/ui/select'


type SortKey = 'name'  | 'domain'
type SortDir = 'asc' | 'desc'

function domainOf(name: string) {
  const [prefix] = name.split('.', 1)
  return prefix ?? ''
}

export default function PermissionsPage() {
  const [all, setAll] = React.useState<Permission[]>([])
  const [q, setQ] = React.useState('')
  const [domain, setDomain] = React.useState<string>('all')
  const [sortKey, setSortKey] = React.useState<SortKey>('name')
  const [sortDir, setSortDir] = React.useState<SortDir>('asc')
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    let alive = true
    setLoading(true)
    ;(async () => {
      try {
        const data = await listPermissions()
        if (!alive) return
        setAll(data)
      } catch (e: any) {
        const msg = e?.response?.status === 403
          ? 'You do not have permission to view permissions (permission.read required).'
          : e?.response?.data?.error || 'Failed to load permissions'
        setError(msg)
        toast('Could not load permissions', { description: msg })
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => { alive = false }
  }, [])

  const domains = React.useMemo(() => {
    const set = new Set(all.map(p => domainOf(p.name)))
    return ['all', ...Array.from(set)]
  }, [all])

  const filtered = React.useMemo(() => {
    const qn = q.trim().toLowerCase()
    const list = all.filter(p => {
      const inDomain = domain === 'all' || domainOf(p.name) === domain
      const match = !qn || p.name.toLowerCase().includes(qn) || (p.description ?? '').toLowerCase().includes(qn)
      return inDomain && match
    })
    const sorted = [...list].sort((a, b) => {
      const av = sortKey === 'domain' ? domainOf(a.name) : (a as any)[sortKey]
      const bv = sortKey === 'domain' ? domainOf(b.name) : (b as any)[sortKey]
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av))
    })
    return sorted
  }, [all, q, domain, sortKey, sortDir])

  function toggleSort(key: SortKey) {
    setSortKey(prev => (prev === key ? prev : key))
    setSortDir(prev => (sortKey === key ? (prev === 'asc' ? 'desc' : 'asc') : 'asc'))
  }

  function SortIcon({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) {
    if (!active) return <ArrowUpDown className="h-4 w-4  text-muted-foreground" />
    return dir === 'asc'
      ? <ArrowUp className="h-4 w-4 " />
      : <ArrowDown className="h-4 w-4 " />
  }
  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold">Permissions</h2>
          <p className="text-sm text-muted-foreground">
           catalog of system permissions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name or description…"
            className="w-64"
          />

          <Select value={domain} onValueChange={(v)=>setDomain(v)}>
            <SelectTrigger >
              <SelectValue placeholder="All domains"></SelectValue>
            </SelectTrigger>
            <SelectContent>
            {domains.map((d)=>(
              <SelectItem key={d} value={d}>{d === 'all' ? 'All domains' : d}</SelectItem>
             ))}
            
            </SelectContent>

          </Select>

          <Button variant="outline" onClick={() => { setQ(''); setDomain('all'); }}>
            Clear
          </Button>
        </div>
      </div>

      <div className="rounded-md border overflow-hidden">
        <Table>
          
          <TableHeader className="sticky top-0">
            <TableRow className="bg-sidebar text-sidebar-foreground hover:bg-sidebar">
              <TableHead className="w-[39%] cursor-pointer text-sidebar-foreground" >
              <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:underline">
                  Name <SortIcon active={sortKey === 'name'} dir={sortDir} />
                </button>        
              </TableHead>
              <TableHead className="w-[22%] cursor-pointer text-sidebar-foreground" >
              <button type="button" onClick={() => toggleSort('domain')} className="inline-flex items-center gap-1 hover:underline">
                 Domain <SortIcon active={sortKey === 'domain'} dir={sortDir} />
                </button>
               
              </TableHead>
              <TableHead className="w-[39%] cursor-pointer text-sidebar-foreground">
                Description 
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!loading && filtered.length === 0 && !error && (
              <TableRow>
                <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                  No permissions match your filters.
                </TableCell>
              </TableRow>
            )}
            {loading && (
              <TableRow>
                <TableCell colSpan={3} className="h-24 text-center text-sm text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            )}
            {filtered.map((p) => (
              <TableRow key={p.permission_id}>
                <TableCell className="font-mono text-xs sm:text-sm">{p.name}</TableCell>
                <TableCell className="capitalize">{domainOf(p.name)}</TableCell>
                <TableCell className="text-sm">{p.description}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
