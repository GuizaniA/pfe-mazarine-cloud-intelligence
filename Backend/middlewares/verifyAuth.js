import jwt from 'jsonwebtoken'
import ENV from '../config/environment.js'
import db from '../utils/db.js';


export async function verifyAuth(req,res,next) {
    
    const authHeader = req.headers['authorization'] || req.headers['Authorization']
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];

    try {

        const payload=jwt.verify(token,ENV.JWT_SECRET)

        if (!payload?.user_id) {
            return res.status(403).json({ error: 'Invalid token payload' });
        }
        
        
        const dbUser = await db.Connection.user.findUnique({
            where: { user_id: payload.user_id },
            select: { is_active: true, token_version: true }
        })
        if (!dbUser) {
            return res.status(403).json({ error: 'User not found' })
        }
        if (!dbUser.is_active) {
            return res.status(403).json({ error: 'User account is disabled' })
        }
        if (payload.token_version !== dbUser.token_version) {
            return res.status(401).json({ error: 'Token has been revoked' })
        }

        req.user=payload

        next();

    } catch (error) {
        console.error('verifyAuth error:', error);
        return res.status(401).json({ error: 'Invalid or expired token' });
    }

}