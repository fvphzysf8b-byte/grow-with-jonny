# ChatGPT-Leseverbindung für Grow with Jonny

Der Connector liest synchronisierte Zelte, Klima, Logbücher, Galerie, Mikroskopie und Erntearchiv. Er arbeitet im Namen des angemeldeten Kontos. Bilder kommen als Bildinhalt in die jeweilige Tool-Antwort. Die normale Größengrenze pro Bild beträgt 3 MiB. Bei Mikroskopaufnahmen kann der Connector deren vorhandenes Vorschaubild laden.

## Installation durch die Projektverwaltung

1. Im Supabase-Projekt mit GitHub-Pages-App zuerst die aktiven Policies für `public.items` und `storage.objects` prüfen. Der Bucket `photos` muss privat sein. Die produktiven Policies stehen bislang außerhalb des Repositorys. Prüfe insbesondere, dass OAuth-Sitzungen keine anderen Projekt-APIs oder schreibenden RPCs nutzen können. Falls das Projekt bereits einen Custom Access Token Hook verwendet, dessen Logik und die neue Anspruchsprüfung vor Aktivierung zusammenführen.
2. Die beiden Migrationen unter `supabase/migrations` in einem Testprojekt anwenden und die vorhandene App-Synchronisierung prüfen. Danach dieselben Migrationen im Zielprojekt anwenden. Sie ergänzen die bestehenden RLS-Policies und eine Konfigurationstabelle. Apps mit direkter Kontositzung behalten ihre bestehenden Policies.
3. In ChatGPT über die App-Einstellungen im Entwicklermodus einen privaten MCP-Connector anlegen, sofern der Arbeitsbereich diese Option anbietet. Server-URL und OAuth-Endpunkt hängen vom Zielprojekt ab. Verwende als Server-URL `https://<project-ref>.supabase.co/functions/v1/gwj-reader`. Registriere in Supabase unter **Authentication → OAuth Apps** einen eigenen Client für diesen Connector, mit exakt der in ChatGPT angezeigten Callback-URL und passend zur dort gewählten Client-Authentifizierung. Für einen vertraulichen Client das Secret ausschließlich in ChatGPTs OAuth-Einstellungen hinterlegen. Dynamische Registrierung ist für den fest registrierten Client nicht erforderlich.
4. Registrierte Client-ID und exakte Server-URL als Administrator in `gwj_private.mcp_client` eintragen. Im Zielprojekt `GWJ_OAUTH_CLIENT_ID` als Funktionsvariable setzen. `GWJ_MCP_URL` bei abweichender kanonischer Server-URL ebenfalls setzen. Anschließend die Edge Function aus dem Repository bereitstellen.

   ```sh
   supabase secrets set --project-ref <project-ref> GWJ_OAUTH_CLIENT_ID=<client-id>
   supabase functions deploy gwj-reader --project-ref <project-ref>
   ```

5. Die Seite `oauth/consent/` über die bestehende GitHub-Pages-App bereitstellen. Supabase **Site URL** und **Authorization Path** müssen zusammen auf deren vollständige URL zeigen. Für das aktuelle Projekt ist das `https://fvphzysf8b-byte.github.io/grow-with-jonny/oauth/consent/`. Bestehende Redirect-Einstellungen mit dem App-Login abgleichen. Für ein Testprojekt müssen `project.js`, die Connect-Policy in der HTML-Datei und die erlaubte Origin der Edge Function auf die jeweiligen Test-URLs zeigen.
6. In Supabase unter **Authentication** den Custom Access Token Hook `public.gwj_access_token_hook` und anschließend den OAuth-Server aktivieren. Der Hook bindet nur Tokens des registrierten Clients an diese MCP-URL. Falls der OAuth-Client `openid` anfordert, verlangt Supabase für ID-Tokens einen asymmetrischen JWT-Signaturschlüssel. Einen etwa nötigen Wechsel der Signaturschlüssel separat prüfen.
7. In ChatGPT den Connector mit dem App-Konto verbinden. Die Zustimmung erfolgt im Browser auf der Grow-with-Jonny-Seite. Im selben Konto je eine Klimamessung und ein Foto lesen. Im zweiten Konto die Trennung anhand von Testdatensätzen prüfen. Abschließend eine gewöhnliche Synchronisierung in der App und den Widerruf prüfen.

## Prüfung und Widerruf

`deno test --allow-read checks/gwj-reader.test.ts` prüft die RLS-Migrationen in einer isolierten PostgreSQL-Instanz und den MCP-Abruf mit simulierten Supabase-Antworten. Die OAuth-Anmeldung, die Antwort der produktiven Storage-API und das Anzeigen eines privaten Bilds in ChatGPT erfordern zusätzlich den Live-Abnahmetest.

Öffne die Zustimmungsseite ohne `authorization_id`, melde dich an und wähle **ChatGPT-Zugriff widerrufen**. Das sperrt die Erneuerung bereits ausgegebener Tokens. Diese sind bis zu ihrem Ablauf gültig. Für eine sofortige serverseitige Sperre kann die Projektverwaltung `GWJ_OAUTH_CLIENT_ID` entfernen und die zugehörige Zeile aus `gwj_private.mcp_client` löschen. Bereits im Chat eingelesene Inhalte unterliegen den Aufbewahrungseinstellungen des Arbeitsbereichs.
