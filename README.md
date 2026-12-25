# Twiggy Genie
**Dec25 QA candidate branch, not deployed:** see [FINAL_QA_2026-12-25.md](FINAL_QA_2026-12-25.md) for changes, honest eval counts, and live release distinction.
An AI-assisted, simulated food-ordering application for India AI Open Round 2 (AI Engineer · Build). No payments, no real restaurant orders. This is a contest review candidate, not a submitted entry. See BUILD_PROVENANCE.md for the recovery of the actual build-window snapshot.

## Run and verify locally
Use Node.js 22+ and the pinned dependencies.
```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
node passkey-miniflare.mjs
node reviewer-local-only.mjs
node eval-model.mjs --local-baseline
```
The last command evaluates 40 supplied intents in a deterministic local mode (no actual model). The local reviewer candidate exercises real D1 and passkey cryptography using a synthetic authenticator, not a real person's device. No external account or paid service is needed.

## Live reviewer experience
Demo: https://twiggy-genie-pilot.harihemachandrika.workers.dev/ — public, zero-cost Free-plan test release (simulated data only).
1. Open the approved HTTPS live link in a current Chrome or Edge browser. Use a valid email (including Gmail), or a test identifier such as reviewer@example.test, and a fictional delivery address; choose a city, dietary preference, allergens and budget. Supported allergen labels: dairy, egg, gluten, peanut, shellfish, soy, tree_nut; common aliases and clear misspellings such as peanuts, milk, diary and diari are normalized visibly. Unknown labels are rejected; never guess or silently drop an allergen. Email is an identifier, not a verified inbox or Google login; avoid real addresses or medical details. Passkey authenticates the account.
2. Create and save a device passkey. Sign out and sign in again to verify persistence.
3. Ask for a meal (e.g. "vegetarian dinner without dairy under 350"), choose a result, review the actual cart and confirm. Try changing quantity before confirmation, then track the simulated order. An order exceeding ₹2,000 requires two explicit yes replies, and impossible requests must be refused.
4. Try requesting a dish that conflicts with the account's allergens. No unsafe recommendation/order should pass.
5. Open a fresh browser profile and ensure the previous account's cart/orders are unavailable.

## MCP evaluation contract
The official SDK uses stateless Streamable HTTP at `/mcp`. The proposed release's `POST /api/eval/token` seeds a separate expiring profile and returns a bearer token. Example body:
```json
{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500,"address":"Synthetic"}
```
Configure a compatible MCP client with the approved HTTPS URL + `/mcp` and `Authorization: Bearer <returned token>`. The eight tools are search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order and cancel_order. Show the human the preview and wait for explicit consent before place_order; if second confirmation is required, the client must explicitly ask again. The server independently checks cart version, owner, expiry, budget and safety. A confirmation ID is single-use. Existing pilot tests require an additional private header; that header is not reviewer access, and it is not included here.

## Safety and costs
- Original dataset IDs, closed status, diet and allergens are enforced; untrusted restaurant descriptions do not enter the model prompt.
- The AI planner is allowed to search or ask a question. Server grounding rejects invented filters; it cannot confirm orders. Order and cart logic are deterministic.
- Sessions are hashed in D1 and state is owner-scoped. Passkeys use ES256 verification, one-use challenges and exact RP origin. Only simulated data. No paid model fallback.
- Provider: Gemma via Cloudflare Workers AI, reviewer demo on the Free plan; max 40 calls per UTC day plus platform allowance. Quota exhaustion fails safely. Owner-approved reviewer endpoint is live with a 40-call daily application cap; template stays disabled by default with placeholder identifiers, and no account settings or secret supplied. No guarantee of capacity under sustained free-tier traffic.
- External MCP clients must implement the consent UI honestly; the server cannot establish that a person really clicked yes just from a JSON field. The reviewer endpoint passed independent page and actual SDK MCP smoke checks, and HTTPS synthetic cryptographic passkey verification. Native device passkey browser verification remains open.
- See ARCHITECTURE.md, RELEASE_STATUS.md and SECURITY_RELEASE.md for data flow, current findings and historical review. See evidence/ for actual results, not hidden test scores.
