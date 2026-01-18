import { useState,useEffect } from "react";
import {getFieldGeoJson,getFields} from '@/services/field'
import type {Field} from '@/services/field'
import type {FeatureCollection} from 'geojson'

export function useFieldsGeoJson(){
    const [data, setData] = useState<FeatureCollection | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<Error | null>(null)

    useEffect(() => {
        async function fetchAll() {
          try {
            const fields: Field[] = await getFields()

            const fieldGeojsons  = await Promise.allSettled(
              fields.map(async (f) => await getFieldGeoJson(f.field_id))
            )

            const allFeatures = fieldGeojsons.flatMap(result => {
              if (result.status === 'fulfilled' && 
                  result.value?.features?.length > 0) {
                  return result.value.features
              }
              return []
          })

            setData({ type: 'FeatureCollection', features:allFeatures })
          } catch (err) {
            setError(err as Error)
          } finally {
            setLoading(false)
          }
        }
        fetchAll()
      }, [])
    
      return { data, loading, error }
    }