# Widget Pilot Tools — Local Hosting Handoff

This document describes the current application and the work a future agent
would need to make it suitable for personal local hosting. It records the
current implementation; it is not a deployment or data migration script.

## Current state at a glance

- **Frontend:** React 19 + Vite.
- **Backend:** Express in `server.js`, serving the built `dist/` app and `/api/*`
  routes.
- **Local build/run:** `npm ci`, `npm run build`, then `npm start`. `npm start`
  runs `node server.js` and expects the production frontend build to exist.
- **Default server port:** `3001`. The server currently listens on
  `0.0.0.0`; this is not loopback-only.
- **Development:** Vite uses port `5000` and proxies `/api` to
  `http://localhost:3001`. The Replit workflow starts the server and Vite
  separately.
- **Current homepage:** Shows the decommission notice and disabled tool cards.
  The Admin screen is a passcode field and an Enter button. A successful
  passcode unlocks the tools.
- **External services still in use:** Supabase and Google Gemini. SMTP is
  optional. Analytics calls an optional `window.umami` hook; no Umami loader was
  found in the app source.
- **No secret values are included here.** Keep credentials in a local secret
  store or an ignored local environment file; never commit them or place them
  in browser-visible `VITE_*` variables.

## Product areas

| Area | Current implementation |
| --- | --- |
| Time Card Summarizer | Client-side React calculation and parsing. |
| Payback Day Calculator | Client-side calculation. |
| PWA Expert | Express endpoint; searches local Markdown sources, uses Gemini embeddings and Gemini 3.8 Flash to answer with verified citations. |
| Reroute Calculator | Deactivated. The page retains archived prompt/reference content; API returns HTTP 410. |
| PAS Analyzer | Parses locally in the browser. The old server normalization API returns HTTP 410. |
| Seniority Analyzer | Express API reads live Supabase data with the server-only service-role client. Browser receives scoped pilot results and calculated summaries, not the raw roster. |
| WidgetAccept | Removed from the product; legacy `/widgetaccept` requests redirect to `/`. |
| Feedback | Public endpoint; stores feedback in Supabase and/or sends it through SMTP when configured. |

The frontend route definitions are in `src/utils/navigation.js`. `server.js`
protects tool page URLs and redirects locked visitors to `/`.

Current page paths:

- `/` — homepage.
- `/time-card-summarizer` — Time Card Summarizer.
- `/payback-calculator` — Payback Day Calculator.
- `/pwa-expert` — PWA Expert.
- `/reroute-calculator` — archived reference page; the calculator is inactive.
- `/pas-analyzer` — PAS Analyzer.
- `/seniority-analyzer` — Seniority Analyzer.
- `/widgetaccept` — legacy path that redirects to `/`.

## Current HTTP endpoints

All API requests are same-origin. A global middleware protects `/api/*` except
the listed public routes and the admin session bootstrap routes. The admin
passcode is server-side only.

### Access and session

| Method and path | Access | Request and behavior |
| --- | --- | --- |
| `POST /api/admin/auth` | Public sign-in endpoint; rate-limited | JSON `{ "passcode": "..." }`. On success sets an HttpOnly `wpt_tool_access` cookie and returns a bearer token plus `expiresAt`. Session lifetime is 24 hours. |
| `GET /api/admin/session` | Public session check | Returns `{ authenticated, expiresAt? }`; does not reveal the passcode. |
| `POST /api/admin/logout` | Public logout endpoint | Revokes the current tool token, clears tool and Seniority cookies, returns `{ success: true }`. |
| `GET /api/admin/seniority-status` | Tool session required | Checks that the server can read a pilot row; returns connected/unavailable status. |

The same admin passcode unlocks tools **and** authorizes database uploads. Do
not treat the passcode as a read-only or limited-role credential. The tool
session is signed, expires absolutely, and is held in an HttpOnly cookie; the
frontend also retains the existing bearer-token flow for embedded previews.

### Seniority API

Every Seniority route requires the global tool session. After ID verification,
the remaining routes also require the separate Seniority session.

