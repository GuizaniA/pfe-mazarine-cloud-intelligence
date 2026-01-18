import db from '../utils/db.js' 
import jwt from 'jsonwebtoken'
import ENV from '../config/environment.js'
import { sendEmail } from '../services/emailService.js' 
import { inviteUserTemplate } from '../templates/emailTemplates.js'


/*
//create a user
export async function createUser_2(req,res) {

    const {username,email,phone,roleIds}=req.body
    
    if (!username || !email || !roleIds || !Array.isArray(roleIds) || roleIds.length === 0) {
        return res.status(400).json({ error: 'Username, email, and at least one role are required.' });
    }

    
    try {

        const roles=await db.Connection.role.findMany({
            where:{role_id:{in:roleIds}}
        })
    
        if(roles.length<roleIds.length){
            return res.status(400).json({ error: 'One or more roles are invalid.' });
        }
        
        const password=crypto.randomBytes(12).toString('base64url')

        const passwordHash=await bcrypt.hash(password,10)
    
        const user=await db.Connection.user.create({
            data:{
                username:username,
                email:email,
                password_hash:passwordHash,
                phone:phone, 
                roles: {
                    connect: roleIds.map(id => ({ role_id: id }))
                  }             
            }
        })
        
        //send eamil to new user with email , plain text passsword
        const { subject, html } = newUserWelcomeTemplate({ username, email, password });
        await sendEmail({ to: email, subject, html });

        return res.status(201).json({ message: 'User created successfully.', user });

    } catch (error) {
        console.error('create User error:', error);
        return res.status(500).json({ error: 'Internal server error creating user' });
    }
    
}
*/

//create user
export async function createUser(req, res) {
    
    const { email, roleIds=[],groupIds=[],fieldId,firstName,lastName,phone,jobTitle } = req.body

    if (!email ) {
        return res.status(400).json({ error: 'Email is required.' });
    }

    if ((!Array.isArray(roleIds) || roleIds.length === 0) && (!Array.isArray(groupIds) || groupIds.length === 0)) {
        return res.status(400).json({ error: 'Provide at least one role or one group.' });
    }

    try {


        // Validate roles (only if provided)
        let roles = [];
        if (roleIds.length) {
            roles = await db.Connection.role.findMany({
                where: { role_id: { in: roleIds } },
                select: { role_id: true, name: true },
            });
            
            if (roles.length < roleIds.length) {
                return res.status(400).json({ error: 'One or more roles are invalid.' });
            }
        }
        
        // Validate groups (only if provided) and load their roles to check effectiveness
        let groups = [];
        if (groupIds.length) {
            groups = await db.Connection.group.findMany({
                where: { group_id: { in: groupIds } },
                include: { roles: true },
            });
            if (groups.length < groupIds.length) {
                return res.status(400).json({ error: 'One or more groups are invalid.' });
            }
        }

        let existUser= await db.Connection.user.findUnique({
            where:{email:email}
        })
        
        if(existUser){
            return res.status(400).json({ error: 'User exists Already!' });
        }

      
        // Create the user with that hash
        const user = await db.Connection.user.create({
          data: {
            email:email,
            is_active:true,
            ...(roles.length ? { roles:  { connect: roles.map(r => ({ role_id: r.role_id })) } }: {}),
            ...(groups.length ? { groups: { connect: groups.map(g => ({ group_id: g.group_id }))}}: {}),
            ...(firstName?{first_name:firstName}:{}),
            ...(lastName?{last_name:lastName}:{}),
            ...(phone?{phone:phone}:{}),
            ...(jobTitle?{job_title:jobTitle}:{}),
            ...(fieldId?{field:{connect:{field_id:fieldId}}}:{})
          },
          include:{
            field: { select: { field_id: true, name: true } }, 
            roles: { select: { role_id: true, name: true } },
            groups:{select:{group_id:true,name:true}}   
          }
        });
      
        //  send a 'set password' link with temp token
        const token = jwt.sign({ user_id: user.user_id }, ENV.JWT_SECRET, { expiresIn: '15m' })

        const resetLink = `${ENV.FRONTEND_URL}/reset-password?token=${token}` 

        const displayName = [firstName, lastName].filter(Boolean).join(' ') || email;

        const { subject, html } = inviteUserTemplate({ resetLink, displayName })
        
        await sendEmail({ to: email, subject, html })
        
        return res.status(201).json({ message: 'User created; reset password email sent',user })

    } catch (error) {
        console.error('create User error:', error);
        return res.status(500).json({ error: 'Internal server error creating user' });
    }    
  }


