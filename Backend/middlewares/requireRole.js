export function requireRole(...allowedRoles) {
  return (req, resp, next) => {
   
    if (!req.user || !Array.isArray(req.user.roles)) {
      return resp
        .status(401)
        .json({ error: 'Not authenticated or roles not set' });
    }

  
    const hasRole = req.user.roles.some(roleName =>
      allowedRoles.includes(roleName)
    );

    if (!hasRole) {
      return resp.status(403).json({
        error: `Forbidden: requires one of roles [${allowedRoles.join(', ')}]`
      });
    }

 
    return next();
  };
}