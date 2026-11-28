---
name: Seniority access tradeoff
description: User-approved privacy and access approach for the Seniority Analyzer
---

Keep the Seniority Analyzer's access convenient: the user approved a server-side
employee-ID knowledge check rather than approved pilot accounts. Preserve the
existing analysis functions and minimize loading delays with server-side caching.
Do not describe knowledge of an employee ID as verifying the person's identity
or ownership of that ID.

**Why:** The user chose to discuss alternatives to accounts, emphasized that
loading time should not be impacted much, and approved making the basic gate
before any pilot information reaches the browser.

**How to apply:** Keep raw pilot data server-side and return scoped results.
Explain remaining risks of known or guessed IDs honestly. Do not add sign-in or
pilot-approval requirements without revisiting the choice with the user.

Keep AE awards in a single scroll view, without pagination or the explanatory
note about masked IDs and full six-digit searches.

**Why:** The user clarified that they misunderstood the pagination plan and
explicitly requested the single scroll view instead.

**How to apply:** Preserve the server-side access gate, masking and search while
showing all matching awards for the selected date together.

Coordinate permission cutovers with the running app, not just the preview.

**Why:** The published older app reads directly from the same Supabase database.
Revoking anonymous reads before publishing the server-backed version breaks
that older app; changing frontend code alone does not close direct database reads.

**How to apply:** Verify the server-backed app, publish it, then have the existing
Supabase administrator apply and verify permission restrictions. Do not claim
the direct-read exposure is closed until that verification is complete.
