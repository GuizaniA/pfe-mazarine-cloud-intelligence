import { Router } from "express";
import { createField,deleteField,getFieldById,updateField,getFieldGeoJson,getFieldPersonnel,listFields } from "../controllers/field.Controller.js";
import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";


const router=Router();

//All field routes require a valid JWT
router.use(verifyAuth)

router.get('/',requirePermission('field.read'),listFields)

router.post('/',requirePermission('field.create'),createField);


  
  // Get a single field by ID (includes contour points and wells)
  // GET /fields/:fieldId
  router.get('/:fieldId',requirePermission('field.read'),getFieldById)
  
  // Update a field
  // PUT /fields/:fieldId
  router.put('/:fieldId',requirePermission('field.update'),updateField);
  
  // Delete a field (only allowed if no wells exist)
  // DELETE /fields/:fieldId
  router.delete('/:fieldId',requirePermission('field.delete'),deleteField);

  // Get users by field 
  // GET /fields/:fieldId/users
  router.get('/:fieldId/users',requirePermission('field.read'),getFieldPersonnel)
  
  // Get a field’s GeoJSON polygon
  // GET /fields/:fieldId/geojson
  router.get('/:fieldId/geojson',requirePermission('field.read'),getFieldGeoJson);
  
  export default router;
  