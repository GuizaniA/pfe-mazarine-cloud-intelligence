import db from '../utils/db.js'

export async function getAllRoles (req,res) {
    try {
        const roles=await db.Connection.role.findMany({
            select:{
                role_id:true,
                name:true,
                description:true
            }
        })

        return res.status(200).json(roles) 
    } catch (error) {
        console.error('Error fetching roles:', error);
        return res.status(500).json({ error: 'Internal server error' });
        
    }   
}

export async function getRoleById(req,res) {
    const {roleId}=req.params
    try {
        const role=await db.Connection.role.findUnique({
            where:{role_id:roleId},
            include: {
                permissions: { select: { permission_id: true, name: true } },
                _count: { select: { users: true } }
              }
        })

        if (!role) {
            return res.status(404).json({ error: 'Role not found' });
        }

        return res.status(200).json(role);

    } catch (error) {
        console.error('Error fetching roles:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}

export async function createRole(req,res) {
    const {name,description,permissionIds }=req.body

    if (!name || !description || !permissionIds  || permissionIds.length < 1) {
        return res.status(400).json({ error: 'Role name, description, and at least one permission is required'});
    }

    try {
        const role=await db.Connection.role.create({
            data:{
                name,
                description,
                permissions:{
                    connect:permissionIds.map(id => ({ permission_id: id }))
                }
            },
            include:{permissions:true}
        })
        res.status(201).json(role);

    } catch (error) {
        console.error('Role creation error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }

}

//update role fields name and description
export async function updateRole(req,res) {
    
    const {roleId}=req.params
    const {name, description}=req.body

    if(!roleId){
        return res.status(400).json({error:'Role id required'})
    }
    try {

        //check if role exists
        const role=await db.Connection.role.findUnique({
            where:{role_id:roleId},
            include: { users: { select: { user_id: true }, take: 1 } }
        })

        if(!role){
            return res.status(404).json({error:'Role Not Found'})
        }
        
        // Prevent update of seeded roles admin
        const PROTECTED_ROLES = ['admin'];
        if (PROTECTED_ROLES.includes(role.name)) {
            return res.status(403).json({error: `Cannot update protected role: ${role.name}`});
        }        

        const updatedRole=await db.Connection.role.update({
            where:{role_id:roleId},
            data:{
                ...(name ?{name}:{}), 
                ...(description ? { description }:{}) 
            }

        }) 

        return res.status(200).json({updatedRole})
        
    } catch (error) {
        if (error.code === 'P2002') {
            return res.status(409).json({ error: 'Role name already exists' });
        }
        console.error('Role update error:', error);
        res.status(500).json({ error: 'Internal server error' });       
    }
    
}

//delete a Role
export async function deleteRole(req,res) {

    const {roleId}=req.params

    if(!roleId){
        return res.status(400).json({error:'Role id required'})
    }

    try {

       // Check if role exists
       const role = await db.Connection.role.findUnique({
        where: { role_id: roleId },
        select: {
            name: true,
            _count: { 
                select: { users: true } 
            }
        }
    });

    if (!role) {
        return res.status(404).json({ error: 'Role not found' });
    }
    if(role._count.users>0){
        return res.status(409).json({error: `Role cannot be deleted - ${role._count.users} user(s) still have this role`})
    }

    // Prevent delete of seeded roles admin
    const PROTECTED_ROLES = ['admin'];
    if (PROTECTED_ROLES.includes(role.name)) {
        return res.status(403).json({error: `Cannot delete protected role: ${role.name}`});
    }
    
    //delete the role
    await db.Connection.role.delete({ 
        where: { role_id: roleId } 
    });
  

    return res.status(200).json({  message: `Role '${role.name}' deleted successfully`});

    } catch (error) {
        console.error('Role delete error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
    
}


export async function addPermission(req,res) {
    const { roleId } = req.params;         
    const { permissionId } = req.body;     

    if(!permissionId || !roleId){
        return res.status(400).json({error:'permission id and roleid are required!'})
    }

    try {
        //check if role exists
        const role=await db.Connection.role.findUnique({
            where:{role_id:roleId}
        })

        if(!role){
            return res.status(400).json({error:'role does not exist!'})
        }

        //check if role has already this permission 
        const existingPermission=await db.Connection.role.findFirst({
            where:{role_id:roleId,
                permissions:{some:{permission_id:permissionId}}
            }
        })
        if(existingPermission){
            return res.status(400).json({error:'role has already this permission !'})
        }

        const updatedRole=await db.Connection.role.update({
            where:{role_id:roleId},
            data:{
                permissions:{
                    connect:[{permission_id:permissionId}]
                }
            },
            include:{permissions:true}

        })
        
        return res.status(200).json(updatedRole);

    } catch (error) {
        console.error('Role update error:', error);
        res.status(500).json({ error: 'Internal server error' });
        
    }
}

export async function revokePermission(req,res) {

    const {roleId,permissionId}=req.params
    
    if(!roleId || !permissionId){
        return res.status(400).json({ error: 'RoleId and PermissionId are required'});
    }
    try {

        const role=await db.Connection.role.findFirst({
            where:{role_id:roleId,
                permissions:{some:{permission_id:permissionId}}
            },
            select:{name:true,_count:{select:{permissions:true}}}
        })

        if (!role){
            return res.status(400).json({ error: 'Role not found or Permission not assigned to this role!'});
        }

        if(role._count.permissions<=1){
            return res.status(400).json({ error: 'Role must have at least one permission, reassign first another permission!'});
        }
        
        // Prevent delete permission of seeded role admin
        const PROTECTED_ROLES = ['admin'];
        if (PROTECTED_ROLES.includes(role.name)) {
            return res.status(403).json({error: `Cannot delete protected role: ${role.name}`});
        }

        const updatedRole= await db.Connection.role.update({
            where:{role_id:roleId},
            data:{permissions:
                {disconnect:[{
                    permission_id:permissionId
                }]}},
            include:{permissions:true}
        })
        
      return res.status(200).json(updatedRole)

    } catch (error) {
        console.error('Role update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

export async function getUsersWithRole(req,res) {
    const {roleId}=req.params
    if(!roleId ){
        return res.status(400).json({ error: 'RoleId is required'});
    }
    try {
        const role=await db.Connection.role.findUnique({
            where:{role_id:roleId},
            include:{users:true}
        })

        return res.status(200).json(role)

    } catch (error) {
        console.error('Role update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

export async function getRolePermissions(req,res) {
    const {roleId}=req.params
    if(!roleId ){
        return res.status(400).json({ error: 'RoleId is required'});
    }
    try {
        const role=await db.Connection.role.findUnique({
            where:{role_id:roleId},
            include:{permissions:true}
        })

        return res.status(200).json(role)
        
    } catch (error) {
        console.error('Role update error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
    
}


//bulk update permissions
export async function replaceRolePermissions(req, res) {
    const { roleId }     = req.params;
    const { permissionIds } = req.body;   
  
    if (!roleId || !Array.isArray(permissionIds)) {
      return res.status(400).json({
        error: '`permissionIds` (array of IDs) and `roleId` are required'
      });
    }
  
    try {
      const updated = await db.Connection.role.update({
        where: { role_id: roleId },
        data: {
          permissions: {
            // “set” will disconnect old permissions, and connect exactly these
            set: permissionIds.map(id => ({ permission_id: id }))
          }
        },
        include: { permissions: { select: { permission_id: true, name: true } } }
      });
  
      return res.status(200).json(updated);
    } catch (err) {
      console.error('Bulk update permissions error:', err);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }