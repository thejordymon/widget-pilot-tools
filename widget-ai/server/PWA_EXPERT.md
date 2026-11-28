# PWA Expert grounding

PWA Expert uses the owner's approved quality-first Gemini model. It does not
search the web, upload a managed file-search store, persist conversations on
Google's Interactions API, or reactivate the archived Reroute Calculator.

## Answer flow

1. Validate the conversation before making paid requests.
2. Search the latest question and recent user questions for follow-up context,
   without a separate AI planning call. Previous assistant claims are not
   treated as retrieval facts.
3. Search passages throughout the supplied PWA/SRH files using keyword ranking,
   supplemented by the existing coarse semantic section embeddings. Those legacy
   section vectors cover document prefixes; they are not full-passage vectors.
   Keyword indexing covers the full files. Explicit provision references,
   cross-references, and neighboring passages expand the evidence set.
4. Give Gemini 3.8 Flash at most 24 passages within a roughly 60,000-character evidence
   budget. It selects the evidence needed for its answer, rather than always
   citing three documents.
5. Instruct the model to cite substantive claims and require valid source IDs.
   Expose the actual retrieved passages for review. Optional model quotations
   are shown only when they match the supplied text exactly; omit altered
   quotations rather than throwing away the whole answer. Reject invented
   IDs and incomplete responses. Do not discard a useful
   cited answer merely because a heading or follow-up question lacks a citation.
6. Return useful supported explanations with explicit limitations; ask specific
   clarification questions when user facts are essential. There is no separate
   blanket-veto AI review call.
7. Display cited excerpts and expandable passage context in chat. Service
   failures offer retry without duplicating questions or discarding drafts.

Exact-quote validation proves only that quoted text occurs in the evidence.
Source validation is **not a guarantee** that contract interpretation is correct.
Important decisions still require checking
the agreement. Updating the model does not update the supplied source documents.

## Installed supplements

MOU #25-05, *New Quick Slip Step of Coverage & Section 23 M. 7.
Improvements*, is installed in full as a separate Markdown source, with PDF
page references and distinct MOU citation labels. It supplements rather than
replaces the base agreement. Its additional sick-leave and remedy provisions
are retained, not just the Quick Slip clauses.

The source states a November 10, 2025 signing date, but paragraphs 1 and 2
have programming/notice conditions (PDF page 11). No implementation completion
date has been supplied. Retrieval includes these conditions with relevant MOU
passages, and answer instructions prohibit inferring activation from the
signing date or the sick-leave example's hypothetical completion date.

The text-layer import can be reproduced using
`node scripts/importQuickSlipMou.mjs <original-pdf-path>`.
The source filename and full content participate in the existing embeddings
cache hash, so a restart rebuilds the cache after this source is added.

## Operating considerations

- Flash uses low reasoning for interactive latency, with one generation call.
  Thinking and final text share an 8,192-token output limit.
- Generation has a 45-second provider timeout and the request has a 55-second
  deadline, including retrieval. The client waits at most 65 seconds and handles
  HTML proxy errors without attempting to display them as JSON.
- A successful answer normally uses one generation call plus one query
  embedding request. The optional embedding boost has an 8-second timeout;
  if unavailable, the full-text index still searches the same installed files.
- Model access failures do not silently select a different/cheaper model.
- Cached semantic vectors are reused only when source hashes and vector shapes
  match. Source passage indexing is local; no Supabase records are involved.
- Only evidence-checked answers emit the existing `pwa_answered` event.

Run `npm test` and `npm run build` from `widget-ai`. Mocked tests cover the
mechanics; representative pilot-reviewed examples are needed to evaluate actual
contract-answer accuracy, latency and regressions across models.

Official guidance:
- https://ai.google.dev/gemini-api/docs/whats-new-gemini-3.8
- https://ai.google.dev/gemini-api/docs/pricing
