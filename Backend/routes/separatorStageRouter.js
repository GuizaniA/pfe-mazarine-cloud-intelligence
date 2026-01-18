import { Router } from "express";
import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";
import {createSeparatorStage,deleteSeparatorStage,getSeparatorStage,listSeparatorStages,updateSeparatorStage } from '../controllers/separatorStage.Controller.js'

const router=Router();

//All user routes require a valid JWT
router.use(verifyAuth)

// Read
router.get('/',requirePermission('separatorStage.read'),listSeparatorStages)
  
router.get('/:stage_id',requirePermission('separatorStage.read'),getSeparatorStage)
  
// Create
router.post('/',requirePermission('separatorStage.create'),createSeparatorStage)
  
// Update
router.put('/:stage_id',requirePermission('separatorStage.update'),updateSeparatorStage)
  
// Delete
router.delete('/:stage_id',requirePermission('separatorStage.delete'),deleteSeparatorStage)
  
export default router