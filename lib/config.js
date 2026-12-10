// All configuration comes from environment variables (Vercel project settings).
const env = process.env;
const int = (v, d) => (Number.isFinite(Number.parseInt(v, 10)) ? Number.parseInt(v, 10) : d);

export const config = {
  get llmProvider() { return env.LLM_PROVIDER || 'gemini'; },
  get geminiApiKey() { return env.GEMINI_API_KEY; },
  get geminiModel() { return env.GEMINI_MODEL || 'gemini-flash-lite-latest'; },
  get tokenSecret() { return env.ACCESS_TOKEN_SECRET; },
  get revokedTokenIds() { return (env.REVOKED_TOKEN_IDS || '').split(',').map((s) => s.trim()).filter(Boolean); },
  get upstashUrl() { return env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL; },
  get upstashToken() { return env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN; },
  get allowMemoryLimits() { return env.ALLOW_MEMORY_LIMITS === '1'; },

  // Abuse and cost limits.
  get maxMessageChars() { return int(env.MAX_MESSAGE_CHARS, 1500); },
  get maxHistoryMessages() { return int(env.MAX_HISTORY_MESSAGES, 8); },
  get maxOutputTokens() { return int(env.MAX_OUTPUT_TOKENS, 700); },
  get perTokenPer10Min() { return int(env.LIMIT_PER_TOKEN_10MIN, 20); },
  get perTokenPerDay() { return int(env.LIMIT_PER_TOKEN_DAY, 150); },
  get perIpPer10Min() { return int(env.LIMIT_PER_IP_10MIN, 40); },
  get globalRequestsPerDay() { return int(env.LIMIT_GLOBAL_DAY, 500); },
  get globalTokensPerDay() { return int(env.LIMIT_GLOBAL_TOKENS_DAY, 400_000); },
};