| Method and path | Access | Request and response |
| --- | --- | --- |
| `POST /api/seniority/access` | Tool session required | JSON `{ "employeeId": "123456" }`. Requires six digits. On match returns the selected pilot, non-identifying filter options, and expiry; sets an HttpOnly `wpt_seniority_session` cookie (30-minute lifetime). This is a knowledge check, not identity verification. |
| `POST /api/seniority/logout` | Tool + Seniority session | Revokes the selected-pilot session and clears its cookie. |
| `POST /api/seniority/analysis` | Tool + Seniority session | JSON `{ "kind": "overview", "options": {} }`; `kind` accepts `overview`, `retirement`, `upgrade`, or `ae`. Options are allowlisted. Returns a calculated result scoped to the selected pilot. |
| `POST /api/seniority/award-dates` | Tool + Seniority session | Returns `{ "dates": [...] }`. |
| `POST /api/seniority/awards` | Tool + Seniority session | JSON `{ "date": "YYYY-MM-DD", "query": "" }`. Search and employee-ID matching happen server-side; returned employee IDs are masked. |

The API is implemented in `server/seniorityRouter.js`; the repository cache is
in `server/seniorityCache.js`; Supabase query and row mapping logic is in
`src/seniority/services/DataService.js`. Analysis functions are built from
`vite.seniority.config.js` into `server-generated/seniorityAnalysis.js`.

### Other APIs

| Method and path | Access | Purpose |
| --- | --- | --- |
| `POST /api/admin/upload/pilots` | Tool session required | JSON `{ "csvText": "..." }`; adds a pilot snapshot. |
| `POST /api/admin/upload/projections` | Tool session required | JSON `{ "csvText": "..." }`; adds a projection snapshot. |
| `POST /api/admin/upload/bid-data` | Tool session required | JSON `{ "csvText": "..." }`; replaces uploaded bid periods and inserts their rows. |
| `POST /api/admin/upload/ae-awards` | Tool session required | JSON `{ "csvText": "..." }`; replaces uploaded award dates and inserts their rows. |
| `POST /api/pwa-expert` | Tool session required | JSON `{ "messages": [{ "role": "user", "content": "..." }] }`; each role is `user` or `assistant`, up to 40 messages / 32,000 characters. Returns answer status, answer, and validated source citations. |
| `GET /api/health` | Public | Returns service status, PWA search readiness, and whether Gemini is configured. |
| `POST /api/feedback` | Public; rate-limited | JSON `{ category, message, name?, contact? }`. May write to Supabase and/or send email. |
| `POST /api/reroute-calculator` | Tool session required | Retired endpoint; returns HTTP 410. |
| `POST /api/pas-normalize` | Tool session required | Retired endpoint; returns HTTP 410. PAS parsing now happens in the browser. |

Upload requests use a scoped 20 MB JSON parser and have an upload rate limit.
Ordinary JSON requests have a 64 KB limit. The upload implementations are in
`server.js`.

**Upload implementation note:** `server/atomicUploads.js` and the
`20261026_atomic_admin_uploads.sql` RPC migration exist, but the current upload
handlers in `server.js` perform their own Supabase deletes/inserts rather than
calling `saveAtomicUpload`. A migration should verify whether the RPC is
installed and decide deliberately whether to wire it in; do not assume current
uploads are using the atomic RPC.

## Data and external dependencies

### Supabase

The Seniority server reads these relations from the existing Supabase project:

- Tables: `pilots`, `projections`, `bid_data`, `ae_awards`
- Views: `v_latest_pilots`, `v_projected_pilot_assignments`
- Feedback table: `feedback`

The service-role key is used only by `server.js`. The browser module
`src/seniority/services/supabase.js` references `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY`, but current application code does not import that
module; check before deleting or reusing it.

As last verified, anonymous reads of the six Seniority tables/views return 401,
and the unlocked production Seniority Analyzer still loads. The current
permissions migration is
`supabase/migrations/20261128_seniority_server_only_reads.sql`. Other Supabase
relations, including feedback, were not part of that Seniority read cutover.

Existing database files:

- `supabase/migrations/20260930_latest_pilots.sql` — latest-pilot view and
  supporting index/function.
- `supabase/migrations/20261026_atomic_admin_uploads.sql` — service-role-only
  upload RPC.
- `supabase/migrations/20261128_seniority_server_only_reads.sql` — removes
  public/anonymous/authenticated reads from protected Seniority relations and
  saves prior grants for rollback.
- `supabase/rollback/seniority_server_only_reads.sql` — restores those
  previously saved grants and reopens direct reads.

### PWA documents and Gemini

- Source Markdown: `pwa_sections/processed_markdown/`.
- Retrieval and answer code: `server/pwaRetrieval.js`,
  `pwaSearchService.js`, and `server/pwaExpert.js`.
