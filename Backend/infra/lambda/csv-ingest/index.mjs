export const handler = async (event) => {

    const base = process.env.BACKEND_BASE_URL;          
    const token = process.env.INGEST_WEBHOOK_SECRET; 

    if (!base || !token) throw new Error("Missing env");

    const failures = [];
  
    for (const rec of event.Records ?? []) {
      try {

        const body = JSON.parse(rec.body);
        const url = `${base.replace(/\/$/, "")}/internal/uploads/${body.uploadId}/process`;
        const res = await fetch(url, {
          method: "POST",
          headers: { "x-internal-token": token }
        });
        if (!res.ok) {
          const t = await res.text().catch(() => '');
          
          // throw to let SQS retry/redrive
          throw new Error(`Process failed ${res.status}`);
        }
        
      } catch (error) {
        console.error('Record failed', { id: rec.messageId, error: error?.message });
        failures.push({ itemIdentifier: rec.messageId }); 
      }

    }
    return { batchItemFailures: failures }
  };
  