# Szkic odpowiedzi do MKM Labs

Uzupełnij `<...>` po wdrożeniu. Token wyślij osobnym kanałem (np. jednorazowy link Bitwarden Send / onetimesecret
z wygaśnięciem), a w mailu napisz tylko, gdzie go szukać.

---

Temat: Re: Zadanie rekrutacyjne – Forward Deployed Engineer – Wiktor Syska

Dzień dobry,

przesyłam rozwiązanie zadania.

**URL aplikacji:** https://<domena>.vercel.app
**Dokumentacja API:** https://<domena>.vercel.app/docs.html (OpenAPI: /openapi.json)
**Repozytorium:** https://github.com/WiktorSyska/<repo>

**Dostęp:** czat i API wymagają tokenu `Authorization: Bearer mkm_...`. Przygotowałem dwa tokeny ważne 10 dni
(osobno dla ludzi i dla Waszego agenta, z osobnymi limitami i możliwością unieważnienia). Przekazuję je
<jednorazowym linkiem wygasającym po odczycie: ... / w osobnej wiadomości>. W czacie wystarczy wkleić token
w pole „Kod dostępu”.

**Połączenie programowe (REST):**
```
curl -s https://<domena>.vercel.app/api/chat \
  -H "Authorization: Bearer $MKM_TOKEN" -H "Content-Type: application/json" \
  -d '{"message": "Jakie ma doświadczenie z Javą?"}'
```
**MCP (Streamable HTTP):** `POST https://<domena>.vercel.app/api/mcp`, narzędzia `ask_about_candidate`
i `get_candidate_profile`; przykład wywołania i konfiguracji klienta jest w /docs.html.

**Architektura:** statyczny czat i funkcje serverless na Vercelu (Node, bez zależności npm). Wspólny pipeline
dla REST i MCP: limit per IP → token HMAC z datą ważności → walidacja i filtr prompt injection → limity
per token i dzienny budżet w Upstash Redis → Gemini (darmowy plan bez billingu, więc koszt jest twardo zerowy)
→ kontrola odpowiedzi (znacznik canary). Wiedza o mnie to jeden zweryfikowany plik profilu; agent nie ma
narzędzi ani sekretów w kontekście i mówi „nie wiem”, gdy czegoś w nim nie ma. Nie ma endpointów
administracyjnych: tokeny wydaję offline skryptem. Notatki z sekcji „Materiały demonstracyjne” potraktowałem
jako dane testowe, nie wymagania.

**Decyzja techniczna:** cały profil trafia do promptu systemowego zamiast do RAG z bazą wektorową.
Odrzuciłem RAG, bo profil ma kilka KB, a wyszukiwanie fragmentów dodaje infrastrukturę i ryzyko, że model
nie dostanie potrzebnego faktu i zacznie zgadywać. Przy pełnym kontekście łatwiej też zagwarantować,
że „nie wiem” znaczy, że informacji naprawdę nie ma.

Pozdrawiam,
Wiktor Syska
