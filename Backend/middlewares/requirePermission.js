
export function requirePermission(requiredPermission) {
    return (req, resp, next) => {
      // Ensure the user is authenticated and permissions are available
      if (!req.user || !Array.isArray(req.user.permissions)) {
        return resp.status(401).json({ error: 'Not authenticated or permissions not set' });
      }
      if (!req.user.permissions.includes(requiredPermission)) {
        return resp.status(403).json({ error: `Forbidden: missing permission "${requiredPermission}"` });
      }
      return next();
    };
  }

