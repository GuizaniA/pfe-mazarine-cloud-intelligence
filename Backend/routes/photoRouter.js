
import { Router } from 'express';
import { verifyAuth } from '../middlewares/verifyAuth.js';
import { requirePermission } from '../middlewares/requirePermission.js';
import { getInterventionReportPhotos,uploadInterventionReportPhoto,deleteInterventionReportPhotos,updateInterventionReportPhoto,uploadReportPhotoDirect } from '../controllers/photo.Controller.js';
import upload from '../middlewares/multerConfig.js'

const router = Router();
router.use(verifyAuth);

router.post('/interventions/:interventionId/presign',requirePermission('interventionReport.create'),uploadInterventionReportPhoto);

router.get('/reports/:reportId',requirePermission('interventionReport.read'),getInterventionReportPhotos);

// Update (replace one photo)
router.put('/reports/:reportId',requirePermission('interventionReport.update'),updateInterventionReportPhoto);
  
  // Delete (remove one photo)
  router.delete('/reports/:reportId',requirePermission('interventionReport.update'),deleteInterventionReportPhotos);
  
  
  router.post('/reports/:reportId/upload', requirePermission('interventionReport.update'), upload('file', 100 * 1024 * 1024, 1),uploadReportPhotoDirect)



export default router;
