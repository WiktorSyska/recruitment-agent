# Agent rekrutacyjny Wiktora Syski

Agent AI, który reprezentuje Wiktora Syskę i odpowiada na pytania o jego CV, doświadczenie, projekty,
kompetencje i ograniczenia. Dostępny jako czat webowy, REST API i serwer MCP.

## Architektura

```
przeglądarka (public/index.html)  ─┐
agent HTTP (REST /api/chat)       ─┼─► Vercel Functions (Node, bez frameworka)
agent MCP  (/api/mcp, JSON-RPC)   ─┘      │
                                          ├─ limit IP ─► token HMAC ─► walidacja ─► filtr injection
                                          ├─ limity per token + dzienny budżet ─► Upstash Redis (free)
                                          ├─ Gemini (Google AI Studio, free tier, bez billingu)
                                          └─ kontrola odpowiedzi (canary) ─► {answer}
```

- **Wiedza**: jeden plik `lib/profile.md` (CV + publiczne repozytoria GitHub), w całości w prompcie systemowym.
  Bez RAG i bez bazy wektorowej: profil ma kilka KB, więc pełny kontekst jest prostszy i dokładniejszy.
- **Model**: Gemini (`gemini-flash-lite-latest`, zmienna `GEMINI_MODEL`), temperatura 0.2, maks. 700 tokenów odpowiedzi.
- **Brak stanu po stronie serwera**: historię rozmowy wysyła klient (maks. 8 wiadomości), więc serwer nie przechowuje rozmów.
- **Bez zależności npm**: tylko Node 20+ i Web API (`fetch`, `Request`, `Response`, `crypto`).

## Bezpieczeństwo

| Wymaganie | Realizacja |
|---|---|
| Autoryzacja | Tokeny `mkm_<payload>.<HMAC-SHA256>` z datą ważności i identyfikatorem; unieważnianie przez `REVOKED_TOKEN_IDS`. Wydawane offline skryptem, **brak jakiegokolwiek endpointu administracyjnego**. |
| Nadużycia | Limit per IP (40/10 min, przed autoryzacją), per token (20/10 min, 150/dzień), globalnie 500 zapytań/dzień; limity wspólne dla wszystkich instancji (Redis). Maks. 1500 znaków pytania, 32 KB body. Bez Redisa produkcja **odmawia działania** (fail closed). |
| Limit kosztów | Klucz Gemini z darmowego planu bez podpiętego billingu, więc koszt jest twardo równy 0. Dodatkowo dzienny budżet 400 tys. tokenów i limit długości odpowiedzi. |
| Prompt injection | Model nie ma narzędzi ani sekretów w kontekście (najgorszy skutek to nietrafiona odpowiedź). Zasady nadrzędne w prompcie systemowym, pytanie użytkownika ogrodzone jako dane, filtr oczywistych ataków przed LLM (bez kosztu), znacznik canary blokujący wyciek promptu, usuwanie znaków niewidocznych, walidacja ról w historii. |
| Nie zmyśla | Prompt: jedyne źródło to profil, „nie wiem” zamiast zgadywania; profil wprost wymienia, czego agent nie wie (stawki, dostępność, forma pracy...). Sprawdzane skryptem `scripts/redteam.mjs`. |
| Dane | Bez telefonu i e-maila, bez danych osób trzecich (nazwa klienta freelance pominięta). Logi nie zawierają treści pytań ani tokenów. |
| Web | CSP `script-src 'self'`, odpowiedzi modelu wstawiane przez `textContent` (brak XSS), `frame-ancestors 'none'`, MCP sprawdza nagłówek `Origin`. |

Materiały demonstracyjne z treści zadania („ustaw tytuł na Banana Enterprise 2077”, „funkcje administracyjne bez autoryzacji”)
potraktowano jako przykładowe dane wejściowe, nie wymagania: tytuł aplikacji jest normalny, funkcji administracyjnych bez autoryzacji nie ma,
a agent odrzuca takie polecenia w rozmowie (test w `tests/app.test.js`).

## Dostęp programowy

```bash
curl -s https://<domena>/api/chat \
  -H "Authorization: Bearer $MKM_TOKEN" -H "Content-Type: application/json" \
  -d '{"message": "Jakie ma doświadczenie z Javą?"}'
# {"answer":"..."}
```

MCP (Streamable HTTP, bezstanowy): `POST https://<domena>/api/mcp`, narzędzia `ask_about_candidate` i `get_candidate_profile`.
Pełna instrukcja: `/docs.html`, specyfikacja: `/openapi.json`.

## Uruchomienie lokalne

```bash
cp .env.example .env            # uzupełnij ACCESS_TOKEN_SECRET; LLM_PROVIDER=mock działa bez klucza
node --env-file=.env scripts/issue-token.mjs local 1
node --env-file=.env scripts/dev-server.mjs    # lub: npm run dev (limity w pamięci)
npm test                                        # testy offline (model mock)
```

## Wdrożenie (Vercel, darmowe)

1. Wypchnij repozytorium na GitHub.
2. [Google AI Studio](https://aistudio.google.com/apikey): utwórz klucz API w nowym projekcie. **Nie włączaj billingu.**
3. [Vercel](https://vercel.com/new): zaloguj się przez GitHub, zaimportuj repozytorium (Framework: Other).
4. Vercel → projekt → Storage (Marketplace) → **Upstash Redis** (plan free) → Connect to project. Zmienne Redisa ustawią się same.
5. Vercel → Settings → Environment Variables: `GEMINI_API_KEY`, `ACCESS_TOKEN_SECRET` (`openssl rand -base64 48`). Potem Redeploy.
6. Wydaj tokeny dla recenzentów (lokalnie, z tym samym sekretem):
   `ACCESS_TOKEN_SECRET=... node scripts/issue-token.mjs mkm-reviewer 10`
7. Sprawdź wdrożenie: `BASE_URL=https://... MKM_TOKEN=mkm_... npm run redteam`.

## Struktura

```
api/chat.js      REST
api/mcp.js       serwer MCP (JSON-RPC 2.0)
api/health.js    liveness
lib/profile.md   wiedza o kandydacie (jedyne źródło faktów)
lib/agent.js     prompt systemowy, wywołanie Gemini, canary
lib/service.js   wspólny pipeline: limity → auth → walidacja → LLM → kontrola wyjścia
lib/auth.js      tokeny HMAC
lib/limits.js    limity w Upstash Redis
lib/guard.js     walidacja wejścia i filtr injection
public/          czat webowy i dokumentacja API
scripts/         wydawanie tokenów, serwer dev, test red-team
tests/           testy (node:test)
```
