import { Router } from "express";
import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";
import { createWell,deleteWell,getWellById,getWellsGeoJson,listWells,updateWell,wellFilter } from "../controllers/well.Controller.js";

const router = Router();


router.use(verifyAuth);

// Return wells as GeoJSON FeatureCollection
router.get('/geojson',requirePermission('well.read'),getWellsGeoJson);


router.route('/')
    .get(requirePermission('well.read'),listWells)
    .post(requirePermission('well.create'),createWell)

router.route('/:wellId')
      .get(requirePermission('well.read'),getWellById)
      .put(requirePermission('well.update'),updateWell)
      .delete(requirePermission('well.delete'),deleteWell)


// Return filtered wells with selected fields
router.get('/filter',requirePermission('well.read'),wellFilter);

export default router;