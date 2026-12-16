# Widget Pilot Tools

React + Vite frontend with an Express API for protected tools, Seniority
analysis, PWA Expert, and feedback. The homepage currently shows the
decommission notice and disables tool cards until the admin passcode is entered.

## Handoff and local hosting

See [`SELF_HOSTING_HANDOFF.md`](./SELF_HOSTING_HANDOFF.md) for the current page
and API routes, authentication, data sources, external services, migrations,
and local-hosting checklist.

## Run locally

```sh
npm ci
npm run build
npm start
```

The Express server defaults to port `3001` and serves the built `dist/` app.
It currently binds to `0.0.0.0`; change the bind host before using it as a
local-only instance. Supabase and Gemini are still remote dependencies.

## Tests

```sh
npm test
```
