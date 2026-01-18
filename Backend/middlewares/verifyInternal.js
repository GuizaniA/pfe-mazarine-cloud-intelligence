// Checks a shared secret header so the Lambda can call the API route without JWT.
import ENV from '../config/environment.js';

export default function verifyInternal(req, res, next) {
  const token = req.get('x-internal-token');
  if (!token || token !== ENV.INGEST_WEBHOOK_SECRET) {
    return res.status(401).json({ error: 'Unauthorized API !!' });
  }
  next();
}
