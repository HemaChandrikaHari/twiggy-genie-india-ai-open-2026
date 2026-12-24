# Round 2 submission checklist (draft)
**Not submitted.** Target December 26, 11:59 p.m. IST to accommodate the earlier public rules; the user's dashboard says December 27.

## Draft three-line build summary (review personally before using)
- Twiggy Genie simulates food ordering using an AI-assisted constrained planner, real typed MCP tools, and a per-user authenticated cart and order flow.
- It grounds searches in the supplied catalogue and independently enforces dietary restrictions, allergens, restaurant status, aggregate budget, and explicit confirmations before any simulated order.
- It includes a reproducible sample-intent evaluator, regression tests and a zero-cost Cloudflare deployment candidate; reported test results and limitations are versioned in the repository.

## Gates
- [x] Actual December 24 build-window source snapshot recovered, hash verified; prior local-only Git history unavailable, transparently disclosed in BUILD_PROVENANCE.md.
- [x] Production dependency audit and 68 automated local regression tests on security candidate.
- [x] Actual local D1 and signed synthetic passkey verification, 8 tools.
- [ ] Verify normal browser/device passkey sign-up, relogin and UI flow.
- [x] Dec 24 full 25-intent live benchmark of audited runtime (20/25, 0 observed violations; exact source revision and failures in RELEASE_STATUS.md).
- [ ] Review and approve public source and included challenge dataset.
- [ ] Deploy reviewed public user-facing mode; verify free plan and access through Jan31.
- [ ] Test public link from independent browser and real MCP client with fresh token.
- [ ] Personally submit repository, live URL and three-line summary before deadline.
- [ ] Independently finish the one-attempt walkthrough after receiving the organizer's invitation.

No private pilot key, account ID or OAuth config belongs in the repo or submission.
