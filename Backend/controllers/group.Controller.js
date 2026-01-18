import db from '../utils/db.js'

// create a new local group (external_id = null)
export async function createGroup(req, res) {
    const {name,description,roleIds}=req.body
    if(!name || !Array.isArray(roleIds) || roleIds.length === 0){
        return res.status(400).json({error:'Group name and at least one role are required !'})
    }

    try {
        const roles=await db.Connection.role.findMany({
            where:{ role_id: {in: roleIds}}
        })

        if(roles.length<roleIds.length){
            return res.status(400).json({ error: 'One or more roles are invalid.' });
        }

        const group =await db.Connection.group.create({
            data:{
                name:name,
                description:description,
                roles:{connect:roleIds.map(id=>({role_id:id}))}
            },
            include:{roles:true}

        })
        return res.status(200).json(group)
    } catch (error) {
        console.error('group creation error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }

  }
  
  // update a group’s metadata (name/description)
export async function updateGroup(req, res) {

    const { groupId }=req.params
    const { name,description }=req.body
    if(!name || !groupId){
        return res.status(400).json({error:'group name and gourpId are required'})
    }

    try {
        const group=await db.Connection.group.update({
            where:{group_id:groupId},
            data:{
                ...(name?{name:name}:{}),
                ...(description?{description:description}:{})
            }
        })
        return res.status(200).json(group)
    } catch (error) {
        console.error('group update error:', error);
        return res.status(500).json({ error: 'Internal server error' });       
    }

  }

  // delete a group (only if no users  still linked)
export async function deleteGroup(req, res) {

    const { groupId }=req.params
    
    if( !groupId){
        return res.status(400).json({error:'gourpId iis required'})
    }

    try {
        const group=await db.Connection.group.findUnique({
            where:{group_id:groupId},
            select:{_count:{select:{users:true}}}
        })
        if(!group){
            return res.status(400).json({error:'gourp not found!'})
        }
        
        // Count ACTIVE members only
        const activeMembers = await db.Connection.user.count({
            where: {
                is_active: true,
                groups: { some: { group_id: groupId } },
            },
        });
        
        if (activeMembers > 0) {
            return res.status(409).json({error: 'can not delete group containing ACTIVE users !',activeMembers,});
      }
  
        await db.Connection.group.delete({
            where:{group_id:groupId}
        })

        return res.status(200).json({message:'group deleted successfully!'})
    } catch (error) {
        console.error('group delete error:', error);
        return res.status(500).json({ error: 'Internal server error' });  
    }

  }

  // assign one or more roles to a group
export async function assignRoleToGroup(req, res) {

    const { groupId }=req.params
    const { roleIds }=req.body

    if(!groupId || !Array.isArray(roleIds) || roleIds.length === 0){
        return res.status(400).json({error:'group Id and role are required!'})
    }

    try {

        const group=await db.Connection.group.findUnique({
            where:{group_id:groupId},
            include:{roles:true}
        })

        if(!group){
            return res.status(404).json({ error: 'group not found!' });
        }

        const roles=await db.Connection.role.findMany({
            where:{ role_id: { in: roleIds }}
        })

        if(roles.length < roleIds.length){
            return res.status(400).json({ error: 'One or more roles are invalid' });
        }
       
        // Filter out roles already connected
        const toConnect = roleIds.filter(id => !group.roles.some(r => r.role_id === id)).map(id => ({ role_id: id }));
       
        if (toConnect.length > 0) {
            await db.Connection.group.update({
                where: { group_id: groupId },
                data: { roles: { connect: toConnect } }
            });
        }
        
        // return updated group with roles
        const updated = await db.Connection.group.findUnique({
            where: { group_id: groupId },
            include: { roles: true,users:true }
        });

        return res.status(200).json(updated)

    } catch (error) {
        console.error('group add roles error:', error);
        return res.status(500).json({ error: 'Internal server error' });  
    }

  }


  // revoke a role from a group
export async function removeRoleFromGroup(req, res) {

    const { groupId,roleId }=req.params
    if(!groupId || !roleId){
        return res.status(400).json({error:'group Id and role Id are required!'})
    }
    try {
        const group=await db.Connection.group.findUnique({
            where:{group_id:groupId},  
            include:{roles:true}           
        })

        if (!group ){
            return res.status(404).json({error:'group not found!'})
        }

        const member=group.roles.find(r=>r.role_id===roleId)
        if(!member){
            return res.status(404).json({error:'role  not found!'})
        } 

        if(group.roles.length>1){
            const updatedGroup=await db.Connection.group.update({
                where:{group_id:groupId},
                data:{roles:{disconnect:{role_id:roleId}}},
                include:{roles:true,users:true}
            })
            return res.status(200).json(updatedGroup)
        }else{
            return res.status(404).json({error:'can not delete last role from group!'})
        }  

    } catch (error) {
        console.error('group revoke role error:', error);
        return res.status(500).json({ error: 'Internal server error' });  
    }

  }


  // add a user (local or SSO) to a group
export async function addUserToGroup(req, res) {

    const { groupId,userId }=req.params
    
    if(!groupId || !userId){
        return res.status(400).json({error:'group Id and user Id are required!'})
    }
    try {

        const group=await db.Connection.group.findUnique({
            where:{group_id:groupId},
            include:{users:true}        
        })

        if (!group ){
            return res.status(404).json({error:'group not found!'})
        }


        const alreadyMember = group.users.some(u => u.user_id === userId); 
        if(alreadyMember){
            return res.status(409).json({error:'user already belongs to the group!'})
        }

        const updatedGroup=await db.Connection.group.update({
            where:{group_id:groupId},
            data:{
                users:{connect:{user_id:userId}}
            },
            include: { users: true ,roles:true} 
        })

        return res.status(200).json(updatedGroup)
    
    } catch (error) {
        console.error('group add user error:', error);
        return res.status(500).json({ error: 'Internal server error' });  
    }
}
  
  // remove a user from a group
  export async function removeUserFromGroup(req, res) {

    const { groupId,userId }=req.params
    
    if(!groupId || !userId){
        return res.status(400).json({error:'group Id and user Id are required!'})
    }

    try {

        const group=await db.Connection.group.findUnique({
            where:{group_id:groupId},
            include:{users:true}        
        })

        if (!group ){
            return res.status(404).json({error:'group not found!'})
        }

        const isMember  = group.users.some(u => u.user_id === userId); 
        if(!isMember ){
            return res.status(409).json({error:'user is not member of the group!'})
        }

        const updatedGroup=await db.Connection.group.update({
            where:{group_id:groupId},
            data:{
                users:{disconnect:{user_id:userId}}
            },
            include: { users: true,roles:true } 
        })

        return res.status(200).json(updatedGroup)

    } catch (error) {
        console.error('group revoke user error:', error);
        return res.status(500).json({ error: 'Internal server error' });  
    }

  }
  
  // list all groups (imported + local) with roles/users
  export async function listGroups(req, res) {
    try {
        const group= await db.Connection.group.findMany({
            orderBy:{name:'asc'},
            include:{
                roles:true,
                users:true
            }            
        })

        return res.status(200).json(group)

    } catch (error) {
        console.error('fetch group error:', error)
        return res.status(500).json({ error: 'Internal server error' })  
    }
  }
  
  // get one group’s details & members/roles
  export async function getGroupById(req, res) {

    const {groupId}=req.params
    
    if(!groupId ){
        return res.status(400).json({error:'group Is are required!'})
    }

    try {
        
        const group=await db.Connection.group.findUnique({
            where:{group_id:groupId},
            include:{
                roles:true,
                users:true
            }
        })

        return res.status(200).json(group)
        
    } catch (error) {
        console.error('fetch group error:', error)
        return res.status(500).json({ error: 'Internal server error' })  
    }

  }
  

  //  getGroupPermissions:effective  permissions 
export async function getGroupPermissions(req, res) {
    const { groupId } = req.params;
    if (!groupId) {
      return res.status(400).json({ error: 'groupId is required' });
    }
  
    try {
      const group = await db.Connection.group.findUnique({
        where: { group_id: groupId },
        include: {
          roles: {
            include: { permissions: true } 
          }
        }
      });
  
      if (!group) {
        return res.status(404).json({ error: 'group not found!' });
      }
  
      
      const byName = new Map();
      for (const role of group.roles) {
        for (const p of role.permissions) {
          if (!byName.has(p.name)) byName.set(p.name, p);
        }
      }
  
      const permissions = Array.from(byName.values())
        .map(p => ({ permission_id: p.permission_id, name: p.name, description: p.description }))
        .sort((a, b) => a.name.localeCompare(b.name));
  
      return res.status(200).json({
        group_id: group.group_id,
        name: group.name,
        external_id: group.external_id ?? null,
        roles: group.roles.map(r => ({ role_id: r.role_id, name: r.name })), 
        permissions,                     
        permissionNames: permissions.map(p => p.name) 
      });
    } catch (error) {
      console.error('group permissions error:', error);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }