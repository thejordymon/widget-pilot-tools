# Widget Pilot Tools — Project Notes

## Communication

Use simple, everyday language.

## Current source of truth

Read [`widget-ai/SELF_HOSTING_HANDOFF.md`](widget-ai/SELF_HOSTING_HANDOFF.md)
before taking on local hosting or changing backend routes. It lists the current
pages, APIs, auth, external services, data sources, and migration steps.

## Current architecture

- React 19 + Vite frontend; Express API in `widget-ai/server.js`.
- Production build: `cd widget-ai && npm run build`; run with `npm start`.
- Tool pages and APIs require the server-side admin passcode session. That same
  passcode also authorizes Seniority database uploads.
- Seniority reads use the server-only Supabase service-role client. There is no
  bundled/sample-data fallback. The six pilot tables/views were cut over to deny
  anonymous reads; the anonymous audit returned 401 and the unlocked production
  analyzer loaded afterward.
- PWA Expert uses local Markdown sources plus remote Gemini embeddings and
  Gemini 3.8 Flash. It returns source-validated citations.
- PAS parsing runs in the browser. The old PAS-normalization API returns 410.
- Reroute calculations are disabled; the page retains the archived prompt.

## Maintenance rules

- Keep service-role, AI, SMTP, passcode, and session secrets on the server.
  Never use `VITE_*` for secrets.
- Do not run synthetic writes against the shared Supabase project.
- Do not add a local or bundled Seniority fallback when live data is unavailable.
- Keep the archived reroute prompt available only as the current reference page;
  do not re-enable its calculation API unintentionally.
- Review `widget-ai/server/TOOL_ACCESS.md` and
  `widget-ai/server/SENIORITY_PRIVACY.md` for auth and data-handling details.

## Validation

From `widget-ai/`:

```sh
npm test
npm run build
```
