// MCP server (Streamable HTTP transport, stateless, JSON responses).
// POST /api/mcp with JSON-RPC 2.0; Authorization: Bearer <token>.
import { readFileSync } from 'node:fs';
import { json, readJson } from '../lib/http.js';
import { answer, authenticate, HttpError } from '../lib/service.js';
import { errorResponse } from './chat.js';

const PROFILE = readFileSync(new URL('../lib/profile.md', import.meta.url), 'utf8');
const SUPPORTED = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const TOOLS = [
  {
    name: 'ask_about_candidate',
    title: 'Ask about Wiktor Syska',
    description:
      'Ask the recruitment agent a question about candidate Wiktor Syska (CV, experience, projects, skills, limitations). ' +
      'Answers only from verified profile data and says so when it does not know. Polish or English.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'The question about the candidate.', maxLength: 1500 },
        history: {
          type: 'array',
          description: 'Optional previous turns for follow-up questions.',
          items: {
            type: 'object',
            properties: { role: { type: 'string', enum: ['user', 'assistant'] }, content: { type: 'string' } },
            required: ['role', 'content'],
          },
        },
      },
      required: ['question'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'get_candidate_profile',
    title: 'Get candidate profile (source data)',
    description: 'Returns the verified source profile (Markdown) the agent answers from. No LLM call.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export async function POST(request) {
  try {
    rejectForeignOrigin(request);
    const claims = await authenticate(request);
    const { body, error } = await readJson(request);
    if (error) return json(400, rpcError(null, -32700, error));
    if (Array.isArray(body) || !body || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
      return json(400, rpcError(body?.id, -32600, 'Invalid Request (single JSON-RPC 2.0 message expected).'));
    }
    if (body.id === undefined) return new Response(null, { status: 202 }); // notification

    const { id, method, params = {} } = body;
    switch (method) {
      case 'initialize': {
        const requested = params.protocolVersion;
        return json(200, rpcResult(id, {
          protocolVersion: SUPPORTED.includes(requested) ? requested : SUPPORTED[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'wiktor-syska-recruitment-agent', version: '1.0.0' },
          instructions: 'Use ask_about_candidate for questions about candidate Wiktor Syska.',
        }));
      }
      case 'ping':
        return json(200, rpcResult(id, {}));
      case 'tools/list':
        return json(200, rpcResult(id, { tools: TOOLS }));
      case 'tools/call':
        return json(200, await callTool(id, params, claims));
      default:
        return json(200, rpcError(id, -32601, `Method not found: ${method}`));
    }
  } catch (e) {
    return errorResponse(e);
  }
}

async function callTool(id, params, claims) {
  const args = params.arguments ?? {};
  if (params.name === 'get_candidate_profile') {
    return rpcResult(id, { content: [{ type: 'text', text: PROFILE }] });
  }
  if (params.name === 'ask_about_candidate') {
    try {
      const out = await answer(claims, { message: args.question, history: args.history }, 'mcp');
      return rpcResult(id, { content: [{ type: 'text', text: out.answer }], isError: false });
    } catch (e) {
      if (e.status === 400 || e.status === 429) {
        return rpcResult(id, { content: [{ type: 'text', text: e.message }], isError: true });
      }
      throw e;
    }
  }
  return rpcError(id, -32602, `Unknown tool: ${params.name}`);
}

// MCP spec: servers must validate Origin to prevent DNS rebinding.
function rejectForeignOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  let originHost;
  try { originHost = new URL(origin).host; } catch { originHost = ''; }
  if (originHost !== host) throw new HttpError(403, 'Forbidden origin.');
}

export function GET() {
  return json(405, { error: 'This MCP server is stateless: use POST (Streamable HTTP, JSON responses).' }, { allow: 'POST' });
}

export function DELETE() {
  return json(405, { error: 'No sessions to terminate.' }, { allow: 'POST' });
}
