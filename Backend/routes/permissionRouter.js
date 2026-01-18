import { Router } from "express";
import {getAllPermissions,getPermissionById} from '../controllers/permission.Controller.js'
import {verifyAuth} from '../middlewares/verifyAuth.js'
import { requirePermission }  from '../middlewares/requirePermission.js'

const router=Router();

//All user routes require a valid JWT
router.use(verifyAuth)

router.route('/').get(requirePermission('permission.read'),getAllPermissions)
router.route('/:permissionId').get(requirePermission('permission.read'),getPermissionById)


export default router;