# Twiggy Genie — critical requirements and acceptance gates
Candidate CRD here means critical requirements document, not a claim of reading the previously installed Windows CRD skill. Authoritative spec remains user-supplied brief.

| Priority | Invariant | Acceptance evidence/check |
|---|---|---|
| P0 | Dietary profile, allergen, city and open status always protect every line | catalog and add/preview/place regression, foreign actor fails |
| P0 | Total of all cart lines including pre-existing items <= active user request cap and profile budget | Previously ₹341 existing + ₹114 new placed as ₹455 after asking under ₹300; now central policy and mixed REST/MCP regressions prevent it. Both Genie modes tested. |
| P0 | User-level intent constraints cannot silently widen via other endpoint, quantity edit, or stale preview; user may remove violating line | account policy narrows cap, allergy and ETA/spice; whole-cart validation at increase, preview, place; new policy updates version. Cross-path tests and direct cap test. Conservative no widen/reset during an active order, request clarification/conflict; policy clears on successful placement. Need explicit safe new-order reset UX. |
| P0 | Server confirmation bound to owner, version, expiry and one-use | replay/cross-user/expiry tests; invalidated by mutation/policy change. Persistent restart tested; multi-worker atomic transaction still required. |
| P0 | Model never authorizes placement | mock provider rejects forged place and invalid shape; user typed yes path. External MCP second-confirmation flag still trust boundary; explicit staged second challenge / human UX verification needed for deployment. |
| P0 | No external costs/real food orders | no provider or deployment used; only local mock/SDK and simulated order.
| P1 | Per-user secure authentication/persistence | local hashed passwords/token and restart test; D1 required, rate limits/revocation/production auth. |
| P1 | Complete public contract and honest agent results | actual SDK loopback test, 40 deterministic sample eval not actual M6; remote Inspector run and genuine LLM eval needed before submit. |

### Required negative regression matrix before release
1. Existing cart has high total/known allergen/stricter diet/ETA: reject full preview, preserve non-new lines, offer removals; never place under a conflicting request.
2. Quantity changes and login from another transport/session, search cap followed by direct cart add, expired/version-invalid/cross-user/replayed confirmation, double confirm >₹2k.
3. Named restaurant description injection, malicious model plan/extra fields, raw personal information and unknown allergy terms, no provider available. 
4. Concurrent requests at separate Worker isolates and forced DB errors: only one order per confirmation, rollback whole transaction, no partially consumed confirmation.
5. Auth expiry, token revocation, body limits, quota abuse and cost cap; safe malformed profile input. Rollback migration, verify live link in independent session through Jan31.

Release decision: private local build only. D1/actual LLM/security hardening and remote QA unresolved.

Worker checkpoint: shared SDK tool registry and account-bound state use a SQL compare-and-swap commit; SQLite tests verify concurrent replay and guardrail paths. Global row is bounded and not normalized, so production persistence and live validation remain open. The actual local D1 migration is verified separately.
Actual local D1/workerd direct-dispatch restart and concurrency smoke passed. This supersedes the earlier emulator limitation, but not the external HTTPS gate.
Worker UI milestone added bounded streamed input, per-source/global fixed-window D1 counters, logout, pruning, safe error response, and authenticated order listing. Prototype caps intentionally keep evaluator token contract intact (60/min per source); no claims of all future evaluator traffic or production abuse resistance.
Owner-state follow-up: D1 owner-specific CAS + atomic token index batch, hashed bearer lookup and distinct-user writes. Guest cleanup bounded; account persistence and replay invariant verified against local runtime. No production schema migration or cloud account. Prior global-row implementation superseded.
Native async KDF and cached city-index search are verified locally. Mock model tool-call parsing and persisted quota passed, no real model. Template placeholder and migrations 0001–0004 require controlled deployment workflow; CPU proof must be obtained from actual free-hosted synthetic requests.
Passkey candidate: fixed origin/RP, 120s single-use challenge, required user verification, server library ES256 signature/counter verification and owner CAS issuance. No legacy password fallback. Migrations 0001–0005 for fresh local, only 0005 on already migrated isolated pilot if separately approved. Device access/recovery and real browser/hosted CPU remain open.
Model pilot extends passkey gate with explicit synthetic-only opt-in and exact Cloudflare model, 40/day atomic reservation and 256 completion cap; no paid fallback. Separate actual MCP JSON-RPC evaluation calls from domain/mocked model events. Local benchmark and test logs kept separate from genuine hosted model evaluation.
Gemma follow-up uses documented thinking-disabled parameter and exact single strict function with enumerated parse diagnostics. No new migration; shared daily reservation. No automatic fallback or relaxed security. Local tests and deterministic baseline only.
Grounding diagnostics expose field names only, not raw model values. Explicit monetary versus ETA bounds tested. No changes to owner persistence, passkeys, pilot gate or model daily quota. Real improvement unverified.
