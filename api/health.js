// GET /api/health: public liveness check. Reveals no configuration values.
import { json } from '../lib/http.js';

export function GET() {
  return json(200, { status: 'ok' });
}
