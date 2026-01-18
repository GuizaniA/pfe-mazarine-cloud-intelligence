

// Tiny helpers (optional): use next(badRequest('msg')) or throw badRequest('msg')
export class HttpError extends Error {
    constructor(status, message) {
      super(message || 'Error');
      this.name = 'HttpError';
      this.status = status;
    }
  }
  export const badRequest   = (msg) => new HttpError(400, msg);
  export const unauthorized = (msg) => new HttpError(401, msg);
  export const forbidden    = (msg) => new HttpError(403, msg);
  export const notFoundErr  = (msg) => new HttpError(404, msg);
  export const conflict     = (msg) => new HttpError(409, msg);
  export const internal     = (msg) => new HttpError(500, msg);
  
  // 404 error
  export function notFound(_req, res, _next) {
    res.status(404).json({ error: 'Route not found' });
  }
  
  // Error from API
  export function errorHandler(err, _req, res, next) {
    if (res.headersSent) return next(err);
  
   
    let status = 500;
    let message = 'Internal server error';
  
    //  HttpError thrown or passed via next()
    if (err instanceof HttpError || typeof err?.status === 'number') {
      status = err.status;
      message = err.message || message;
    }
    // Prisma known errors 
    else if (err?.code && typeof err.code === 'string') {
      switch (err.code) {
        case 'P2002': status = 409; message = 'Unique constraint violation.'; break;
        case 'P2025': status = 404; message = 'Record not found.'; break;
        case 'P2003': status = 409; message = 'Foreign key constraint failed.'; break;
        default:      status = 400; message = 'Database error.'; break;
      }
    }
    // JWT library errors
    else if (err?.name === 'JsonWebTokenError') {
      status = 401; message = 'Invalid token.';
    } else if (err?.name === 'TokenExpiredError') {
      status = 401; message = 'Token expired.';
    }

  
    console.error(err);
  
    
    res.status(status).json({ error: message });
  }
  