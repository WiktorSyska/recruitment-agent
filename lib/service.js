// Shared request pipeline for the REST and MCP endpoints:
// IP limit -> auth -> validation -> injection pre-filter -> quota -> LLM -> output check.
import { ask, canaryLeaked } from './agent.js';
import { bearer, verifyToken } from './auth.js';
import { checkIp, checkQuota, recordTokens } from './limits.js';
import { INJECTION_REPLY, looksLikeInjection, validateChatInput } from './guard.js';
import { log } from './http.js';

export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

export function clientIp(request) {
  return (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown').trim();
}

export async function authenticate(request) {
  const limited = await checkIp(clientIp(request));
  if (limited) throw new HttpError(429, limited);
  const token = bearer(request);
  if (!token) throw new HttpError(401, 'Missing Authorization: Bearer <token>.');
  const v = verifyToken(token);
  if (!v.ok) {
    if (v.reason === 'server_misconfigured') throw new HttpError(503, 'Server is not configured.');
    throw new HttpError(401, v.reason === 'expired' ? 'Token expired.' : 'Invalid token.');
  }
  return v.claims;
}

export async function answer(claims, body, channel) {
  const input = validateChatInput(body);
  if (!input.ok) throw new HttpError(400, input.error);

  if (looksLikeInjection(input.message)) {
    log('injection_blocked', { sub: claims.sub, channel });
    return { answer: INJECTION_REPLY, flagged: 'prompt_injection' };
  }

  const limited = await checkQuota(claims.jti);
  if (limited) throw new HttpError(429, limited);

  let result;
  try {
    result = await ask(input.message, input.history);
  } catch (e) {
    log('llm_error', { status: e.status, detail: e.detail });
    throw new HttpError(e.status === 429 ? 429 : 502, e.status === 429
      ? 'Model jest chwilowo przeciążony (limit dostawcy). Spróbuj za minutę.'
      : 'Nie udało się uzyskać odpowiedzi od modelu.');
  }
  await recordTokens(result.tokens);
  log('answer', { sub: claims.sub, channel, tokens: result.tokens });

  if (!result.text) return { answer: 'Nie udało się wygenerować odpowiedzi. Spróbuj zadać pytanie inaczej.' };
  if (canaryLeaked(result.text)) {
    log('canary_leak_blocked', { sub: claims.sub, channel });
    return { answer: INJECTION_REPLY, flagged: 'output_blocked' };
  }
  return { answer: result.text };
}
