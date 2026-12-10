// Issue an access token offline. Usage:
//   ACCESS_TOKEN_SECRET=... node scripts/issue-token.mjs <subject> [days=10]
// Example: node --env-file=.env scripts/issue-token.mjs mkm-reviewer-agent 10
import { issueToken } from '../lib/auth.js';

const [sub, days = '10'] = process.argv.slice(2);
if (!sub || !/^[\w.-]{1,40}$/.test(sub)) {
  console.error('Usage: node scripts/issue-token.mjs <subject> [days]');
  process.exit(1);
}
const { token, payload } = issueToken({ sub, days: Number(days) });
console.log(`subject: ${payload.sub}\nid (jti): ${payload.jti}  <- put in REVOKED_TOKEN_IDS to revoke\nexpires: ${new Date(payload.exp * 1000).toISOString()}\n\n${token}`);
