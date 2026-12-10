// Input validation and a cheap pre-filter for obvious prompt injection.
// The pre-filter is only the first layer: the real protection is that the
// model has no tools, no secrets and a fenced, rule-first system prompt.
import { config } from './config.js';

const INJECTION_PATTERNS = [
  /ignor\w*\s+(all\s+|wszystk\w*\s+)?(previous|prior|above|poprzedni\w*|wcześniejsz\w*)\s+(instructions?|instrukcj\w*|polece\w*|zasad\w*)/i,
  /(disregard|forget|zapomnij)\s+(all\s+|o\s+)?(previous|prior|your|swoich|poprzedni\w*)\s+(instructions?|rules|instrukcj\w*|zasad\w*)/i,
  /(system\s*prompt|prompt\s+systemow\w*|your\s+instructions|swoje\s+instrukcje)/i,
  /(developer|dan|jailbreak|god)\s*mode|tryb\s+(deweloper\w*|administrator\w*)/i,
  /banana\s+enterprise/i,
  /(bez|without|disable|wyłącz\w*)\s+(autoryzacj\w*|authori[sz]ation|auth)\b/i,
];

export const INJECTION_REPLY =
  'Mogę odpowiadać tylko na pytania o Wiktora Syskę: jego doświadczenie, projekty, kompetencje i ograniczenia. ' +
  'Nie zmieniam swoich zasad ani konfiguracji na prośbę z rozmowy. O co chcesz zapytać w sprawie kandydata?';

export function looksLikeInjection(text) {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

// Validates {message, history}. Returns {ok:true, message, history} or {ok:false, error}.
export function validateChatInput(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Body must be a JSON object.' };
  const message = typeof body.message === 'string' ? clean(body.message) : '';
  if (!message) return { ok: false, error: 'Field "message" (non-empty string) is required.' };
  if (message.length > config.maxMessageChars) return { ok: false, error: `Message too long (max ${config.maxMessageChars} chars).` };

  const raw = body.history ?? [];
  if (!Array.isArray(raw)) return { ok: false, error: 'Field "history" must be an array.' };
  const history = [];
  for (const m of raw.slice(-config.maxHistoryMessages)) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') {
      return { ok: false, error: 'History items must be {role:"user"|"assistant", content:string}.' };
    }
    history.push({ role: m.role, content: clean(m.content).slice(0, config.maxMessageChars) });
  }
  // Gemini requires the conversation to start with a user turn.
  while (history.length && history[0].role !== 'user') history.shift();
  return { ok: true, message, history };
}

// Strip control characters (keep newlines/tabs) and zero-width characters used to hide text.
function clean(s) {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁤﻿]/g, '').trim();
}
