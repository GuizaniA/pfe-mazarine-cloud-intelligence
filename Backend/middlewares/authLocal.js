import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import db from '../utils/db.js'
import ENV from '../config/environment.js'

export async function authLocal(req,res,next) {
    try {

        const{email,password}=req.body

    if(!email || !password){
        return res.status(400).json({ error: 'Email and password are required.' });
    }

    //    email = email.trim().toLowerCase(); to normalize this in create/update user in userController

    let user=await db.Connection.user.findUnique({
        where:{email:email},
        include:{
            roles:{include:{permissions:true}},
            groups:{include:{roles:{include:{permissions:true}}}}
        }
    })


    // BOOTSTRAP ADMIN LOGIC when email=ADMIN_EMAIL and user.count=0
  if (!user && email === ENV.ADMIN_EMAIL) {
    const userCount=await db.Connection.user.count()
    if(userCount===0){
        const adminRole = await db.Connection.role.findUnique({ where: { name: 'admin' } });
        if (!adminRole) return res.status(500).json({ error: 'Admin role not found in database.' });
    
        const hashed = await bcrypt.hash(password, 10);
        user = await db.Connection.user.create({
          data: {
            email,
            password_hash: hashed,
            roles: { connect: { role_id: adminRole.role_id } }
          },
          include: { 
            roles: { include: { permissions: true } }, 
            groups:{include:{roles:{include:{permissions:true}}}}
        }
        });
    }
  }

    if(!user || !user.password_hash){
        return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if(user.is_active===false){
      return res.status(403).json({ error: 'Account is disabled.' });
    }


    const valid =await bcrypt.compare(password,user.password_hash)

    if(!valid){
        return res.status(403).json({ error: 'Invalid credentials.' })
    }

    //Create token and attach it to user

    // Aggregate direct roles + group roles into one unique set
    const roleSet = new Set();
    const permSet = new Set();

    // direct user roles
    for (const r of user.roles) {
      roleSet.add(r.name);
      for (const p of r.permissions) permSet.add(p.name);
    }
    // roles granted via groups
    for (const g of user.groups) {
      for (const r of g.roles) {
        roleSet.add(r.name);
        for (const p of r.permissions) permSet.add(p.name);
      }
    }

    // Build JWT payload
    const payload = {
      user_id:    user.user_id,
      roles:      Array.from(roleSet),
      permissions:Array.from(permSet),
      groups:     user.groups.map(g => g.name),
      token_version: user.token_version
    };

    const accessToken=jwt.sign(payload,ENV.JWT_SECRET,{expiresIn:'1h'})

    req.user=payload
    req.token=accessToken
    return next();   
        
    } catch (error) {
        console.error('authLocal error:', error);
        return res.status(500).json({ error: 'Internal server error during local auth.' });
    }
    
}


