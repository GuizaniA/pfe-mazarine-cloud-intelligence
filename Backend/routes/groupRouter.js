import { Router } from "express";
import { createGroup,addUserToGroup,assignRoleToGroup,deleteGroup,getGroupById,listGroups,removeRoleFromGroup,removeUserFromGroup,updateGroup,getGroupPermissions } from "../controllers/group.Controller.js";
import { verifyAuth } from "../middlewares/verifyAuth.js";
import { requirePermission } from "../middlewares/requirePermission.js";


const router=Router()

router.use(verifyAuth)


router.route('/')
      .get(requirePermission('group.read'),listGroups)
      .post(requirePermission('group.create'),createGroup)
  
router.route('/:groupId')
      .get(requirePermission('group.read'),getGroupById)
      .put(requirePermission('group.update'),updateGroup)
      .delete(requirePermission('group.delete'),deleteGroup)
      
      
router.get('/:groupId/permissions',requirePermission('group.read'),getGroupPermissions)
router.post('/:groupId/roles',requirePermission('group.update'),assignRoleToGroup)
  
router.delete('/:groupId/roles/:roleId',requirePermission('group.update'),removeRoleFromGroup)
  
router.post('/:groupId/users/:userId',requirePermission('group.update'),addUserToGroup)
  
router.delete('/:groupId/users/:userId',requirePermission('group.update'),removeUserFromGroup)
  
export default router;