// Small helpers for Web-standard Request/Response handlers.
const SECURITY_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

export function json(status, data, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...headers },
  });
}

export async function readJson(request, maxBytes = 32_000) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > maxBytes) return { error: 'Request body too large.' };
  const text = await request.text();
  if (text.length > maxBytes) return { error: 'Request body too large.' };
  try { return { body: JSON.parse(text) }; } catch { return { error: 'Invalid JSON.' }; }
}

// Structured logs (Vercel captures stdout). Never logs message content or tokens.
export function log(event, data = {}) {
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));
}
