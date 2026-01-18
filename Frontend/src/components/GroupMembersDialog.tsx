import * as React from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toast } from 'sonner'
import { searchUsersByEmail, type SearchUsersItem } from '@/services/user-admin'
import { addUser, removeUser, type Group } from '@/services/group'

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  group: Group | null
  onUpdated: (g: Group) => void
}

export default function GroupMembersDialog({ open, onOpenChange, group, onUpdated }: Props) {
  const [q, setQ] = React.useState('')
  const [results, setResults] = React.useState<SearchUsersItem[]>([])
  const [busyAdd, setBusyAdd] = React.useState<string | null>(null)
  const [busyRemove, setBusyRemove] = React.useState<string | null>(null)
  const [searching, setSearching] = React.useState(false)

  // reset when dialog opens
  React.useEffect(() => {
    if (!open) return
    setQ('')
    setResults([])
    setBusyAdd(null)
    setBusyRemove(null)
    setSearching(false)
  }, [open])

  // debounce search on q
  React.useEffect(() => {
    if (!q.trim()) {
      setResults([])
      return
    }
    const t = setTimeout(async () => {
      setSearching(true)
      try {
        // email-only search (ILIKE) with partials is OK
        const found = await searchUsersByEmail(q.trim(), 50)
        setResults(found)
      } catch (error: any) {
        console.log('Search failed', error)
      } finally {
        setSearching(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  async function onAdd(userId: string) {
    if (!group) return
    setBusyAdd(userId)
    try {
      const updated = await addUser(group.group_id, userId)
      onUpdated(updated)
      toast('User added')
    } catch (error: any) {
     
      console.log('Add failed', error)
    } finally {
      setBusyAdd(null)
    }
  }

  async function onRemove(userId: string) {
    if (!group) return
    setBusyRemove(userId)
    try {
      const updated = await removeUser(group.group_id, userId)
      onUpdated(updated)
      toast('User removed')
    } catch (error: any) {
      const msg = e?.response?.data?.error ?? 'Server error'
      console.log('Remove failed', error)
    } finally {
      setBusyRemove(null)
    }
  }

  const alreadyMember = (userId: string) => (group?.users ?? []).some(u => u.user_id === userId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl p-0 max-h-[85vh]">
        <div className="grid grid-rows-[auto,auto,1fr] max-h-[85vh]">
          <DialogHeader className="px-6 pt-6 pb-3">
            <DialogTitle>Manage members {group ? `— ${group.name}` : ''}</DialogTitle>
          </DialogHeader>

          {/* Search */}
          <div className="px-6 pb-3">
            <div className="flex items-center gap-2">
              <Input
              
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search users by email…"
                className="w-102 text-foreground focus-visible:border-sidebar-accent focus-visible:ring-sidebar-accent/50"
                inputMode="email"
                autoComplete="off"
              />
              <span className="text-xs text-muted-foreground">
                {searching ? 'Searching…' : (q.trim() ? `Showing results for "${q.trim()}"` : 'Type to search')}
              </span>
            </div>
          </div>

          <div className="px-6 pb-6 overflow-y-auto">
            {!group ? (
              <div className="p-6 text-sm text-muted-foreground">No group selected.</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Current members (table, scrollable) */}
                <div className="rounded-md border overflow-hidden">
                  <div className="px-3 py-2 text-sm font-medium bg-muted/50">Current members ({group.users?.length ?? 0})</div>
                  <div className="max-h-64 overflow-y-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-background">
                        <TableRow>
                          <TableHead>Email</TableHead>
                          <TableHead className="w-[1%] text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(group.users || []).length === 0 && (
                          <TableRow>
                            <TableCell colSpan={2} className="h-16 text-sm text-muted-foreground text-center">No members yet.</TableCell>
                          </TableRow>
                        )}
                        {(group.users || []).map(u => (
                          <TableRow key={u.user_id}>
                            <TableCell className="text-sm">{u.email}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline" size="sm"
                                onClick={() => onRemove(u.user_id)}
                                disabled={busyRemove === u.user_id}
                              >
                                Remove
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* Search results (table, scrollable) */}
                <div className="rounded-md border overflow-hidden">
                  <div className="px-3 py-2 text-sm font-medium bg-muted/50">
                    Search results {results.length ? `(${results.length})` : ''}
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-background">
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead className="w-[1%] text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {!q.trim() && (
                          <TableRow>
                            <TableCell colSpan={3} className="h-16 text-sm text-muted-foreground text-center">
                              Type an email to search.
                            </TableCell>
                          </TableRow>
                        )}
                        {q.trim() && results.length === 0 && !searching && (
                          <TableRow>
                            <TableCell colSpan={3} className="h-16 text-sm text-muted-foreground text-center">
                              No users found.
                            </TableCell>
                          </TableRow>
                        )}
                        {results.map(r => {
                          const name = [r.first_name, r.last_name].filter(Boolean).join(' ')
                          const isMember = alreadyMember(r.user_id)
                          return (
                            <TableRow key={r.user_id}>
                              <TableCell className="text-sm">{name || '-'}</TableCell>
                              <TableCell className="text-sm text-muted-foreground">{r.email}</TableCell>
                              <TableCell className="text-right">
                                <Button
                                  variant="outline" size="sm"
                                  onClick={() => onAdd(r.user_id)}
                                  disabled={isMember || busyAdd === r.user_id}
                                >
                                  {isMember ? 'Member' : 'Add'}
                                </Button>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
