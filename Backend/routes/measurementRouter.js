import { Router } from 'express';
import { verifyAuth } from '../middlewares/verifyAuth.js';
import { requirePermission } from '../middlewares/requirePermission.js';
import {
  getMeasurements,
  getMeasurementById,
  createMeasurements,
  updateMeasurements,
  deleteMeasurement,lastDaySeries
} from '../controllers/measurement.Controller.js';

const router = Router();

router.use(verifyAuth);

// List / filter measurements (paged)
router.get('/',requirePermission('measurement.read'),getMeasurements);

router.get('/last-day-series', requirePermission('measurement.read'), lastDaySeries)

// Fetch one by id
router.get('/:measurementId',requirePermission('measurement.read'),getMeasurementById);

// Bulk create manual measurements
router.post('/',requirePermission('measurement.create'),createMeasurements);

// Bulk update manual measurements
router.put('/',requirePermission('measurement.update'),updateMeasurements);

// Delete one measurement
router.delete('/:id',requirePermission('measurement.delete'),deleteMeasurement);

export default router;
