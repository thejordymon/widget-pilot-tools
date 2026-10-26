---
name: Pilot snapshot query scale
description: Performance constraints when loading each pilot's latest retained snapshot
---

When selecting each pilot's latest available snapshot, treat the retained history as a large dataset rather than as one current roster. Preserve older snapshots for fallback, but prefer a database-side latest-per-employee result over sending every historical row to each browser.

Here, retained snapshots mean records in the live Supabase database, not bundled backup files. The user's [live-data-only rule](seniority-live-data-only.md) prohibits substituting local/sample data when Supabase is unavailable.

**Why:** In a real load, retained pilot history was much larger than a single upload. Sequential browser pagination was slow, while excessive parallel requests caused database statement timeouts.

**How to apply:** Benchmark changes against the full retained history, use bounded concurrency until a database-side solution exists, and do not remove the only older records needed for fallback.

Supabase schema changes for this project need to be applied to the existing Supabase project separately from Replit code changes; the app's service-role API cannot execute SQL migrations.

**Why:** A read-only latest-per-employee view could be added in code but was unavailable to the app until the SQL was run in the Supabase SQL editor. The app's credentials expose data APIs, not database DDL.

**How to apply:** Keep schema changes in a versioned SQL file, have a database administrator apply them in Supabase, and verify the live API result and timing before considering the feature complete.