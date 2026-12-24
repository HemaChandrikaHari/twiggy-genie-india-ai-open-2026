# Current architecture (private review candidate)
## Request flow
Browser UI (worker-ui.mjs, adapted by passkey-worker.mjs)
→ Worker HTTP routes (worker.mjs)
→ owner lookup from hashed bearer; D1 owner snapshot (d1.mjs)
→ shared Commerce domain (core.mjs)
→ response/UI update and atomic D1 owner commit.

Natural-language /api/chat → ProviderGenie (planner.mjs) → Workers AI Gemma for one search/clarify decision → strict Zod validation → catalogue grounding (grounding.mjs) → server intent constraints and safe recommendations. The model never gets write, confirm, or purchase authority. Choice and yes are handled by dialogue state, not the model. The local Genie mode is deterministic and is reported separately.

MCP /mcp → official SDK WebStandardStreamableHTTPServerTransport → eight typed tools (mcp-tools.mjs) → same Commerce/domain and D1 owner scope. Genie calls the shared domain directly; those calls are not MCP protocol calls. The benchmark separately observes actual MCP protocol calls.

## Persistence/auth
- D1 owner_state stores bounded user-specific payload and revision; token_index maps SHA-256 bearer digest to owner + expiry. Auth sessions are random, not raw passwords or bearer values in D1.
- Passkey start/finish uses exact RP origin, 120s challenges consumed once atomically, ES256 and user verification. Login issues a new session; logout revokes it. One passkey per account, no account recovery or verified email.
- Owner-state compare-and-swap + nonce-guarded token-index mutations in an atomic D1 batch reject concurrent stale writes. Guests expire; registered simulated histories persist. This is not a normalized high-scale commerce database.
- Whole-cart diet, allergen, city, restaurant opening, active budget and ETA checks run on add/preview/place; preview binds cart version and expiry. Revalidation and single-use confirmation prevent stale/replayed orders. Above ₹2,000 a second confirmation is required; MCP client consent is a trust boundary.
- ETA is simulated Haversine travel at 25 km/h plus prep, not routing or a delivery guarantee.
- Rate limiting bounds body bytes and per-source/global requests. D1 one-row atomic UTC-day reservation bounds model calls. Platform Free plan independently caps usage. A distributed attacker can still deplete shared capacity; no unlimited scale claim.

## Entry points
- pilot-model-worker.mjs: currently tested external mode; mandatory private key, explicit trial opt-in and exact model. Locked after every test.
- reviewer-worker.mjs: proposed normal sign-up candidate, delegating to passkey-worker.mjs, tested locally; **do not deploy ungated without explicit release approval, public rate/availability review and real browser verification**.
- worker.mjs and http.mjs: older local and shared domain endpoints, not the public passkey entry.
- eval-model.mjs: sample intent metrics from real protocol, distinguishing model calls, domain calls and MCP requests.

## Release gate
No public live link/repository or competition submission at this checkpoint. Need independent code understanding, real browser sign-up/login and hosted MCP reviewer flow on the approved release, dependency/secret scan, permission for public source/dataset, zero-cost availability through Jan31, documented present limits and a rollback. Keep pilot off between tests. See docs/history/ for historical checkpoints and architecture alternatives.
