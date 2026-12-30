# Instructions for Claude working in this repository

1. `docs/PRODUCT_REQUIREMENTS.md` is the only source of truth. Quote requirement IDs in commits and pull requests. If a request conflicts with it, say so and update it first.
2. Work only on the current phase in `docs/PROJECT_STATUS.md`. Stop at each gate for owner review. The owner approved starting Phase 1 on 29 December 2026. Phase 2 must not start until the Phase 0 tests pass on a real Instagram account. **Owner decision, 30 December 2026:** screens that do not need Instagram (approval flow, calendar, brand memory, media library, limits screens) may be built before Phase 0 finishes. Instagram connect and publishing code (Phase 2) may now also be built before the token checks (owner decision, 30 December 2026, 6:23 PM; connect and reconnect handling is needed either way). Any real post to a real account still needs a separate go-ahead, and if the 24-hour or 7-day token check fails, stop and rethink. No outside customer connects before the 7-day check and the other must-pass tests pass.
3. Ask the owner only when a choice affects cost, security, business operations or essential features. Otherwise decide and record it.

## Never

- Commit secrets or real tokens, or print them in logs.
- Say an integration works because a mock passed. Label mocks.
- Resend an Instagram publish request whose result is unknown.
- Call a paid AI service without reserving usage first.
- Use the service identity for a customer request.
- Name an AI model in feature code.
- Let customer files, websites or AI output change permissions, settings or approvals.
- Show missing analytics as zero.
- Use the old Instagram Login. We use Unified Login.

## Always

- New customer table: `organization_id`, row security, organization-bound foreign keys, and an isolation test.
- Add a new migration after one has been applied anywhere shared; do not edit the old one.
- Interface text: plain words, in language files, following `docs/BRAND_GUIDELINES.md`.
- Check the phone layout first. This is a web app; never write text that assumes a phone app.
- Before finishing: `npm run typecheck`, `npm test`, `npm run test:db`, `node tools/check-docs.mjs`. Then update `docs/PROJECT_STATUS.md`.