//update user
export async function updateUser(req,res) {
    const{userId}=req.params
    const {email,phone,firstName,lastName,jobTitle,fieldId}=req.body

    if (!userId) {
        return res.status(400).json({ error: 'userId is required' });
      }

    try {

        const emailNormalized = typeof email === 'string' ? email.trim().toLowerCase() : undefined 

        const user=await db.Connection.user.update({
            where :{user_id:userId},
            data:{
                ...(phone?{phone}:{}),
                ...(emailNormalized?{email:emailNormalized}:{}),
                ...(firstName?{first_name:firstName}:{}),
                ...(lastName?{last_name:lastName}:{}),
                ...(jobTitle?{job_title:jobTitle}:{}),
                ...(fieldId?{field:{connect:{field_id:fieldId}}}:{})
            }
        })

        return res.status(200).json(user)

    } catch (error) {
        console.error('update user error:', error)
        if (error.code === 'P2025') {
            return res.status(404).json({ error: 'User not found' });
          }
      
          if (error.code === 'P2002') {
            return res.status(409).json({ error: 'Email already in use' });
          }
        return res.status(500).json({ error: 'Internal server error creating user' })       
    }    
}

// soft delete user:set a user inactive
export async function deleteUser(req,res) {
    const {userId}=req.params
    if(!userId){
        return res.status(400).json({ error: 'UserId is required!' });
    }
    try {
        const user=await db.Connection.user.findUnique({
            where:{user_id:userId},
            select: { user_id: true, is_active: true } 
        })

        if(!user){
            return res.status(404).json({ error: 'User Not Found!' })
        }

        if (user.is_active===false) {
            return res.status(400).json({ error: 'User already inactive.' });
          }

        await db.Connection.user.update({
            where: { user_id: userId },
            data: {
                is_active:false,
                token_version:{increment:1}
            }
          });

        return res.status(200).json({message:'User deleted successfully!'})

    } catch (error) {
        console.error('Delete user error:', error);
        return res.status(500).json({ error: 'Internal server error creating user' });   
    }
}

//restore user:set user active
export async function restoreUser(req,res) {
    const {userId}=req.params
    if(!userId){
        return res.status(400).json({ error: 'UserId required !' });
    }
    try {
        const user=await db.Connection.user.findUnique({
            where:{user_id:userId},
            select: { user_id: true, is_active: true } 
        })

        if(!user){
            return res.status(404).json({ error: 'User Not Found !' })
        }

        if (user.is_active===true) {
            return res.status(400).json({ error: 'User already active !' });
          }

        await db.Connection.user.update({
            where: { user_id: userId },
            data: {is_active:true,token_version:{increment:1}}
          });

        return res.status(200).json({message:'User restored successfully !'})

    } catch (error) {
        console.error('restored user error:', error);
        return res.status(500).json({ error: 'Internal server error creating user' });   
    }
}


//get all users
export async function getAllUsers(req,res){

    const { page,pageSize} = req.query;
    
    //Pagination:dynamic
    const pageParsed = parseInt(page) || 1;
    const take = Math.min(parseInt(pageSize) || 50, 100);
    const skip = (pageParsed - 1) * take;

    try{
        const total = await db.Connection.user.count()

        const users =await db.Connection.user.findMany({
            orderBy:{email:'asc'},
            take:take,
            skip:skip,
            include:{
                field:{select:{field_id:true, name:true}},
                roles:{select:{name:true}},
                groups:{select:{name:true,roles:{select:{name:true}}}}
            }
        });

        res.set('X-Total-Count', total) 

        res.set('Access-Control-Expose-Headers', 'X-Total-Count');
        return res.status(200).json(users)

    }catch(error){

        console.error('Error fetching users:', error);
        res.status(500).json({ error: 'Internal server error' });
        
    }
}

