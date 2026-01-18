import { Router } from "express";
import { createUser,updateUser,deleteUser,restoreUser,getAllUsers,getUserById,searchUsers,getUserPermissions,getUserRoles,assignRole,removeRole,getCurrentUser,purgeUser } from "../controllers/user.Controller.js";

import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";


const router=Router();

//All user routes require a valid JWT
router.use(verifyAuth)

//fetch current user used by the UI
router.get('/me', getCurrentUser)


router.get('/search',requirePermission('user.read'),searchUsers)

router.route('/')
      .get(requirePermission('user.read'),getAllUsers)
      .post(requirePermission('user.create'),createUser)

router.route('/:userId')
      .get(requirePermission('user.read'),getUserById)
      .put(requirePermission('user.update'),updateUser)
      .delete(requirePermission('user.delete'),deleteUser)
      

router.delete('/:userId/purge', requirePermission('user.delete'), purgeUser)

router.post('/:userId/restore',requirePermission('user.update'),restoreUser)

router.get('/:userId/permissions',requirePermission('user.read'),getUserPermissions)

router.get('/:userId/roles',requirePermission('user.read'),getUserRoles)

router.post('/:userId/roles',requirePermission('user.update'),assignRole)

router.delete('/:userId/roles/:roleId',requirePermission('user.update'),removeRole)



export default router



