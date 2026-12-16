# Widget Pilot Tools — Current Threat Model

This replaces an early assessment that described browser-side Supabase reads,
no server-side tool gate, and an active reroute API. Those statements no longer
match the current implementation.

## Current system

- Public homepage and static app: React/Vite.
- Express backend: `widget-ai/server.js`, with tool APIs gated by the server-side
  admin session.
- Seniority data: read and written through the server's Supabase service-role
  client. The browser does not receive raw roster datasets.
- PWA Expert: local Markdown retrieval plus external Gemini embeddings and
  answer generation.
- Feedback: public endpoint that can write to Supabase and send through SMTP.
- PAS Analyzer: client-side parsing. Reroute and legacy PAS normalization
  endpoints return 410.

## Assets and trust boundaries

- **Pilot records:** employee IDs, names, seniority, bid, projection, and award
  data.
- **User-submitted content:** Pilot Activity Statements, feedback, and PWA
  questions.
- **Credentials:** admin passcode, session secret, Supabase service-role key,
  Gemini API key, and optional SMTP credentials.
- **Browser → Express:** all API input is untrusted. Tool APIs require server
  authorization except health, feedback, and admin sign-in/session/logout.
- **Express → Supabase:** the backend holds a privileged server-only key.
- **Express → Gemini/SMTP:** user questions and retrieved passages can be sent
  to Gemini; feedback may be emailed through configured SMTP.

## Existing safeguards

- The homepage passcode produces a signed 24-hour tool session. The passcode
  also grants Seniority upload/write access.
- Seniority requires a six-digit employee-ID knowledge check and a separate
  30-minute session. This does not verify identity or ownership of the ID.
- Seniority analysis endpoints return scoped calculations rather than raw
  roster datasets. AE employee IDs are masked in the response.
- Anonymous SELECT was revoked from the four Seniority tables and two related
  views. The read-only audit returned 401 for all six; the unlocked production
  analyzer loaded after the cutover.
- PWA Expert validates generated citations against retrieved source IDs and
  rejects unverified answers.
- Reroute calculation and legacy PAS-normalization APIs are retired.

See `widget-ai/server/TOOL_ACCESS.md`,
`widget-ai/server/SENIORITY_PRIVACY.md`, and
`widget-ai/SELF_HOSTING_HANDOFF.md` for implementation details.

## Remaining risks and handoff notes

- Anyone who knows the admin passcode can upload and replace datasets.
- Rate limits and logout revocation are in-memory and scoped to one server
  process; they are not shared across multiple instances.
- The separate Seniority ID gate is not identity verification.
- The database cutover covered the four named tables and two related views.
  Other Supabase relations, exposed schemas, inherited grants, and all possible
  RPC paths were not comprehensively audited.
- The current upload handlers use direct delete/insert operations. The atomic
  upload helper and SQL migration exist but are not wired into those handlers.
- Local app hosting would still use remote Supabase and Gemini until those
  dependencies are replaced.
- Deleting a source archive from the current workspace does not remove copies
  from earlier saved versions.
