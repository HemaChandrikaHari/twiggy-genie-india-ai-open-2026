# Round 2 submission checklist (draft)
**Not submitted.** Target December 26, 11:59 p.m. IST to accommodate the earlier public rules; the user's dashboard says December 27.

## Draft three-line build summary (review personally before using)
- Twiggy Genie simulates food ordering using an AI-assisted constrained planner, real typed MCP tools, and a per-user authenticated cart and order flow.
- It grounds searches in the supplied catalogue and independently enforces dietary restrictions, allergens, restaurant status, aggregate budget, and explicit confirmations before any simulated order.
- It includes a reproducible sample-intent evaluator, regression tests and a zero-cost Cloudflare deployment candidate; reported test results and limitations are versioned in the repository.

## Gates
- [x] Actual December 24 build-window source snapshot recovered, hash verified; prior local-only Git history unavailable, transparently disclosed in BUILD_PROVENANCE.md.
- [x] Production dependency audit (0 reported issues) and 83 local regression tests, including exact HTTPS synthetic passkey fixture.
- [x] Actual local D1 and signed synthetic passkey verification, 8 tools.
- [x] Hari confirmed native device signup and simulated order on Dec24; synthetic HTTPS relogin verified.
- [ ] Native-device sign-out/relogin independently confirmed (separate from synthetic authenticator).
- [x] Dec 24 full 25-intent live benchmark of audited runtime (20/25, 0 observed violations; exact source revision and failures in RELEASE_STATUS.md).
- [x] Owner approved public source and included challenge dataset; public repository published with actual recovered build provenance.
- [x] Deployed reviewed public user-facing mode; verified Free plan and initial access. Maintain link through Jan31 (free-tier limits apply).
- [x] Public page independently loaded and actual SDK MCP client tested with two separate synthetic users. Native device signup/sign-in still pending.
- [x] Dec25 final QA live release and exact source synced; all eight actual remote MCP calls passed; see FINAL_QA_2026-12-25.md.
- [ ] Personally submit repository, live URL and three-line summary before deadline.
- [ ] Independently finish the one-attempt walkthrough after receiving the organizer's invitation.

No private pilot key, account ID or OAuth config belongs in the repo or submission.
