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

## Required Supabase cutover — not automatically applied

Preview and production use the SAME external Supabase database. Code changes
alone cannot block its existing anonymous REST read access.

1. Build and verify the preview using the existing service-role connection.
   Confirm the server can read every required table and view.
2. Publish the server-backed app. Verify employee lookup, all four tabs,
   historical AE search, and admin database status on that published version.
3. In the existing Supabase SQL editor, review and run
   `supabase/migrations/20261128_seniority_server_only_reads.sql`.
   It changes **permissions only**, not pilot rows. It revokes public/anonymous/
   authenticated SELECT on raw tables and dependent public views, including
   column-level SELECT grants. It preserves server service-role reads.
4. Inspect all exposed SECURITY DEFINER functions/RPCs and custom exposed
   schemas for alternate read paths. The migration stops for obvious public
   definer functions referencing protected tables, but dynamic SQL and functions
   in other schemas still need administrator review. Audit grants to inherited
   roles too. Do not expose `wpt_security_backup` through the Data API.
5. Verify direct anonymous reads of every protected table/view are denied,
   while the published server API still works after a correct ID check.
   Test both a cold and warm request. Existing open old-version pages must reload.

Until steps 3–5 are completed, raw anonymous database access remains a known
open exposure. Do not describe this feature as fully secured before cutover.
Previously downloaded/cached copies and Git history cannot be recalled.

Emergency rollback SQL is in `supabase/rollback/seniority_server_only_reads.sql`.
It restores saved
read grants and therefore REOPENS the prior exposure. It is not run by the app.
