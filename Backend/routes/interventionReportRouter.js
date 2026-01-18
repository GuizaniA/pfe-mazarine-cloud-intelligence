import { Router } from "express";
import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";
import { createReport,deleteReport,getReportByIntervention,updateReport,exportReportPdf } from "../controllers/InterventionReport.Controller.js";



const router=Router()

router.use(verifyAuth)

// Create a new report
// POST /intervention-reports
router.post('/',requirePermission('interventionReport.create'),createReport);
  
// Get the report for a given intervention
// GET /intervention-reports/intervention/:interventionId
router.get('/intervention/:interventionId',requirePermission('interventionReport.read'),getReportByIntervention);
  
// Update a report by its ID
// PUT /intervention-reports/:reportId
  router.put('/:reportId',requirePermission('interventionReport.update'),updateReport);
  
// Delete a report by its ID
// DELETE /intervention-reports/:reportId
router.delete('/:reportId',requirePermission('interventionReport.delete'),deleteReport);

router.get('/:reportId/export.pdf', requirePermission('interventionReport.read'), exportReportPdf);  

export default router;

