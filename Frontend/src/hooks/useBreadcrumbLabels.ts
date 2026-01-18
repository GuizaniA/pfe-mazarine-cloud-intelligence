import { useEffect, useMemo, useState } from "react"
import api from "@/services/api"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const NUM_RE  = /^[0-9]+$/

type Entity = "wells" | "fields" | "users" | "roles" | "groups" | "permissions" | "interventions" | "separator-stages"

async function fetchLabel(entity: Entity, id: string): Promise<string | null> {
  try {
    switch (entity) {
      case "wells":             return (await api.get(`/wells/${id}`)).data?.name ?? null
      case "fields":            return (await api.get(`/fields/${id}`)).data?.name ?? null
      case "users":             return (await api.get(`/users/${id}`)).data?.email ?? null
      case "roles":             return (await api.get(`/roles/${id}`)).data?.name ?? null
      case "groups":            return (await api.get(`/groups/${id}`)).data?.name ?? null
      case "permissions":       return (await api.get(`/permissions/${id}`)).data?.name ?? null
      case "interventions":     return (await api.get(`/interventions/${id}`)).data?.description ?? null
      case "separator-stages":  return (await api.get(`/separator-stages/${id}`)).data?.name ?? null
      default:                  return null
    }
  } catch {
    return null
  }
}

export function useBreadcrumbLabels(segments: string[]) {
  const [labels, setLabels] = useState<Record<number, string | null>>({})

  const isId = (s: string) => UUID_RE.test(s) || NUM_RE.test(s)

  useEffect(() => {
    let alive = true
    async function run() {
      const next: Record<number, string | null> = {}
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i]
        if (!isId(seg)) continue
        const parent = segments[i-1] as Entity | undefined
        if (!parent) continue
        next[i] = await fetchLabel(parent, seg)
      }
      if (alive) setLabels(next)
    }
    run()
    return () => { alive = false }
  }, [segments.join("/")])

  const displayParts = useMemo(() => {
    return segments.map((seg, i) => {
      if (!isId(seg)) return seg
      const label = labels[i]
      return label ?? null // null => render nothing
    })
  }, [segments, labels])

  return displayParts
}
