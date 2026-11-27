---
name: PWA grounded-answer priorities
description: User-approved quality and model-cost tradeoff for PWA Expert
---

Prioritize grounded-answer quality over the cheapest or fastest model. The user asked for the "latest and best for grounded answering" and explicitly chose Gemini 4 Carbon after seeing its higher prices and potential latency versus Gemini 3.8 Flash.

**Why:** Pilots use this tool to interpret the supplied agreement; the user chose the quality-first option.

**How to apply:** Do not silently substitute a cheaper model when access fails. Explain cost and latency tradeoffs before changing the model strategy. A newer model alone is not proof of improved accuracy; retain source-evidence checks and evaluate representative questions.

Carbon's reasoning and final text share the output-token budget, and dense questions can exceed a 90-second API timeout even when a simple question works.

**Why:** A live multi-provision reserve question timed out despite a successful short definition question. Google's Carbon migration guide recommends at least 32,768 combined output tokens and allowing several minutes for complex reasoning.

**How to apply:** Test a representative complex question, not only a connectivity prompt, when tuning budgets/timeouts. Keep these allowances and cost implications in view when comparing interactive latency.
