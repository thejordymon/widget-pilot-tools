---
name: Pilot snapshot query scale
description: Performance constraints when loading each pilot's latest retained snapshot
---

When selecting each pilot's latest available snapshot, treat the retained history as a large dataset rather than as one current roster. Preserve older snapshots for fallback, but prefer a database-side latest-per-employee result over sending every historical row to each browser.

**Why:** In a real load, retained pilot history was much larger than a single upload. Sequential browser pagination was slow, while excessive parallel requests caused database statement timeouts.

**How to apply:** Benchmark changes against the full retained history, use bounded concurrency until a database-side solution exists, and do not remove the only older records needed for fallback.