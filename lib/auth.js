// Stateless access tokens: "mkm_<payload>.<signature>", HMAC-SHA256 signed.
// Tokens are issued offline with scripts/issue-token.mjs. There is deliberately
// no admin HTTP endpoint at all, so there is nothing admin-like to leave open.
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
import { config } from './config.js';

const PREFIX = 'mkm_';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();

export function issueToken({ sub, days, secret = config.tokenSecret }) {
  if (!secret || secret.length < 32) throw new Error('ACCESS_TOKEN_SECRET must be at least 32 chars');
  const payload = { jti: randomBytes(6).toString('hex'), sub, exp: Math.floor(Date.now() / 1000) + days * 86400 };
  const body = b64u(JSON.stringify(payload));
  return { token: `${PREFIX}${body}.${b64u(sign(body, secret))}`, payload };
}

// Returns {ok:true, claims} or {ok:false, reason}.
export function verifyToken(token, secret = config.tokenSecret) {
  if (!secret || secret.length < 32) return { ok: false, reason: 'server_misconfigured' };
  if (typeof token !== 'string' || !token.startsWith(PREFIX) || token.length > 512) return { ok: false, reason: 'invalid' };
  const [body, sig] = token.slice(PREFIX.length).split('.');
  if (!body || !sig) return { ok: false, reason: 'invalid' };
  const expected = sign(body, secret);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'invalid' };
  let claims;
  try { claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return { ok: false, reason: 'invalid' }; }
  if (typeof claims.exp !== 'number' || claims.exp < Date.now() / 1000) return { ok: false, reason: 'expired' };
  if (config.revokedTokenIds.includes(claims.jti)) return { ok: false, reason: 'revoked' };
  return { ok: true, claims };
}

export function bearer(request) {
  const h = request.headers.get('authorization') || '';
  const m = h.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null;
}
