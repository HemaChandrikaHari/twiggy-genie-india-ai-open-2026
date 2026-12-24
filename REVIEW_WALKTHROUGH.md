# Independent preparation
Read the current README and ARCHITECTURE. Use the code to answer these questions in your own words; this is practice, not a script or assistance during the actual walkthrough.

1. Trace one natural-language order from `worker-ui.mjs` to `worker.mjs`, `planner.mjs`, `grounding.mjs`, `core.mjs`, and `d1.mjs`. Identify exactly where the model stops and where the human confirms.
2. Trace a client MCP call via `mcp-tools.mjs`. How does a token identify one owner? What happens on replay or stale revision?
3. Inspect `setIntent`, cart validation, preview and place. Reproduce the old mistake: an existing ₹341 cart plus a later request under ₹300 must not place a ₹455 order. Which invariant repairs it? What does the regression test prove?
4. Inspect model grounding. Explain why invented cuisine/rating/name restrictions caused false no-match results and how explicit user and catalogue constraints now take precedence. What happens for an unsupported or vague request?
5. Explain why the password-based hosted prototype was replaced by passkeys; what did actual synthetic authentication verify, and what was not tested? What does one-use challenge mean?
6. Read evidence and compare the old live benchmark, targeted correction, and full fresh candidate separately. Explain failures honestly; safe refusal does not automatically score as success. Actual hidden scores are unknown.
7. Name real limitations: missing native browser test at this checkpoint, external MCP human-consent trust boundary, shared daily quota, limited multi-turn swaps, no login recovery, simulated ETA.
8. Explain your own use of AI to build/review/test the code. Be specific about which tests you personally verified and do not claim to have written manually what AI assisted with.

Before submitting, perform the real browser reviewer test from README; check the actual repo history and live route, not just a private ZIP. Do not have another person or AI take the timed personal walkthrough.