//find user by Id 
export async function getUserById(req,res){

    const {userId}=req.params
    try {
        const user= await db.Connection.user.findUnique({
            where:{user_id:userId},
            include:{
                field:{select:{field_id:true, name:true}},
                roles:{select:{name:true}},
                groups:{select:{group_id:true,name:true,roles:{select:{name:true}}}}
            }
        })

        if (!user) return res.status(404).json({ error: 'User not found' });

        return res.status(200).json(user);
        
    } catch (error) {
        console.error('Error fetching user:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
}

/*
//get users of a sepcific role 
export async function getUsersByRole(req,res) {
    const roleName=req.params.name

    try {
        const users=await db.Connection.user.findMany({
            where:{roles:{
             some:{
                name:roleName
             }
            }
            },
            select:{
                username:true,
                email:true
            }
        })
      
        return res.status(200).json(users);
    } catch (error) {
        console.error('Error fetching users by role:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
    
}
*/


//filter users 
export async function searchUsers(req, res) {
    const { role, email,field,firstName,lastName,isActive,jobTitle,group,page,pageSize} = req.query;

    //Pagination:dynamic
    const pageParsed = parseInt(page) || 1;
    const take = Math.min(parseInt(pageSize) || 50, 100);
    const skip = (pageParsed - 1) * take;
    //search filer to pass inside the ORM condition
    const filter={
        AND:[
            ...(role ? [{ roles: { some: { name: role } } }] : []),
            ...(group ? [{groups:{some:{name:group}} } ]: []),
            ...(email ? [{ email: { contains: email, mode: 'insensitive' } } ]: []),
            ...(field ? [{ field:{name:{contains:field,mode:'insensitive'}} } ]: []),
            ...(firstName ? [{ first_name: {contains:firstName,mode:'insensitive'}}] : []),
            ...(lastName ? [{ last_name: {contains:lastName , mode:'insensitive'}}] : []),
            ...(jobTitle ? [{ job_title: {contains:jobTitle,mode:'insensitive'}}] : []),
            ...(typeof isActive !== 'undefined' ? [{ is_active: isActive === 'true' }] : []),
        ]

    }


    try {

        //count total filtred rows for pagination 
        const total = await db.Connection.user.count({ where:filter });

      const users = await db.Connection.user.findMany({
        where:filter,

        select: {
            user_id:true,
            email: true,    
            phone:true,
            first_name:true,
            last_name:true,
            job_title:true,
            is_active:true,
            field:{select:{name:true}},
            roles: { select: { name: true } },
            groups:{select:{group_id:true,name:true}}

        },
        orderBy:{email:'asc'},
        take:take,
        skip:skip
      });
      res.set('X-Total-Count', total);
      res.set('Access-Control-Expose-Headers', 'X-Total-Count');
      res.status(200).json(users);
    } catch (error) {
      res.status(500).json({ error: 'Search failed' });
    }
  }

//get for a user his permissions
export async function getUserPermissions(req,res) {

    const {userId}=req.params

    try {
        const user=await db.Connection.user.findUnique({
            where:{user_id:userId},
            include:{
                roles:{include:{permissions:{select:{name:true}}}},
                groups:{include:{roles:{include:{permissions:{select:{name:true}}}}}}
            }
           
        })

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const userPermissions=new Set();

        for(const role of user.roles){
            for(const perm of role.permissions){
                userPermissions.add(perm.name)
            }
        }

        for (const group of user.groups) {
            for (const role of group.roles) {
              for (const permission of role.permissions) {
                userPermissions.add(permission.name);
              }
            }
          }

        return res.status(200).json({ 
            email:user.email,
            permissions: [...userPermissions] 
        });
    
    } catch (error) {
        console.error('Error fetching user permissions:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
    
}


// Get all roles assigned to user:direct+via groups
export async function getUserRoles(req,res) {
    const {userId}=req.params

    try {
        const user=await db.Connection.user.findUnique({
            where:{user_id:userId},
            include:{
                roles:{select:{name:true}},
                groups:{include:{roles:{select:{name:true}}}}
            },
        })

        if(!user){
            return res.status(400).json({error:'User Not  Found!'})
        }
        
        // flatten & dedupe
        const direct   = user.roles.map(r => r.name);
        const viaGroup = user.groups.flatMap(g => g.roles.map(r => r.name));
        const allRoles = Array.from(new Set([...direct, ...viaGroup]));

        res.status(200).json({
            directRoles: direct,
            groupRoles: viaGroup,
            allRoles:allRoles
        });
        

    } catch (error) {
        console.error("Error fetching roles:", error);
        res.status(500).json({ error: "Internal server error" });
    }
    
}   

//assign a role to a user
export async function assignRole(req,res) {

    const {userId}=req.params
    const {roleId}=req.body

    if (!userId || !roleId){
        return res.status(400).json({ error: "Both userId and roleId are required" });
    }
    try {

        //check if role exists
        const role=await db.Connection.role.findUnique({where:{role_id:roleId}})

        if (!role){
            return res.status(404).json({ error: "Role not found" });    
        }

        //check if user exists
        const user=await db.Connection.user.findUnique({
            where:{user_id:userId},
            include: { roles: true,
                groups: { include: { roles: true } } }
        })

        if (!user){
            return res.status(404).json({ error: "User not found" });
        }
        
        //check if user has already this role
        if (user.roles.some(r => r.role_id === roleId)) {
            return res.status(409).json({ error: 'User already has this role.' })
        }
        
        // 4) Check effective roles= direct+via groups to avoid redundant assignment
        const groupRoleIds = user.groups.flatMap(g => g.roles.map(r => r.role_id));
        if (groupRoleIds.includes(roleId)) {
            return res.status(409).json({ error: "User already has this role via group membership." }); 
        }

    //update user roles 
    const updatedUser=await db.Connection.user.update({
        where:{user_id:userId},
        data:{
            roles:{
                connect:{role_id:roleId}
            }
        },
        include:{
            roles:true,
            groups: { include: { roles: true } }   
        }        
    })

    res.status(200).json({
        message: "Role assigned successfully",
        user: {
          id: updatedUser.user_id,
          roles: updatedUser.roles.map(r => r.name) // return role names
        }
      });

    } catch (error) {
        console.error("Error assigning role:", error);
        res.status(500).json({ error: "Internal server error" });
    }

}

 
// revoke a role from user
export async function removeRole(req, res) {
    const { userId, roleId } = req.params;
  
    if (!userId || !roleId) {
      return res
        .status(400)
        .json({ error: "Both userId and roleId are required" });            
    }
  
    try {
   
      const user = await db.Connection.user.findUnique({                     
        where: { user_id: userId },
        include: {
          roles: true,
          groups: {                                                        
            include: { roles: { include: { permissions: true } } }
          }
        }
      });
  
      if (!user) {
        return res.status(404).json({ error: "User not found." });          
      }
  
      // Ensure the role is directly assigned
      const directRole = user.roles.find(r => r.role_id === roleId);      
      if (!directRole) {
        return res.status(404).json({ error: "Role not directly assigned to this user." });    
      }
  
      // Compute all roles (direct + via groups)
      const groupRoleIds = user.groups.flatMap(g => g.roles.map(r => r.role_id)); 
      const effectiveRoles = new Set([
        ...user.roles.map(r => r.role_id),
        ...groupRoleIds
      ]);                                                                
  
      if (effectiveRoles.size <= 1) {                                       
        return res.status(400).json({ error: "Cannot remove the last effective role from user." });
      }
  
      // Perform the role delete
      const updatedUser = await db.Connection.user.update({
        where: { user_id: userId },
        data: {
          roles: { disconnect: { role_id: roleId } }
        },
        include: { roles: true }
      });
  
      return res.status(200).json(updatedUser);  

    } catch (err) {
      console.error("Error removing role from user:", err);               
      return res
        .status(500)
        .json({ error: "Internal server error." });                      
    }
  }

//hard delete a User
export async function purgeUser(req, res) {
    const { userId } = req.params;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
  
    try {
     
      const user = await db.Connection.user.findUnique({
        where: { user_id: userId },
        select: { is_active: true },
      });
      if (!user){
        return res.status(404).json({ error: 'User not found' });

      } 


      const [requested, processed] = await Promise.all([
        db.Connection.intervention.count({ where: { requested_by: userId } }),
        db.Connection.intervention.count({ where: { processed_by: userId } }),
      ]);
      if (requested + processed > 0) {
        return res.status(409).json({
          error: 'Cannot purge user: intervention references exist. Reassign or remove them first.',
          counts: { requested, processed },
        });
      }
  
      // detach M2M then delete
      await db.Connection.$transaction(async (u) => {
        await u.user.update({
          where: { user_id: userId },
          data: { roles: { set: [] }, groups: { set: [] } },
        });
        await u.user.delete({ where: { user_id: userId } });
      });
  
      return res.status(200).json({ message: 'User purged' });
    } catch (e) {
      console.error('purgeUser error:', e);
      return res.status(500).json({ error: 'Internal server error' });
    }
  }
  

  export async function getCurrentUser(req, res) {

    const id = req.user.user_id
    console.log(id)
    try {
        const user = await db.Connection.user.findUnique({
            where: { user_id: id },
            select: {
              user_id:     true,
              email:       true,
              first_name:  true,
              last_name:   true,
              job_title:   true,
              
            }
          })
          if (!user) return res.sendStatus(404)
          res.json(user)
    } catch (error) {
        console.error("Error removing role from user:", error);
        return res.status(500).json({ error: "Internal server error." });       
    }

  }