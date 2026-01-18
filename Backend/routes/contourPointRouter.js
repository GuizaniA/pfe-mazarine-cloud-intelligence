import { Router } from "express";
import { createContourPoints,deleteContourPoint,updateContourPoint,listAllContourPoints,listContourPointsByField } from "../controllers/contourPoint.Controller.js";
import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";


const router = Router();

// All contour-point routes require a valid JWT
router.use(verifyAuth);

// List all contour points
// GET /contour-points/
router.get(
  '/',
  requirePermission('contourPoint.read'),
  listAllContourPoints
);

// List contour points for a given field
// GET /contour-points/field/:field_id
router.get(
  '/field/:field_id',
  requirePermission('contourPoint.read'),
  listContourPointsByField
);

// Bulk-create contour points
// POST /contour-points/
// body: { fieldId, points: [{ latitude, longitude, z? }, …] }
router.post(
  '/',
  requirePermission('contourPoint.create'),
  createContourPoints
);

// Update a single contour point
// PUT /contour-points/:pointId
router.put(
  '/:pointId',
  requirePermission('contourPoint.update'),
  updateContourPoint
);

// Delete a contour point
// DELETE /contour-points/:pointId
router.delete(
  '/:pointId',
  requirePermission('contourPoint.delete'),
  deleteContourPoint
);

export default router;