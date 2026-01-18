import { useState,useEffect } from "react";
import {getWellsGeoJson} from '@/services/well'
import type {FeatureCollection} from 'geojson'


export function useWellsGeoJson(fieldId?: string){
    const [data, setData] = useState<FeatureCollection | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<Error | null>(null)
    
    useEffect(() => {
      let alive = true
      setLoading(true)
  
      const params = fieldId && fieldId !== "all" ? { fieldId } : {}
      getWellsGeoJson(params)
        .then(fc => { if (alive) setData(fc) })
        .catch(err => { if (alive) setError(err as Error) })
        .finally(() => { if (alive) setLoading(false) })
  
      return () => { alive = false }
    }, [fieldId])
    
      return { data, loading, error }
    }
    