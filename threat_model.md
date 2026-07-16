# Threat Model

## Project Overview

Widget Pilot Tools is a publicly deployed React + Vite application with an Express backend. It provides pilot-facing tools for contract Q&A, reroute-pay calculations, pilot activity statement processing, feedback submission, and a seniority analyzer backed by Supabase data. The main production trust boundaries are the public browser client, the Express API in `widget-ai/server.js`, the Supabase backend used by the seniority feature, and external Google Gemini APIs used for AI-assisted features.

This deployment is public (`https://widgetpilot.tools`). Production analysis should therefore assume any browser-visible code, public route, or unauthenticated API can be reached by arbitrary internet users.

## Assets

- **Pilot employment and seniority data** — employee IDs, names, seniority numbers, category assignments, hire dates, retirement dates, bid data, and AE award data. Exposure would reveal sensitive employment information at scale.
- **Pilot schedule and pay records** — PAS uploads, reroute details, and other user-submitted scheduling/pay data. These records can contain personal operational and compensation information.
- **Administrative data-management capability** — the ability to upload, replace, or delete seniority, bid, projection, and AE datasets. Abuse would let an attacker tamper with business-critical calculations shown to users.
- **Application secrets and paid integrations** — Gemini API access, SMTP credentials, Supabase service-role credentials, and any billing-backed public API usage. Abuse can create direct cost and service disruption.
- **Feedback pipeline** — stored feedback records and outbound email notifications. Abuse could create spam, mailbox flooding, or database noise.

## Trust Boundaries

- **Browser → Express API** — all `/api/*` routes accept untrusted input from public clients. The server must authenticate and rate-limit sensitive or costly operations.
- **Browser → Supabase (direct client access)** — the seniority feature uses `@supabase/supabase-js` directly in browser code. Any data exposed there must be safe for all public users, and any write path must be protected server-side or by strict RLS tied to real user identity.
- **Express API → Google Gemini** — public requests can trigger third-party model calls that consume paid quota and may transmit sensitive user-provided content.
- **Express API → Supabase service role / SMTP** — backend secrets allow privileged database writes and email delivery. Public endpoints invoking these integrations need abuse protection.
- **Public user → Admin capability** — the seniority upload/manage surface is an admin boundary and must not rely on client-side-only secrets or browser session flags.
- **Production vs dev-only code** — `widget-ai/` is production scope. `attached_assets/`, `artifacts/mockup-sandbox/`, and similar imported reference material are dev-only unless a runtime import or route makes them reachable.

## Scan Anchors

- **Production entry points:** `widget-ai/src/main.jsx`, `widget-ai/src/App.jsx`, `widget-ai/server.js`
- **Highest-risk areas:** `widget-ai/src/seniority/**`, `widget-ai/server.js`, `widget-ai/pwaSearchService.js`
- **Public surfaces:** all frontend routes, `POST /api/pwa-expert`, `POST /api/reroute-calculator`, `POST /api/pas-normalize`, `POST /api/feedback`, `GET /api/health`
- **Admin surface:** `widget-ai/src/seniority/components/PasscodeGate.jsx` + upload flow in `widget-ai/src/seniority/components/FileUpload.jsx` and `widget-ai/src/seniority/services/DataService.js`
- **Usually ignore as dev-only:** `attached_assets/**`, `artifacts/mockup-sandbox/**`, archived zips and scratch source snapshots

## Threat Categories

### Spoofing

The project has an admin boundary for seniority data management, but the current design uses browser-side logic rather than a server-verified identity. The application must require a real server-side authorization decision before granting admin capabilities or permitting dataset mutations.

### Tampering

The seniority analyzer includes upload flows that can replace or delete central dataset records. The system must ensure only authorized administrators can trigger these writes, and mutation paths must not be exposed to anonymous public clients through browser-accessible credentials or client-enforced checks.

### Information Disclosure

The seniority feature handles large datasets containing employee identifiers, names, dates, and award information. The system must not deliver full sensitive datasets to arbitrary public browsers, and search results must be scoped so users can access only data they are authorized to view.

The PAS and reroute tools process sensitive pilot scheduling and pay information. Errors and logs must avoid exposing submitted content or internal secrets.

### Denial of Service

Multiple public endpoints trigger paid or resource-intensive backend actions such as Gemini generation, semantic search, email delivery, and database writes. The system must enforce authentication, request throttling, and abuse controls so anonymous internet traffic cannot exhaust API budget, flood operators, or degrade service availability.

### Elevation of Privilege

Any admin-only workflow implemented entirely in frontend code is vulnerable if secrets are bundled into client assets or checks are stored in browser state. Admin access must be enforced server-side, and direct Supabase write access from the public browser must be avoided unless tied to authenticated identities with least-privilege RLS.
