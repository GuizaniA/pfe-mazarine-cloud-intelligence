import DashboardMap from '@/components/DashboardMap'
import KPITiles from "@/components/KPITiles";
import QuickFilterRibbon from "@/components/QuickFilterRibbon"
import ProdBarChart from "@/components/ProdBarChart"
import React from 'react';
import InterventionsDonut from "@/components/InterventionsDonut"

export default function DashboardPage() {
  const [fieldId, setFieldId] = React.useState<string | "all">("all")
  const [statuses, setStatuses] = React.useState<string[]>([])
  const [wellIds, setWellIds] = React.useState<string[]>([])

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
      <div className="sticky top-0 z-50 -mx-4 px-4 py-2 bg-white border-b shadow-sm">
        <QuickFilterRibbon
          fieldId={fieldId}
          onFieldIdChange={setFieldId}
          statuses={statuses}
          onStatusesChange={setStatuses}
          wellIds={wellIds}
          onWellIdsChange={setWellIds}
        />
      </div>
      {/* Row 1 — KPIs */}
      <KPITiles fieldId={fieldId} statuses={statuses} wellIds={wellIds} />
      {/* Row 2 — Analytics  */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <ProdBarChart fieldId={fieldId} statuses={statuses} wellIds={wellIds} />
        </div>
        <div className="lg:col-span-1">
          <InterventionsDonut />
        </div>
      </div>

      {/* Row 3 — Map  */}
      <DashboardMap fieldId={fieldId} statuses={statuses} wellIds={wellIds} />



    </div>


  )
}

