import * as React from "react"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from "recharts"
import { getStats } from "@/services/intervention"
import { useNavigate } from "react-router-dom"

const COLORS = {
     PENDING:    "#f59e0b", // amber-500
      APPROVED:   "#06b6d4", // cyan-500
      COMPLETED:  "#22c55e", // green-500
      CANCELLED:  "#9ca3af", // gray-400
     REJECTED:   "#ef4444", // red-500
    }

export default function InterventionsDonut() {
  const [data, setData] = React.useState<{name: string; value: number}[]>([])
  const [total, setTotal] = React.useState(0)
  const nav = useNavigate()

  React.useEffect(() => {
    ;(async () => {
      const s = await getStats()
      const arr = [
        { name: "PENDING", value: s.PENDING },
        { name: "APPROVED", value: s.APPROVED },
        { name: "COMPLETED", value: s.COMPLETED },
        { name: "CANCELLED", value: s.CANCELLED },
        { name: "REJECTED", value: s.REJECTED },
      ]
      setData(arr)
      setTotal(arr.reduce((a, b) => a + b.value, 0))
    })()
  }, [])

  const handleLegendClick = (o: any) => {
    const status = o?.value
    if (status) nav(`/interventions?status=${encodeURIComponent(status)}`)
  }

  return (
    <Card  className="min-h-[340px]">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Interventions by status</CardTitle>
        <div className="text-xs text-muted-foreground">Total: {total}</div>
      </CardHeader>
      <CardContent className="h-[240px]">
        {total === 0 ? (
          <div className="text-sm text-muted-foreground">No interventions found</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={60} outerRadius={90} strokeWidth={1}>
                {data.map((entry, idx) => (
                  <Cell key={entry.name} fill={COLORS[entry.name as keyof typeof COLORS] ?? "var(--foreground)"} />
                ))}
              </Pie>
              <Tooltip formatter={(v: any) => String(v)} />
              <Legend onClick={handleLegendClick} />
            </PieChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
