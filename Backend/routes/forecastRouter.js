import {Router} from "express"

import {createForecastJob,getForecastResults,getForecastRunByTimestamp,getForecastJobStatus,listForecastRuns} from "../controllers/forecast.Controller.js"

import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";


const router=Router();

//All field routes require a valid JWT
router.use(verifyAuth)


router.post('/jobs', requirePermission('forecastResult.create'), createForecastJob)
router.get('/jobs',  requirePermission('forecastResult.read'),  listForecastRuns)
router.get('/jobs/:runTimestamp', requirePermission('forecastResult.read'), getForecastRunByTimestamp)
router.get('/results', requirePermission('forecastResult.read'), getForecastResults)
router.get('/jobs/:runId/status', requirePermission('forecastResult.read'), getForecastJobStatus)
export default router