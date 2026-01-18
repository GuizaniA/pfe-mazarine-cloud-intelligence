import db from "../utils/db.js";
import dayjs from '../utils/time.js'
import   {aggregateCalendarDayKey} from '../services/productionRecord.service.js'

import { aggregateMeasurements,listDailyWithGapFill,listMonthlyFromDaily ,listMonthlyByFieldFromDaily} from "../services/productionRecord.service.js"



export async function aggregateProductionRecords(req, res){

    const {measurementIds}=req.body
    
    if (!Array.isArray(measurementIds) || measurementIds.length === 0) {
        return res.status(400).json({ error: 'measurementIds  is required' });
    }
    
    try {
        const records = await aggregateMeasurements(measurementIds);
        return res.status(200).json(records);
      } catch (error) {
        console.error('Aggregation failed', error);
        return res.status(500).json({ error: error.message });
      }

}


export async function listProductionRecords(req, res) {
  
  try {
    const { wellId, from, to, page = 1, pageSize = 50, fillGaps = 'true' } = req.query

    if (!wellId || !from || !to) return res.status(400).json({ error: 'wellId, from, to required' })

      const { data, total } = await listDailyWithGapFill({
        wellId,
        from: from,
        to: to,
        page: Number(page),
        pageSize: Number(pageSize)
      })
      res.set('X-Total-Count', String(total))
      res.set('Access-Control-Expose-Headers', 'X-Total-Count');
      return res.status(200).json(data)

  } catch (error) {
    console.error('Listing production records failed', error)
    return res.status(500).json({ error: error.message })
  }
}


export async function getProductionRecordById(req, res) {

  const { recordId } = req.params;
  try {
    const record = await db.Connection.productionRecord.findUnique({
      where: { record_id: recordId }
    });

    if (!record) return res.status(404).json({ error: 'Not found' });

    return res.json(record);

  } catch (error) {
    console.error('Fetching production record failed', error);
    return res.status(500).json({ error: error.message });
  }

}

export async function listMonthlyProductionRecords(req, res) {
  try {
    const { wellId, from, to, page = 1, pageSize = 50 } = req.query
    if (!wellId || !from || !to) return res.status(400).json({ error: 'wellId, from, to required' })

    const { data, total } = await listMonthlyFromDaily({
      wellId,
      from,
      to,
      page: Number(page),
      pageSize: Number(pageSize)
    })
    
    res.set('X-Total-Count', String(total))
    res.set('Access-Control-Expose-Headers', 'X-Total-Count');
    return res.status(200).json(data)

  } catch (error) {
    console.error('Listing monthly production failed', error)
    return res.status(500).json({ error: error.message })
  }
}


export async function listMonthlyByField(req, res) {
  const { fieldId, from, to, page = 1, pageSize = 50 } = req.query
  if (!fieldId) return res.status(400).json({ error: 'fieldId is required' })
  try {
    const { data, total } = await listMonthlyByFieldFromDaily({
      fieldId, from, to, page: Number(page), pageSize: Number(pageSize)
    })
    res.set('X-Total-Count', total)
    res.set('Access-Control-Expose-Headers', 'X-Total-Count')
    return res.json(data)
  } catch (err) {
    console.error('listMonthlyByField error:', err)
    return res.status(500).json({ error: err.message })
  }
}


export async function processAggregation(req,res,next) {
try {
  const {wellId,calDayStr}=req.body || {}

  if (!wellId || !calDayStr){
    return res.status(400).json({ error: 'wellId and calDayStr (YYYY-MM-DD) are required' })
  }else{
    const result =await aggregateCalendarDayKey({wellId,calDayStr})
    res.json({ ok: true, result })
  }

} catch (error) {
  next(error)
}
  
}