- Embedding cache: `pwa_embeddings_cache.json`, generated from the local
  Markdown content and checked against a document hash.
- Current embedding model: `gemini-embedding-001`.
- Current answer model: `gemini-3.8-flash`.

The document corpus is local to the repo, but embeddings and answer generation
call Google's Gemini API using `GEMINI_API_KEY`. For a genuinely offline/local
copy, replace both model calls or remove PWA Expert. The embedding cache must
remain writable or be moved to a user data directory.

### Other optional outbound services

- Feedback email uses SMTP when configured.
- `src/utils/analytics.js` calls `window.umami?.track(...)`; no Umami script was
  found in the app source. Confirm whether the hosting layer injects one before
  claiming analytics is disabled.
- No browser code should receive Supabase service-role or AI credentials.

## Environment variable names

Names only; configure values locally and keep them out of Git.

| Variable | Used for |
| --- | --- |
| `PORT` | Express port; defaults to `3001`. |
| `ADMIN_PASSCODE` | Tool unlock and database-upload authorization. |
| `SESSION_SECRET` | Seniority session encryption/signing. |
| `SUPABASE_URL` | Remote Supabase server connection. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase access. |
| `GEMINI_API_KEY` | PWA embeddings and answers. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Optional feedback email. |
| `FEEDBACK_TO_EMAIL` | Feedback recipient. |

`VITE_ADMIN_PASSCODE` must not be used: `VITE_*` variables are browser-visible.
Before a local migration, replace the hosted secrets with fresh local values;
do not copy credentials from deployment logs or source control.

## Local-hosting migration checklist

1. **Choose what “local” means.**
   - Local app + hosted Supabase/Gemini is easier, but still sends data to those
     services.
   - Fully local means replacing the Supabase adapter and Gemini calls, plus
     deciding where local data and backups live.
2. **Build and run the current app first.** From `widget-ai/`, use
   `npm ci`, `npm run build`, and `npm start`. Check `GET /api/health`.
3. **Bind to loopback for a one-computer installation.** `server.js` currently
   binds to `0.0.0.0`; change it to a configurable host defaulting to
   `127.0.0.1`. Vite is also configured for `0.0.0.0` in `vite.config.js`;
   keep that development-only and do not expose its dev server on an untrusted
   network.
4. **Replace the Seniority storage adapter.** Preserve the repository
   interface (`get`, `awardDates`, `awards`, `invalidate`) or define a clear
   replacement. Create a local schema for the four tables and two views; decide
   explicitly whether existing data is copied and how uploads/backups work.
5. **Replace remote AI if offline use is required.** PWA Expert currently sends
   document/question content to Gemini for embedding and answering. Use an
   approved local model or remove that feature. Do not label the app offline
   while Gemini or Supabase remains active.
6. **Make feedback and analytics choices explicit.** Disable SMTP/email and
   external analytics for a no-egress installation, or configure them
   intentionally.
7. **Keep local access and credentials private.** Retain the server-side
   passcode check, generate a strong local `SESSION_SECRET`, keep env files
   outside Git, and protect local database files/backups. The current shared
   passcode also grants database upload access.
8. **Verify the finished copy.** Run `npm test`, `npm run build`, test login,
   each Seniority tab and CSV upload, confirm disabled/retired endpoints remain
   retired, and inspect network activity to verify which services receive
   requests.

## Validation commands

From `widget-ai/`:

```sh
npm test
npm run build
npm start
```

The latest recorded suite run passed 90 tests and the production build
completed. Re-run both after any migration changes.

## Useful implementation files

- `src/App.jsx` — app shell, homepage lock state, navigation, tool components.
- `src/utils/navigation.js` — page path/title mapping.
- `server.js` — Express setup, API registration, Supabase client, static hosting.
- `server/toolAccess.js` — global admin passcode/session gate.
- `server/seniorityRouter.js` and `server/seniorityCache.js` — protected analysis
  API and server cache.
- `src/seniority/services/DataService.js` — current Supabase reads and row
  mapping.
- `server/pwaExpert.js` and `pwaSearchService.js` — AI request and retrieval.
- `server/feedback.js` — feedback persistence/email orchestration.
- `server/TOOL_ACCESS.md` and `server/SENIORITY_PRIVACY.md` — security and
  rollout details.
