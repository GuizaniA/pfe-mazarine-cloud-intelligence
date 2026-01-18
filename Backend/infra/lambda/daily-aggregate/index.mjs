
export const handler = async (event) => {
    const base = process.env.BACKEND_BASE_URL
    const token = process.env.INGEST_WEBHOOK_SECRET

    if (!base || !token) {
      throw new Error('Missing BACKEND_BASE_URL or INGEST_WEBHOOK_SECRET')
    }
    
    const failures=[];

    for (const rec of event.Records ?? []) {

      try {
        const body = JSON.parse(rec.body || '{}')
        const { wellId, calDayStr } = body
        if (!wellId || !calDayStr) {
          console.log('message error from SQS', { body })
          continue
        }
    
        const url = `${base.replace(/\/$/, '')}/internal/aggregate`
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-internal-token': token
          },
          body: JSON.stringify({ wellId, calDayStr })
        })

        if (!resp.ok) {
          const txt = await resp.text().catch(() => '')
          throw new Error(`Aggregate call failed ${resp.status}: ${txt}`)
        }
        
      } catch (error) {
        console.error('Record failed', { id: rec.messageId, error: error?.message });
        failures.push({ itemIdentifier: rec.messageId }); 
      }

    }
  
    return { batchItemFailures: failures };
  }
  