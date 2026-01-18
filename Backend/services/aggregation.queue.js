
import { aggregateCalendarDayKey } from './productionRecord.service.js'
import env from '../config/environment.js'
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs'

/* old timer synchronized manual and csv input automatic aggregation
const timers = new Map() // key -> timeout

const KEY = (wellId, dayStr) => `cal:${wellId}:${dayStr}`

// debounce 3s per (wellId, day)
export function enqueueCalendarDay(wellId, calDayStr) {
  const key = KEY(wellId, calDayStr)
  clearTimeout(timers.get(key))
  timers.set(key, setTimeout(async () => {
    timers.delete(key)
    try {
      await aggregateCalendarDayKey({ wellId, calDayStr })
    } catch (error) {
      console.error('aggregateCalendarDayKey error', { wellId, calDayStr, error: error?.message })
    }
  }, 3000))
}
*/




const timers = new Map() // key -> timeout
const localPending = new Set()
const KEY = (wellId, dayStr/*, mode*/) => `cal:${wellId}:${dayStr}`




//SQS client 
let sqs = null

function sqsClient() {
  if (!sqs) {
    sqs = new SQSClient({ region: env.AWS_REGION })
  }
  return sqs
}


function enableFifo() {
  return String(env.USE_SQS_AGGREGATE).toLowerCase() === 'true' && !!env.AGGREGATE_FIFO_URL
}



/**
 * mode:
 *  - 'sync'  : run inline (for UI field data manual input)
 *  - 'async' : debounce (for field data CSV/bursts). 
 * If omitted, defaults to 'async' (current behavior).
 */
export async function enqueueCalendarDay(wellId, calDayStr, mode = 'async') {
  const key = KEY(wellId, calDayStr)

  if (mode === 'sync') {
    try {

      await aggregateCalendarDayKey({ wellId, calDayStr })
    } catch (error) {
      console.error('aggregateCalendarDayKey (sync) error', { wellId, calDayStr, error: error?.message })
    }
    return
  }


  if (enableFifo()) {
    try {
      const body = JSON.stringify({ wellId, calDayStr })

      const dedup = `agg:${wellId}:${calDayStr}:${Date.now()}:${Math.random().toString(36).slice(2)}`
      await sqsClient().send(new SendMessageCommand({
        QueueUrl: env.AGGREGATE_FIFO_URL,
        MessageBody: body,
        MessageGroupId: `agg:${wellId}`,            // ordered per well
        MessageDeduplicationId: dedup               // UNIQUE → no SQS dedup
      }))

      // One-shot local fallback (idempotent): if Lambda→HTTP flakes, we still persist.
      if (!timers.get(key)) {
        timers.set(key, setTimeout(async () => {
          timers.delete(key)
          try { await aggregateCalendarDayKey({ wellId, calDayStr }) } catch { }
        }, 5000))
      }
   
    return
  } catch (error) {
    console.error('aggregate enqueue FIFO error', { wellId, calDayStr, error: error?.message })
  }
}


// ASYNC: debounce per (well, day)
/* old sync code to memory enqueu for aggregation in CASE SQS fail*/

if (localPending.has(key)) return; // prevents sqs to re-schedule
localPending.add(key)

clearTimeout(timers.get(key))

timers.set(key, setTimeout(async () => {
  timers.delete(key)
  try {
    await aggregateCalendarDayKey({ wellId, calDayStr })
  } catch (error) {
    console.error('aggregateCalendarDayKey (debounced) error', { wellId, calDayStr, error: error?.message })
  } finally {
    localPending.delete(key)
  }
}, 3000))
  


}