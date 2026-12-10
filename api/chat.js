// REST endpoint: POST /api/chat  {message, history?} -> {answer}
// Used by the web chat and by external agents (Authorization: Bearer <token>).
import { json, readJson } from '../lib/http.js';
import { answer, authenticate, HttpError } from '../lib/service.js';

export async function POST(request) {
  try {
    const claims = await authenticate(request);
    const { body, error } = await readJson(request);
    if (error) throw new HttpError(400, error);
    return json(200, await answer(claims, body, 'rest'));
  } catch (e) {
    return errorResponse(e);
  }
}

export function GET() {
  return json(405, { error: 'Use POST with JSON {"message": "..."}. See /docs.html.' }, { allow: 'POST' });
}

export function errorResponse(e) {
  if (e instanceof HttpError || e.status) {
    const headers = e.status === 401 ? { 'www-authenticate': 'Bearer' } : {};
    return json(e.status, { error: e.message }, headers);
  }
  console.error(e);
  return json(500, { error: 'Internal error.' });
}
