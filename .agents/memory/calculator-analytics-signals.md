---
name: Calculator analytics signals
description: When calculation outcomes should count as user activity in the pilot tools app
---

Do not record a completed calculation simply because a calculator rendered a result from its initial sample or default inputs.

**Why:** The Time Card tool parses a sample immediately and the Payback tool calculates defaults automatically. Counting those results would inflate completion metrics on page visits.

**How to apply:** If adding outcome events for these tools, wait for a clear user-initiated action with valid non-sample input; keep pasted content and employee details out of analytics.