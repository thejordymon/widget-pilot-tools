# Public closure and admin tool gate

The home page remains public, with the user's exact APB 26.17 notice and
disabled tool cards. The former WidgetAccept page and offer card are removed;
the old `/widgetaccept` URL redirects to the homepage. The footer Admin gear uses the existing database-upload
passcode. A verified session unlocks navigation and every tool API. Database
management inside Seniority Analyzer no longer asks for the same code again;
the employee-ID check still selects the pilot whose analysis is requested.
Reroute calculations remain deactivated even after unlocking.

## Security boundary

- `ADMIN_PASSCODE` stays server-only. No `VITE_ADMIN_PASSCODE` is used, and no
  configured passcode is returned by an endpoint.
- Auth uses signed, random-nonce sessions with a 24-hour absolute expiry.
  The HttpOnly SameSite Strict cookie supports page refreshes and direct routes.
  The existing sessionStorage bearer-token flow is retained for embedded
  previews where third-party cookies may be unavailable. Browser-readable
  tokens are subject to same-origin script/XSS risks; never paste them into chat.
- All tool APIs, including seniority ID lookup and uploads, require the admin
  session. Public exceptions are sign-in/session/logout, feedback and health.
  New API routes default to protected. Cross-site browser requests are rejected.
- Auth is rate-limited to five attempts per IP per 15 minutes. Limits and
  logout revocation are per server instance. A copied token on another instance
  may remain valid until expiry; rotating the passcode invalidates all tokens.
  A shared revocation/rate-limit store would be needed for fleet-wide guarantees.
- Lock tools clears this tab's bearer token and the access/seniority cookies,
  and signals other open tabs to lock. Expiry and authorization failures also
  remove tool UI. Previously viewed/downloaded information cannot be recalled.
- Public tool URLs redirect to the home notice if the HTTP request lacks a
  session. The SPA additionally checks server session status before rendering
  a tool; a manipulated client flag alone cannot authorize its APIs.
- This is access control, not DRM. Previously distributed browser-only
  calculators and JavaScript cannot be recalled or made secret retroactively.

## Shared database is a separate exposure

This gate does **not** modify Supabase grants, RLS policies, or public keys.
A separate migration, `supabase/migrations/20261128_seniority_server_only_reads.sql`,
was applied to the shared database. The read-only audit returned 401 for all six
protected Seniority relations, and the unlocked production analyzer loaded
afterward. The audit reports only whether a row can be read and never outputs
record values or keys.

The verification covers those six relations, not every object in the database.
Other exposed relations, custom schemas, inherited grants, and all possible RPC
paths still require a separate review. See `server/SENIORITY_PRIVACY.md`.

Anyone with this passcode also has database upload/write access. The user
explicitly selected that tradeoff after it was explained. Do not separate or
change the passcode without asking.

## Policy and publishing

Restricting access does not establish compliance with Delta IT policy or APB
26.17. The user should obtain written guidance before operating the tools.
No actual passcode is entered during automated verification: server tests use
synthetic credentials, and browser tests stub authenticated responses.
Nothing is published or enabled for a private copy as part of testing.

Checks: `npm test`; `node scripts/testToolAccessProduction.mjs` after
`npm run build`; and the Chromium browser harness described in
`server/SENIORITY_PRIVACY.md`. The production-process test clears database/AI
configuration and uses synthetic credentials only.

The current server-backed app is published. Existing open older pages may still
contain previously delivered browser-only UI; reload them to use the current
version. Protected API requests remain enforced by the server.
