import * as React from "react"
import { cn } from "@/lib/utils"

type ChartConfig = Record<string, { label: string; color?: string }>

export function ChartContainer({
  className, children, config,
}: React.PropsWithChildren<{ className?: string; config: ChartConfig }>) {
  const styleVars: React.CSSProperties = {}
  for (const [k, v] of Object.entries(config)) {
    if (v?.color) (styleVars as any)[`--color-${k}`] = v.color
  }
  return (
    <div className={cn("rounded-2xl border bg-card text-card-foreground shadow-sm p-4 md:p-6", className)} style={styleVars}>
      {children}
    </div>
  )
}

export function ChartLegend({ children, className }: React.PropsWithChildren<{ className?: string }>) {
  return <div className={cn("mt-3 flex flex-wrap gap-3 text-sm", className)}>{children}</div>
}

export function ChartLegendItem({ colorVar, label }: { colorVar: string; label: string }) {
  return (
    <div className="inline-flex items-center gap-2">
      <span className="inline-block size-3 rounded-sm" style={{ background: `var(--color-${colorVar})` }} />
      <span>{label}</span>
    </div>
  )
}

export function ChartTooltip({
  title, entries,
}: { title: string; entries: Array<{ name: string; value: string; colorVar: string }> }) {
  return (
    <div className="rounded-lg border bg-popover p-2 text-popover-foreground shadow-md">
      <div className="mb-1 text-xs text-muted-foreground">{title}</div>
      <div className="flex flex-col gap-1">
        {entries.map((e, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className="inline-block size-2.5 rounded-sm" style={{ background: `var(--color-${e.colorVar})` }} />
            <span className="tabular-nums">{e.name}: {e.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
