# PWA Expert grounding

PWA Expert uses the owner's approved quality-first Gemini model. It does not
search the web, upload a managed file-search store, persist conversations on
Google's Interactions API, or reactivate the archived Reroute Calculator.

## Answer flow

1. Validate the conversation before making paid requests.
2. Resolve follow-up context into a standalone question and complementary search
   queries. The user's actual wording is always searched too.
3. Search passages throughout the supplied PWA/SRH files using keyword ranking,
   supplemented by the existing coarse semantic section embeddings. Those legacy
   section vectors cover document prefixes; they are not full-passage vectors.
   Keyword indexing covers the full files. Explicit provision references,
   cross-references, and neighboring passages expand the evidence set.
4. Give Carbon at most 24 passages within a roughly 60,000-character evidence
   budget. It selects the evidence needed for its answer, rather than always
   citing three documents.
5. Require source IDs on answer paragraphs and exact supporting quotations from
   the supplied passages. Reject invented IDs, altered quotations, incomplete
   responses, and uncited paragraphs.
6. Run a separate Carbon review for source support, material exceptions and
   PWA/SRH precedence. Withhold answers that fail validation/review.
7. Display cited excerpts and expandable passage context in chat. Service
   failures offer retry without duplicating questions or discarding drafts.

Exact-quote validation proves only that quoted text occurs in the evidence.
The model-based review is an additional safeguard, **not a guarantee** that
contract interpretation is correct. Important decisions still require checking
the agreement. Updating the model does not update the supplied source documents.

## Operating considerations

- Carbon uses low reasoning for query rewriting and medium reasoning for both
  answering and review. Thinking and final text share the output-token limit.
- Complex questions can take minutes. Keep provider timeouts and combined
  output-token limits aligned with Google's Carbon migration guidance.
- A successful answer normally uses three generation calls plus one query
  embedding request, so it costs more than the previous single-answer call.
- Model access failures do not silently select a different/cheaper model.
- Cached semantic vectors are reused only when source hashes and vector shapes
  match. Source passage indexing is local; no Supabase records are involved.
- Only evidence-checked answers emit the existing `pwa_answered` event.

Run `npm test` and `npm run build` from `widget-ai`. Mocked tests cover the
mechanics; representative pilot-reviewed examples are needed to evaluate actual
contract-answer accuracy, latency and regressions across models.

Official guidance:
- https://ai.google.dev/gemini-api/docs/whats-new-gemini-4-carbon
- https://ai.google.dev/gemini-api/docs/pricing
