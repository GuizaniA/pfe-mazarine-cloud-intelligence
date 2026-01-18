import { Router } from "express";
import { getAllRoles,createRole,deleteRole,getRoleById,updateRole,addPermission,getRolePermissions,getUsersWithRole,replaceRolePermissions,revokePermission } from "../controllers/role.Controller.js";
import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";


const router=Router();

//All user routes require a valid JWT
router.use(verifyAuth)

router.route('/')
      .get(requirePermission('role.read'),getAllRoles)
      .post(requirePermission('role.create'), createRole) 


router.route('/:roleId')
      .get(requirePermission('role.read'),  getRoleById)
      .put(requirePermission('role.update'), updateRole)
      .delete(requirePermission('role.delete'), deleteRole);


router.get('/:roleId/users',requirePermission('role.read'),getUsersWithRole);


router.get('/:roleId/permissions',requirePermission('role.read'),getRolePermissions);

// Add a single permission
router.post('/:roleId/permissions',requirePermission('role.update'),addPermission);

// Remove a single permission
router.delete('/:roleId/permissions/:permissionId',requirePermission('role.update'),revokePermission);

// Replace all permissions in bulk
router.put('/:roleId/permissions',requirePermission('role.update'),replaceRolePermissions);

export default router;