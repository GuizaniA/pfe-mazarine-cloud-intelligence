
import { Router } from 'express';
import verifyInternal from '../middlewares/verifyInternal.js';
import { processUpload } from '../controllers/uploadRecord.Controller.js';
import {processAggregation} from '../controllers/productionRecord.Controller.js'
import { ingestForecastResults } from '../controllers/forecast.Controller.js'

const router = Router();

router.post('/uploads/:uploadId/process', verifyInternal, processUpload);
router.post('/aggregate',verifyInternal,processAggregation)
router.post('/forecast/ingest', verifyInternal, ingestForecastResults)
export default router;
