
import { MapContainer, TileLayer, GeoJSON, CircleMarker, Popup,LayersControl,useMap,Pane } from 'react-leaflet'
import { useFieldsGeoJson } from '@/hooks/useFieldsGeoJson'
import { useWellsGeoJson }  from '@/hooks/useWellsGeoJson'

import React from 'react'
import L from 'leaflet'




// Status → color (tweak anytime)
const STATUS_COLORS: Record<string, string> = {
  NEW:         '#94a3b8', // slate-400
  DRILLING:    '#f59e0b', // amber-500
  COMPLETED:   '#14b8a6', // teal-500
  PRODUCING:   '#22c55e', // green-500
  SHUT_IN:     '#eab308', // yellow-500
  MAINTENANCE: '#3b82f6', // blue-500
  ABANDONED:   '#ef4444', // red-500
}

function colorFromId(id: string) {
  
  const palette = [
    "#ef4444", "#3b82f6", "#22c55e", "#f59e0b",
    "#a855f7", "#06b6d4", "#ec4899", "#6366f1",
    "#eab308", "#06b6d4", "#84cc16", "#8b5cf6"
  ]
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return palette[h % palette.length]
}

// Small legend control (top-right)
function StatusLegend() {
  const map = useMap()
  React.useEffect(() => {
    const ctrl = L.control({ position: 'bottomright' })
    ctrl.onAdd = () => {
      const div = L.DomUtil.create('div', 'leaflet-control well-legend')
      div.style.cssText =
        'background:#fff;padding:8px 10px;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.2);font:12px/1.2 system-ui, sans-serif;'
      div.innerHTML = `
        <div style="font-weight:600;margin-bottom:6px;">Well status</div>
        ${Object.entries(STATUS_COLORS).map(([k, c]) =>
          `<div style="display:flex;align-items:center;gap:6px;margin:3px 0;">
            <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c};border:1px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.08)"></span>
            <span>${k}</span>
          </div>`
        ).join('')}
      `
      return div
    }
    ctrl.addTo(map)
    return () => ctrl.remove()
  }, [map])
  return null
}



export default function DashboardMap({fieldId = 'all',  statuses = [],wellIds = [],onApplyFieldFilter,}: {fieldId?: string | 'all',statuses?: string[],wellIds?: string[] ,onApplyFieldFilter?: (fieldId: string) => void}) {
  const { data: fieldsGeo, loading: lf } = useFieldsGeoJson()
  const { data: wellsGeo,  loading: lw } = useWellsGeoJson(fieldId)
  if (lf || lw) return <div>Loading map…</div>

   const allFeatures = wellsGeo?.features ?? []
   const filteredFeatures = allFeatures.filter((feat: any) => {
   const props = feat?.properties ?? {}
   const okStatus = statuses.length ? statuses.includes(String(props.status)) : true
   const okWell    = wellIds.length  ? wellIds.includes(String(props.wellId)) : true
   return okStatus && okWell
 })


  //compute center from first well or fallback to Chotts Basin
  const firstCoords = wellsGeo?.features[0]?.geometry.coordinates as [number, number] | undefined
  const center: [number, number] = firstCoords? [firstCoords[1], firstCoords[0]]: [33.214023, 8.677287] // Chotts Basin 
  return (
    <div className="rounded-2xl border shadow-sm overflow-hidden">
    <MapContainer
      center={center}
      zoom={firstCoords ? 6 : 2}
      className="relative z-0 h-[480px] w-full"
   
    >
        <LayersControl position="topright">
        <StatusLegend />
        
        <LayersControl.BaseLayer checked name="Satellite">
          <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer  name="OSM">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        </LayersControl.BaseLayer>

        </LayersControl>


      {/* Field polygons */}
      {fieldsGeo && (
        <Pane name="fields" style={{ zIndex: 350 }}>

<GeoJSON
    data={fieldsGeo}
    style={(feature) => {
      const fid = String(feature?.properties?.fieldId ?? feature?.properties?.field_id ?? "")
      const c = fid ? colorFromId(fid) : "#3b82f6" // vivid default
      return {
        color: c,     // stroke color
        weight: 4,    // thicker outline
        fill: false,  // **no surface fill** → clicks pass through to wells
      }
    }}
    onEachFeature={(feature, layer) => {
      const props: any = feature?.properties ?? {}
      const fid   = String(props.fieldId ?? props.field_id ?? "")
      const name  = String(props.name ?? "Field")
      const wells = Number(props.wellsCount ?? props._wellsCount ?? 0)

      
      layer.on("mouseover", () => {
        layer.setStyle({ weight: 5 })
        layer.bringToFront()
      })
      layer.on("mouseout", () => layer.setStyle({ weight: 4 }))
      
   
      const html = `
      <div style="min-width:220px">
        <div style="font-weight:600;margin-bottom:4px">${name}</div>
        <div style="font-size:12px;opacity:.7">Wells: ${wells}</div>
        <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap; font-size:12px;">
          <a href="/fields/${fid}" class="underline">Open field</a>
          <a href="/fields/${fid}?tab=contour" class="underline">Contour editor</a>
        </div>
      </div>
    `
    layer.bindPopup(html)

   
      layer.on("click", () => {
        try {
         
          const b = layer.getBounds()
         
          layer._map.fitBounds(b, { padding: [24, 24] })
        } catch {}
        layer.openPopup()
      })
    }}
  />
        </Pane>

)}



      {/* Well markers */}     
      {filteredFeatures.map((feat: any)  => {
        const [lng, lat] = feat.geometry.coordinates as [number, number]
        const status = String(feat.properties?.status ?? 'NEW')
        const color = STATUS_COLORS[status] ?? '#94a3b8' // default slate
        return (
        <CircleMarker
        key={feat.properties?.wellId}
        center={[lat, lng]}
        radius={7}
        pathOptions={{
          color: '#ffffff',     // stroke (white halo)
          weight: 2,            // stroke width
          fillColor: color,     // status color
          fillOpacity: 0.95,
        }}
        eventHandlers={{
          mouseover: (e) => {
            e.target.setStyle({ radius: 9, weight: 3 })
            e.target.bringToFront()
          },
          mouseout: (e) => {
            e.target.setStyle({ radius: 7, weight: 2 })
          },
        }}
        >
<Popup>
  <strong>{feat.properties?.name}</strong><br/>
  <span>Status: {status}</span><br/>
  <a href={`/wells/${feat.properties?.wellId}`}>Open well</a><br/>
  <a href="/measurements">Field data</a><br/>
  <a href="/production">Production</a><br/>
  <a href="/interventions">Interventions</a>
</Popup>
            </CircleMarker>
            )
            })}


            </MapContainer>

            </div>

            )
          
          }
