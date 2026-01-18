
import * as React from 'react'
import type { Permission } from '@/services/permission'
import { Checkbox } from '@/components/ui/checkbox'

import { cn } from '@/lib/utils'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { ChevronDown } from 'lucide-react'

type ActionCore = 'read' | 'create' | 'update' | 'delete'
type ActionOther = string // approve/reject/cancel/complete/…

export type GridSelection = Record<string /* perm_id */, boolean>

export interface RolePermissionGridProps {
  allPermissions: Permission[]
  selection: GridSelection
  onChange: (newSel: GridSelection) => void
  className?: string
}

// normalize names: "entity.action" -> { entity, action }
function splitName(name: string) {
  const [entity, action] = name.split('.', 2)
  return { entity, action }
}

export default function RolePermissionGrid({ allPermissions, selection, onChange, className }: RolePermissionGridProps) {
  // group by entity (domain)
  const byEntity = React.useMemo(() => {
    const map = new Map<string, Permission[]>()
    for (const p of allPermissions) {
      const { entity } = splitName(p.name)
      if (!map.has(entity)) map.set(entity, [])
      map.get(entity)!.push(p)
    }
    // sort entities alphabetically for predictability
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [allPermissions])

  // convenience lookup: entity->action->permission
  const lookup = React.useMemo(() => {
    const m = new Map<string, Map<string, Permission>>()
    for (const p of allPermissions) {
      const { entity, action } = splitName(p.name)
      if (!m.has(entity)) m.set(entity, new Map())
      m.get(entity)!.set(action, p)
    }
    return m
  }, [allPermissions])

  function togglePerm(perm?: Permission) {
    if (!perm) return
    const next = { ...selection, [perm.permission_id]: !selection[perm.permission_id] }
    onChange(next)
  }

  function hasAction(entity: string, action: string) {
    return lookup.get(entity)?.has(action)
  }

  function isChecked(entity: string, action: string) {
    const perm = lookup.get(entity)?.get(action)
    return perm ? !!selection[perm.permission_id] : false
  }

  const core: ActionCore[] = ['read', 'create', 'update', 'delete']

  return (
    <div className={cn('rounded-md border', className)}>
      <div className="grid grid-cols-[1fr_repeat(4,minmax(72px,100px))] items-center gap-2 px-3 py-2 bg-sidebar text-sidebar-foreground text-xs font-medium">
        <div>Domain</div>
        {core.map(a => <div key={a} className="text-center capitalize">{a}</div>)}
      </div>

      <div className="divide-y">
        {byEntity.map(([entity, perms]) => {
          const actions = new Set(perms.map(p => splitName(p.name).action))
          const extra = Array.from(actions).filter(a => !core.includes(a as ActionCore)).sort()

          return (
            <div key={entity} className="px-3 py-2">
              <div className="grid grid-cols-[1fr_repeat(4,minmax(72px,100px))] items-center gap-2">
                <div className="capitalize font-medium">{entity}</div>

                {core.map(action => {
                  const perm = lookup.get(entity)?.get(action)
                  const disabled = !hasAction(entity, action)
                  return (
                    <div key={action} className="flex items-center justify-center">
                      <Checkbox
                        checked={isChecked(entity, action)}
                        onCheckedChange={() => togglePerm(perm)}
                        disabled={disabled}
                        aria-label={`${entity}.${action}`}
                      />
                    </div>
                  )
                })}
              </div>

              {extra.length > 0 && (
                <Collapsible className="mt-2">
                  <CollapsibleTrigger className="text-xs text-muted-foreground hover:underline inline-flex items-center gap-1">
                    Advanced actions <ChevronDown className="h-3 w-3" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-2">
                    <div className="flex flex-wrap gap-3">
                      {extra.map(action => {
                        const perm = lookup.get(entity)?.get(action)
                        return (
                          <label key={action} className="inline-flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={isChecked(entity, action)}
                              onCheckedChange={() => togglePerm(perm)}
                              aria-label={`${entity}.${action}`}
                            />
                            <span className="capitalize">{action}</span>
                          </label>
                        )
                      })}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
