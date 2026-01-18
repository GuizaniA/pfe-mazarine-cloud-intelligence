import { Router } from 'express';
import { verifyAuth } from '../middlewares/verifyAuth.js';
import { requirePermission } from '../middlewares/requirePermission.js';
import {aggregateProductionRecords,listProductionRecords,getProductionRecordById,listMonthlyProductionRecords,listMonthlyByField} from '../controllers/productionRecord.Controller.js';

const router = Router();

router.use(verifyAuth);

// Aggregate daily records from measurementIds
router.post('/aggregate',requirePermission('productionRecord.update'), aggregateProductionRecords);

// List daily production (paged + filters)
router.get('/',requirePermission('productionRecord.read'),listProductionRecords);
router.get('/monthly',requirePermission('productionRecord.read'), listMonthlyProductionRecords)
router.get('/monthlyByField',requirePermission('productionRecord.read'), listMonthlyByField)
// Get one daily record
router.get('/:recordId',requirePermission('productionRecord.read'),getProductionRecordById);

export default router;
