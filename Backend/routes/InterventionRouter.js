import { Router } from "express";
import { getInterventionById,approveIntervention,cancelIntervention,completeIntervention,createIntervention,getInterventionStats,listInterventions,rejectIntervention,updateIntervention } from "../controllers/intervention.Controller.js";

import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";

const router=Router()

router.use(verifyAuth)


router.route('/')
      .get(requirePermission('intervention.read'),listInterventions)   
      .post(requirePermission('intervention.create'), createIntervention)


router.get('/stats',  requirePermission('intervention.read'),   getInterventionStats)
router.get('/:interventionId',requirePermission('intervention.read'),getInterventionById)

//Update Intervention(only when PENDING) 
router.put( '/:interventionId',requirePermission('intervention.update'),updateIntervention)

//Approve Intervention
router.post('/:interventionId/approve',requirePermission('intervention.approve'),approveIntervention)

// Reject Intervention
router.post( '/:interventionId/reject',requirePermission('intervention.reject'),rejectIntervention)

// Cancel Intervention
router.post( '/:interventionId/cancel',requirePermission('intervention.cancel'),cancelIntervention)

// Complete (after report exists)
router.post('/:interventionId/complete',requirePermission('intervention.complete'),completeIntervention)

export default router