---
name: Seniority live-data-only rule
description: User's policy on unavailable Supabase data and backup datasets.
---

If the app cannot access live Supabase data, it must not fall back to bundled or sample seniority data.

**Why:** The user said, "if it cant access the live supabase, it should not fallback - i dont know what that data is."

**How to apply:** Surface connection/query failures with a retry action. Do not mask failures as empty datasets or continue analyses using substituted data. A compatibility query that still reads the same live Supabase database is not a bundled-data fallback.
