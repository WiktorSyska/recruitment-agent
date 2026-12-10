// Fixed-window counters in Upstash Redis (REST API, free tier). Limits are
// shared by all serverless instances. In production the app fails closed if
// Redis is missing, because per-instance memory counters are not a real limit.
import { config } from './config.js';

const memory = new Map();

async function incr(key, ttlSeconds, by = 1) {
  if (config.upstashUrl && config.upstashToken) {
    const res = await fetch(`${config.upstashUrl}/pipeline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${config.upstashToken}`, 'content-type': 'application/json' },
      body: JSON.stringify([['INCRBY', key, String(by)], ['EXPIRE', key, String(ttlSeconds), 'NX']]),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw Object.assign(new Error('limit store unavailable'), { status: 503 });
    const [first] = await res.json();
    return Number(first.result);
  }
  if (!config.allowMemoryLimits) throw Object.assign(new Error('limit store not configured'), { status: 503 });
  const now = Date.now();
  const cur = memory.get(key);
  if (!cur || cur.exp < now) { memory.set(key, { n: by, exp: now + ttlSeconds * 1000 }); return by; }
  cur.n += by;
  return cur.n;
}

async function get(key) {
  if (config.upstashUrl && config.upstashToken) {
    const res = await fetch(`${config.upstashUrl}/get/${encodeURIComponent(key)}`, {
      headers: { authorization: `Bearer ${config.upstashToken}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw Object.assign(new Error('limit store unavailable'), { status: 503 });
    return Number((await res.json()).result || 0);
  }
  if (!config.allowMemoryLimits) throw Object.assign(new Error('limit store not configured'), { status: 503 });
  const cur = memory.get(key);
  return cur && cur.exp > Date.now() ? cur.n : 0;
}

const day = () => new Date().toISOString().slice(0, 10);
const win10 = () => Math.floor(Date.now() / 600_000);

// Cheap per-IP check, run before authentication (slows down token guessing).
export async function checkIp(ip) {
  const n = await incr(`ip:${ip}:${win10()}`, 600);
  return n <= config.perIpPer10Min ? null : 'Za dużo zapytań z tego adresu. Spróbuj za kilka minut.';
}

// Per-token and global limits, run before each LLM call.
export async function checkQuota(jti) {
  const [t10, tDay, gDay, gTokens] = await Promise.all([
    incr(`tok:${jti}:${win10()}`, 600),
    incr(`tok:${jti}:${day()}`, 86_400),
    incr(`global:req:${day()}`, 86_400),
    get(`global:tokens:${day()}`),
  ]);
  if (t10 > config.perTokenPer10Min) return 'Limit zapytań na 10 minut został wyczerpany.';
  if (tDay > config.perTokenPerDay) return 'Dzienny limit zapytań dla tego tokenu został wyczerpany.';
  if (gDay > config.globalRequestsPerDay || gTokens > config.globalTokensPerDay) return 'Dzienny budżet agenta został wyczerpany. Wróć jutro.';
  return null;
}

export async function recordTokens(tokens) {
  if (tokens > 0) await incr(`global:tokens:${day()}`, 86_400, tokens);
}

export function _resetMemory() { memory.clear(); }
