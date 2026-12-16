# Seniority access and coordinated rollout

Validation: `npm test` covers the gate, calculated responses and caching.
`bash scripts/testSeniorityPermissions.sh` checks permission cutover and rollback
against a disposable local PostgreSQL instance, never the shared Supabase database.
`node --experimental-websocket scripts/testSeniorityBrowser.mjs` exercises the
preview using synthetic intercepted responses (Chromium debugging port 9222).

## What this gate does and does not do

The homepage admin-passcode gate now protects all tools and APIs first
(see `server/TOOL_ACCESS.md`). After that, knowledge of a current six-digit
employee ID selects the pilot and grants a 30-minute, absolute-expiry seniority
session. It does **not** verify identity or ownership of that ID. No accounts
are introduced. Someone with admin access who knows another valid ID can
select that pilot.

The browser receives only the selected pilot, filter options, calculated
analysis summaries/chart series, and the selected date's matching AE awards in
one scrollable table. Other pilots'
unmasked IDs, full roster arrays, birth/retirement/hire dates, and assignment
datasets are not analysis response fields. AE retains visible names/seniority/
award information by design; authorized visitors can copy information they
are allowed to view. This is not a claim that scraping is impossible.

All reads use the existing server-only Supabase service-role client. Do not
add a browser anonymous-read fallback. Existing calculation bodies are reused
through named pure exports, compiled by the separate Vite SSR build. They run
in Node and return explicit non-roster results; the existing charts remain client
components. `npm run build`, `npm run server`, and `npm test` build that module.

## Safeguards and performance

- Authenticated-encrypted opaque cookies, HttpOnly, SameSite Strict, scoped to
  `/api/seniority`, Secure over HTTPS. No employee ID is readable from the cookie.
  The existing `SESSION_SECRET` must be configured consistently on server
  instances; no anonymous or random-key fallback is used if it is missing.
- Requests with a cross-site browser fetch context are rejected. Sensitive
  responses are `private, no-store`; cookies are not accepted as admin tokens.
- A session is bound to one employee ID. Another lookup revokes the old cookie's
  session. Analysis parameters cannot override the pilot or data source.
- Per-IP gate limit: 15 attempts per 15 minutes. Protected requests: 180 per
  five minutes. These in-memory limits apply per server instance, not globally
  across an autoscaled fleet. Encrypted sessions work across instances sharing
  `SESSION_SECRET`. Logout clears the cookie and locally revokes it; copied
  cookies on other instances can remain valid until absolute expiry. Global
  revocation/rate enforcement requires a shared store.
- No CAPTCHA or account challenge is added in this change.
- Shared server cache: two-minute TTL, coalesced concurrent refreshes, no stale
  or bundled-data fallback when an expired cache cannot refresh.
- Lazy initial load after authorized access and invalidation after successful uploads. Invalidation blocks
  older in-flight loads from repopulating the cache. Other running instances
  refresh within their TTL; uploads do not instantly broadcast across instances.
- AE dates/history caches are bounded and server-side. Full-ID search is exact
  and performed on the server; names/categories support substring search.
  Partial numeric searches intentionally do not match employee IDs.
- Client results contain summaries only, are bounded, and cache for one minute.
  They are cleared whenever a different ID is submitted or the session expires.

## Supabase read cutover — applied and verified

Preview and production use the same external Supabase database. The administrator
applied `supabase/migrations/20261128_seniority_server_only_reads.sql` after the
server-backed app was published.

The read-only audit returned HTTP 401 for anonymous reads of all six protected
relations: `pilots`, `projections`, `bid_data`, `ae_awards`,
`v_latest_pilots`, and `v_projected_pilot_assignments`. The unlocked production
Seniority Analyzer loaded successfully afterward. The migration changes grants;
it does not delete or rewrite pilot rows. It preserves service-role reads and
stores prior grants in the private `wpt_security_backup` schema.

This verifies direct anonymous reads for those six relations, not every possible
read path in the Supabase project. Continue to review exposed
`SECURITY DEFINER` functions, dynamic SQL, custom exposed schemas, and inherited
role grants before claiming a project-wide database audit. Keep
`wpt_security_backup` out of the Data API's exposed schemas.

Previously downloaded copies and old browser state cannot be recalled. Old
pages should reload to use the current server-backed API.

Emergency rollback SQL is in `supabase/rollback/seniority_server_only_reads.sql`.
It restores saved
read grants and therefore REOPENS the prior exposure. It is not run by the app.
