# Twiggy Genie — Product requirements draft
**Scope:** India AI Open 2026 Round 2. Original challenge: independent solo build, AI-tool assistance allowed only with entrant's ownership and understanding. Target Dec26, official deadline Dec27 11:59 PM IST; public HTTPS live until Jan31. This private candidate is not submission-ready.

## Problem, users, journeys
A food-ordering assistant for users of six cities (120 restaurants, 3,000 dishes, 40 official intents). Users need affordable, dietary/allergen compatible meals and honest approximate arrival times. A legitimate request can be ambiguous or follow an existing cart. User journeys: signup/login and profile → natural-language search or MCP search/menu → choose/add/change quantities → server-enforced whole-cart constraints → preview → explicit yes (second yes over ₹2,000) → simulated order → track/cancel. Direct MCP clients should use the same authority/guardrails and exact eight tools. Existing cart lines are preserved when new constraints conflict; user must decide how to resolve.
 
All ordering fictional. No real payment. Production model must fail closed when provider unavailable. No subscription, card, surprise usage fees, public PII or secret. No guarantee actual food safety; dataset is simulator only.

## Requirement traceability (working vs outstanding)
| Rubric | Local proof | Completion gate |
|---|---|---|
| M1 (10) | signup/login HTTP API, hashed scrypt passwords and expiring hashed tokens, local restart test | real signup/profile UI, D1, revoke/expire/ownership and abuse protection |
| M2 (15) | exact catalog IDs, profile and active request constraints, ETA based on simulated coordinate + prep, cart/order life/closed tests | actual address input, ETA disclosed approximation, live API all operations |
| M3 (20) | actual localhost official MCP client typed tools, 8 listed, auth/cart/preview/place and mixed transport safety tests | Worker HTTPS remote endpoint, Inspector and separate signed-out judge access, all eight calls incl track/cancel |
| M4 (20) | deterministic chatbot and optional mocked constrained provider with preview/yes; limited quantities/clarification | actual model-backed planning, complete swaps and context, real tool trace/streaming, visible cart |
| M5 (15) | profile and account active request whole-cart checks, single-use owner/version/expiry confirmation, cross-transport regressions, structural no descriptions | production transaction concurrency, high value MCP trust boundary test, hidden injections/constraint tests |
| M6 (10) | 40 local deterministic intents, 34/40, no model/actual MCP in benchmark (separate SDK tests) | at least 25 actual agent/tool intents, record actual task success/violations/latency/model + tool calls/cost, explicit failures |
| Engineering (10) | private archive, README/architecture/requirements and test logs | public repository created after unlock, CI/security checks, production smoke test through Jan31, rollback/failure test, final docs |
| Good-to-have/bonus | live cart and state traces in UI, not streaming/model trace | only after core: actual streaming, memory, push tracking, voice/Hinglish/group/time/weather |

## Success and measurement
No unsafe orders in held-out tests; 100% per-user isolation and preview/confirmation invariants; measure actual task success and failures across 40 intents. Report actual model use/cost separately from local deterministic and mock provider. User understands code and personally completes walkthrough.

## Explicit exclusions
No real purchases, no paid services, no invented leaderboard points, no false authorship claims; do not publish or submit until user understands/approves and release gate passed.

Worker checkpoint: local Worker API port and D1 revisioned persistence prototype implemented; no public site, browser UI on Worker, genuine provider usage, or remote MCP verified. Do not mark these mandatory requirements complete.
Worker UI milestone implements normal account signup/login, cart, explicit preview/confirmation, order list/tracking and actual domain trace. Real local workerd API verification passes; browser executable absent in this environment so actual visual flow remains unverified; no public UI.
Persistence follow-up: one-owner bounded state + normalized identity and token index replace shared row; tests prove independent-user concurrency and unique signup. Production deployment, fully normalized commerce, actual model and browser checks still not done.
Free-plan candidate: local auth with explicit KDF, Worker CPU hot-path search improvement and documented model tool-call adapter + daily quota cap implemented; actual cloud CPU, model inference, public URL and production security still unverified.
M1 alternative: standards-based passkey signup/login is allowed by exact original brief (no password requirement); profile address and owner bearer preserved. Isolated pilot prototype, cryptographic synthetic and local runtime tests; browser/hosted CPU not verified.
M4/M6 follow-up isolated model candidate: explicit double opt-in gate, read-only function-call provider, model usage/attempt trace, official >=25-intent harness. Real model and hosted evaluation not executed by private build; no claim of score. Full swap/streaming and Genie internal protocol tool use remain gaps.
Gemma-only candidate: explicit provider unavailable distinct from valid clarification, diagnostic event fields non-content, safe refusals for impossible named/quantity requests. Actual hosted Gemma and full M6 still pending.
Grounding follow-up: validated model action plus catalogue/user explicit constraints; five mocked regressions cover overfilter failures and no widening unsupported requests. Real model evaluation from former candidate remains separate and unchanged.
