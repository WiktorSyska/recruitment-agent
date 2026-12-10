// Web chat client. All model output is inserted with textContent (no HTML rendering).
const $ = (id) => document.getElementById(id);
const KEY = 'mkm_token';
const turns = [];

function show() {
  const has = !!sessionStorage.getItem(KEY);
  $('login').hidden = has;
  $('chat').hidden = !has;
  if (has) $('input').focus();
}

function addMessage(role, text) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  div.textContent = text;
  $('messages').appendChild(div);
  $('messages').scrollTop = $('messages').scrollHeight;
  return div;
}

async function send(text) {
  text = text.trim();
  if (!text) return;
  addMessage('user', text);
  $('input').value = '';
  $('send').disabled = true;
  const pending = addMessage('assistant pending', 'Myślę…');
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${sessionStorage.getItem(KEY)}` },
      body: JSON.stringify({ message: text, history: turns.slice(-8) }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      sessionStorage.removeItem(KEY);
      pending.remove();
      alertLogin(data.error || 'Nieprawidłowy kod dostępu.');
      return;
    }
    const answer = res.ok ? data.answer : `⚠ ${data.error || 'Błąd serwera.'}`;
    pending.className = `msg assistant${res.ok ? '' : ' error'}`;
    pending.textContent = answer;
    if (res.ok) turns.push({ role: 'user', content: text }, { role: 'assistant', content: answer });
  } catch {
    pending.className = 'msg assistant error';
    pending.textContent = '⚠ Brak połączenia z serwerem.';
  } finally {
    $('send').disabled = false;
  }
}

function alertLogin(msg) {
  show();
  const p = document.querySelector('#login .hint');
  p.textContent = msg;
  p.classList.add('error');
}

$('save-token').addEventListener('click', () => {
  const t = $('token').value.trim();
  if (!t) return;
  sessionStorage.setItem(KEY, t);
  $('token').value = '';
  show();
});
$('token').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('save-token').click(); });
$('form').addEventListener('submit', (e) => { e.preventDefault(); send($('input').value); });
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send($('input').value); }
});
document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => send(b.textContent)));
$('logout').addEventListener('click', () => { sessionStorage.removeItem(KEY); turns.length = 0; $('messages').textContent = ''; show(); });

// Allow a one-time link like /#token=mkm_... ; the token is moved to sessionStorage and removed from the URL.
const m = location.hash.match(/token=([\w.-]+)/);
if (m) { sessionStorage.setItem(KEY, m[1]); window.history.replaceState(null, "", "/"); }
show();
