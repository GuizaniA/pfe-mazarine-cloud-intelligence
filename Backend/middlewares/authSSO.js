import passport from "passport";
import { Strategy as SamlStrategy } from "@node-saml/passport-saml";
import jwt from 'jsonwebtoken';
import db from "../utils/db.js";
import ENV from '../config/environment.js';


const samlOK = Boolean(
  ENV.SAML_ENTRY_POINT &&
  ENV.SAML_ISSUER &&
  ENV.SAML_CALLBACK_URL &&
  ENV.SAML_CERT &&
  ENV.SAML_SP_PRIVATE_KEY
)

if (samlOK){
const samlStrategy=new SamlStrategy(
    {
        // IdP settings (unchanged):
        entryPoint:    ENV.SAML_ENTRY_POINT,   //  https://sso.jumpcloud.com/saml2/…
        issuer:        ENV.SAML_ISSUER,        // our API Entity ID
        callbackUrl:   ENV.SAML_CALLBACK_URL,  // ACS endpoint
        cert:          ENV.SAML_CERT,          // JumpCloud’s PUBLIC cert for verifying responses
        
        // If admin require JumpCloud to verify app AuthNRequest signature,
        // supply SP’s private key 
        privateKey:         ENV.SAML_SP_PRIVATE_KEY,  // SP’s PRIVATE key (PEM)
        signatureAlgorithm: 'rsa-sha256',             // use a hash
        
        // If admin encrypt assertions,supply:
        // decryptionPvk: ENV.SAML_SP_PRIVATE_KEY,

    },
    
    // Verify callback: runs when SAML Response is validated.
    // `profile` contains the SAML attributes (email, groups ...).
    async (profile,done)=>{
        try {
            // Extract user identity from SAML profile /
            // JumpCloud user identifier is email
            const email=profile.nameID
            if(!email){
                return done(new Error('No NameID in SAML assertion'));
            }
            
            // Find or create the user in the DB

            let user=await db.Connection.user.findUnique({
                where:{email:email},
                include:{
                    roles:{include:{permissions:true}},
                    groups:{include:{roles:{include:{permissions:true}}}}

                }
            })

            if(!user){
                user=await db.Connection.user.create({
                    data:{
                      email:email,
                      password_hash:null,
                      sso_provider_id:email
                    },
                    include:{
                        roles:{include:{permissions:true}},
                        groups:{include:{roles:{include:{permissions:true}}}}
                    }
                })
                console.log(`SSO_user created ${email}`);
            }

             //user exists check if he is active otherwise stop SSO login
            if(user.is_active===false){
              return done(new Error('Account is disabled'))
            }
        

            // Sync JumpCloud groups from the SAML attributes
            const rawGroups=profile['Groups'] || profile['memberOf'] || [];
            const groupNames = Array.isArray(rawGroups) ? rawGroups : [rawGroups];
            
            for (const grpName of groupNames) {
                let grp = await db.Connection.group.findUnique({ where: { external_id: grpName } });
                if (!grp) {
                  //  Avoid UNIQUE(Group name in the schema) collision: check by name
                  const byName = await db.Connection.group.findUnique({ where: { name: grpName } });
                  if (byName) {
                    // adopt the local group as the SSO group
                    if (!byName.external_id) {
                      grp = await db.Connection.group.update({
                        where: { group_id: byName.group_id },
                        data:  { external_id: grpName },
                      });
                    } else {
                      // same name already mapped to some external_id  – just use it
                      grp = byName;
                    }
                  } else {
                    //  if no name collision create new
                    try {
                      grp = await db.Connection.group.create({
                        data: { name: grpName, external_id: grpName },
                      });
                    } catch (error) {
                      console.log(`SSO: can not create group ${grpName}`);
                      if (error.code !== 'P2002') 
                      throw error;
                    }
                  }
                }

                // connect user to group 
                try {
                  await db.Connection.user.update({
                    where: { user_id: user.user_id },
                    data: { groups: { connect: { group_id: grp.group_id } } }
                  });
                } catch (e) {
                  console.log(`SSO: imported group ${grpName}`);
                  if (e.code !== 'P2002') 
                  throw e;
                }
                
                // make sure each group has at least the guest role
                const g = await db.Connection.group.findUnique({
                  where: { group_id: grp.group_id },
                  include: { roles: true }
                });
                if (g.roles.length === 0) {
                  const guest = await db.Connection.role.findUnique({ where: { name: 'guest' } });
                  if (guest) {
                    await db.Connection.group.update({
                      where: { group_id: grp.group_id },
                      data: { roles: { connect: { role_id: guest.role_id } } }
                    });
                    console.log(`SSO: assigned guest role to group ${grpName}`);
                  }
                }
              }

      // Guarantee the user has at least guest role if still no roles
      if (user.roles.length === 0) {
        await db.Connection.user.update({
          where: { user_id: user.user_id },
          data: { roles: { connect: { name: 'guest' } } }
        });
      }

      //Re-fetch user with updated roles/groups
      user = await db.Connection.user.findUnique({
        where: { user_id: user.user_id },
        include: {
          roles: { include: { permissions: true } },
          groups: { include: { roles: { include: { permissions: true } } } }
        }
      });

      //  Aggregate roles & permissions
      const roleSet = new Set();
      const permSet = new Set();
      for (const r of user.roles) {
        roleSet.add(r.name);
        for (const p of r.permissions) permSet.add(p.name);
      }
      for (const g of user.groups) {
        for (const r of g.roles) {
          roleSet.add(r.name);
          for (const p of r.permissions) permSet.add(p.name);
        }
      }

      //Issue JWT with user_id, roles, permissions, groups
      const payload = {
        user_id:    user.user_id,
        roles:      Array.from(roleSet),
        permissions:Array.from(permSet),
        groups:     user.groups.map(g => g.name),
        token_version: user.token_version
      };
      
      return done(null, payload);

    } catch (error) {
            return done(error);
        }
    }
)


passport.use('saml', samlStrategy);

}

//  Initiate SSO (redirect to JumpCloud) 
export const initiateSSO = passport.authenticate("saml", {session: false});

export function authSSO(req, res, next) {
  passport.authenticate("saml",{ session: false, failureRedirect: "/login" },
    (err, user, info) => {
     
      if (err || !user) {
        console.error("SSO auth error:", err || info);
        return res.status(401).json({ error: "SSO authentication failed" });
      } 

      const accessToken = jwt.sign(user, ENV.JWT_SECRET, { expiresIn: "1h" });

      req.user  = user;
      req.token = accessToken;

      return next();
    }
  )(req, res, next);
}
