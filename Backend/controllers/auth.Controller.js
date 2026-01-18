import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import db from '../utils/db.js';
import ENV from '../config/environment.js';
import { sendEmail } from '../services/emailService.js';
import { passwordResetTemplate } from '../templates/emailTemplates.js';

//Local login controller (email/password)
export async function loginLocal(req, res) {
  try {
    const payload = req.user
    const accessToken = req.token

    const refreshToken = jwt.sign({ user_id: payload.user_id, token_version: payload.token_version }, ENV.JWT_REFRESH_SECRET, { expiresIn: '7d' })

    const isHttps = req.secure === true
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: isHttps ? 'lax' : 'strict',
      secure: isHttps,     //when true cookie only goes over HTTPS
      path: '/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000
    })

    return res.status(200).json({ accessToken, user: payload })

  } catch (error) {
    console.error('loginLocal error:', error)
    return res.status(500).json({ error: 'Local login failed' });
  }
}


// SSO login controller
export async function loginSSO(req, res) {
  try {
    const payload = req.user; // attached by authSSO middleware
    const accessToken = req.token;

    const refreshToken = jwt.sign({ user_id: payload.user_id, token_version: payload.token_version }, ENV.JWT_REFRESH_SECRET, { expiresIn: '7d' })
    
    const isHttps = req.secure === true
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      sameSite: isHttps ? 'lax' : 'strict',
      secure: isHttps,     //when true cookie only goes over HTTPS
      path: '/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000
    })


    return res.status(200).json({ accessToken, user: payload });
  } catch (error) {
    console.error('loginSSO error:', error);
    return res.status(500).json({ error: 'SSO login failed' });
  }
}


// Change password (for logged-in users)
export async function changePassword(req, res) {

  const { currentPassword, newPassword, newPasswordVerify } = req.body

  const userId = req.user?.user_id

  if (!currentPassword || !newPassword || !newPasswordVerify) {
    return res.status(400).json({ error: 'All password fields are required' })
  }


  if (newPassword.length < 8 || newPassword !== newPasswordVerify) {
    return res.status(400).json({ error: 'Password must be at least 8 characters and match the confirmation.' });
  }


  try {
    const user = await db.Connection.user.findUnique({
      where: { user_id: userId }
    })

    if (!user || !user.password_hash)
      return res.status(401).json({ error: 'User not found or invalid.' })

    const match = await bcrypt.compare(currentPassword, user.password_hash)

    if (!match) {
      return res.status(400).json({ error: 'Incorrect current password.' })
    }

    const hashed = await bcrypt.hash(newPassword, 10)

    await db.Connection.user.update({
      where: { user_id: userId },
      data: { password_hash: hashed, token_version: { increment: 1 } }
    })

    res.clearCookie('refreshToken', { path: '/auth' })

    return res.status(200).json({ message: 'Password updated successfully.' })


  } catch (error) {
    console.error('changePassword error:', error);
    return res.status(500).json({ error: 'Failed to change password' })
  }
}


// Reset password (send link via email)
export async function resetPassword(req, res) {
  const { email } = req.body;

  if (!email) return res.status(400).json({ error: 'Email is required' })

  try {
    const user = await db.Connection.user.findUnique({ where: { email: email } })
    if (!user) return res.status(404).json({ error: 'User not found' })

    const token = jwt.sign({ user_id: user.user_id }, ENV.JWT_SECRET, { expiresIn: '15m' })

    // Send email with token and link to front-end URL  
    const resetLink = `${ENV.FRONTEND_URL}/reset-password?token=${token}`; //TO DO: add ENV.FRONTEND_URL in .env when creating frontend reset password form
    const displayName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email;
    const { subject, html } = passwordResetTemplate({ resetLink, displayName });
    await sendEmail({ to: email, subject, html });

    res.status(200).json({ message: 'Password reset email sent' })
  } catch (error) {
    console.error('resetPassword error:', error);
    res.status(500).json({ error: 'Failed to initiate password reset' })
  }
}


// Reset password (update the forgotten password)
export async function confirmReset(req, res) {

  const { token, newPassword, newPasswordVerify } = req.body;

  if (!token || !newPassword || !newPasswordVerify) {
    return res.status(400).json({ error: 'Token and both password fields are required.' });
  }

  if (newPassword !== newPasswordVerify) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }

  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET);
    const userId = payload.user_id;

    const hashed = await bcrypt.hash(newPassword, 10);

    await db.Connection.user.update({
      where: { user_id: userId },
      data: { password_hash: hashed, token_version: { increment: 1 } },
    });

    res.clearCookie('refreshToken', { path: '/auth' })

    return res.status(200).json({ message: 'Password updated successfully.' });

  } catch (error) {
    console.error('confirmReset error:', error);
    return res.status(403).json({ error: 'Invalid or expired token.' });
  }
}



export async function refreshToken(req, res) {
  try {
    const token = req.cookies.refreshToken
    if (!token) return res.status(401).json({ error: 'No refresh token found ' })

    const payload = jwt.verify(token, ENV.JWT_REFRESH_SECRET)
    // Re-fetch user + roles/permissions just like authLocal
    const user = await db.Connection.user.findUnique({
      where: { user_id: payload.user_id },
      include: {
        roles: { include: { permissions: true } },
        groups: { include: { roles: { include: { permissions: true } } } }
      }
    })
    if (!user || user.is_active === false) {
      return res.status(403).json({ error: 'User not found or disabled' })
    }

    //check token version if ===0 then ok
    if (payload.token_version !== user.token_version) {
      return res.status(401).json({ error: 'Refresh token revoked' });
    }

    // Aggregate roles & permissions
    const roleSet = new Set()
    const permSet = new Set()
    for (const r of user.roles) {
      roleSet.add(r.name)
      for (const p of r.permissions) permSet.add(p.name)
    }
    for (const g of user.groups) {
      for (const r of g.roles) {
        roleSet.add(r.name)
        for (const p of r.permissions) permSet.add(p.name)
      }
    }
    const newPayload = {
      user_id: user.user_id,
      roles: Array.from(roleSet),
      permissions: Array.from(permSet),
      groups: user.groups.map(g => g.name),
      token_version: user.token_version
    }

    // Issue new tokens
    const newAccessToken = jwt.sign(newPayload, ENV.JWT_SECRET, { expiresIn: '1h' })

    const newRefreshToken = jwt.sign({ user_id: newPayload.user_id, token_version: user.token_version }, ENV.JWT_REFRESH_SECRET, { expiresIn: '7d' })

    // New cookie
    const isHttps = req.secure === true
    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: isHttps, 
      sameSite: isHttps ? 'lax' : 'strict',
      path: '/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000
    })

    return res.status(200).json({ accessToken: newAccessToken, user: newPayload })
  } catch (err) {
    console.error('refreshToken error:', err)
    return res.status(403).json({ error: 'Invalid or expired refresh token' })
  }
}


export async function logout(req, res) {
  try {
    await db.Connection.user.update({
      where: { user_id: req.user.user_id },
      data: { token_version: { increment: 1 } }
    });

    res.clearCookie('refreshToken', { path: '/auth' })
    return res.status(200).json({ message: 'Logged out' })

  } catch (error) {
    console.error('logout error:', error);
  }

}