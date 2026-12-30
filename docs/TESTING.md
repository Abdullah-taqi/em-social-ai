# Testing

**Labels:** *Mock* checks our logic. *Real* means a real service was used. Only *Real* counts for Instagram, payments and analytics.

| Command | Checks | Type |
|---|---|---|
| `npm test` | Instagram client logic, 9 tests | Mock |
| `npm test` | Server: sign-in, isolation, invitations, pause, suspension, 9 tests | Real PostgreSQL rules, stand-in sign-in |
| `npm run typecheck` | Code types | Static |
| `npm run test:db` | Isolation, approval, publishing and usage rules | Real PostgreSQL, stand-in sign-in |
| `node tools/check-docs.mjs` | Requirement IDs and section coverage | Documents |

---

# Phase 0 checklist

Use a spare professional Instagram account. These commands publish publicly; delete the posts afterwards.

## Set up

1. In the [Meta developer site](https://developers.facebook.com), create an app owned by your business portfolio, with the use case "Manage messaging & content on Instagram".
2. Open "API setup with Unified login" and create a configuration: system user token, Instagram account as the asset, permissions `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`.
3. Add `http://localhost:3000/callback` as a redirect address. If Meta refuses it, use an HTTPS tunnel, put its address in `META_REDIRECT_URI`, and set `PORT=3000`.
4. Add the test Instagram account as an Instagram Tester and accept the invitation inside Instagram.
5. Copy `.env.example` to `.env` and fill in the Phase 0 lines. Put the secret only there, never in chat or GitHub.
6. Put two JPEG photos and one MP4 at public addresses.

## Run on the live site (read-only, no computer set-up)

Owner decision, 30 Dec 2026: the connection test runs on the live site. In Render, add `META_APP_ID`, `META_APP_SECRET`, `META_LOGIN_CONFIG_ID`, `META_REDIRECT_URI` (the live `/callback` address), `META_GRAPH_VERSION` and `PHASE0_KEY` (any 24+ characters you choose). Open `/phase0`, enter the key, and sign in as the test account. The page reads the account, permissions, posting allowance and latest posts. Connecting only reads. After a successful connection the page offers **one optional test post per connection**, which the owner chooses: a Story (gone after 24 hours), a feed photo, a 2-picture carousel, or a 5-second Reel. All are plain grey "test" files with the caption "Test post for our app check. Please ignore. It will be deleted." It needs the key again and the word POST, is sent once, and is never resent if the answer is lost. To run another kind, connect again. The token is held in server memory for 10 minutes. For test 4 the page also offers an optional **Save the token** button (key plus the word SAVE; do this before posting). It stores one token, encrypted (AES-256-GCM, key derived from `PHASE0_KEY`), in the table `phase0_token` that only the server can reach (migration 0004). The page `/phase0/check` (key needed) then tries it read-only on any later day and shows its age, permissions, accounts and posting allowance, or Meta's exact error. Do not change `PHASE0_KEY` while a token is saved, or it cannot be opened. Check at 24 hours and at 7 days. Instagram does not let our app delete posts; delete any test post by hand in the Instagram app. Mock: `apps/server/test/phase0.test.ts` proves the page logic only. **Delete `PHASE0_KEY` and `/phase0` when Phase 0 has passed.**

## Run from the command line

```bash
npm run phase0 -- connect
npm run phase0 -- quota
npm run phase0 -- publish --type image --image URL --caption "Test" --confirm
npm run phase0 -- publish --type carousel --image URL1 --image URL2 --caption "Test" --confirm
npm run phase0 -- publish --type reel --video URL --caption "Test" --confirm
npm run phase0 -- publish --type story --image URL --confirm
npm run phase0 -- publish --type image --image URL --ai-label --confirm
npm run phase0 -- recent
npm run phase0 -- insights --media POST_ID
npm run phase0 -- audio --query acoustic
```

## Record

| # | Test | Must pass | Result |
|---|---|---|---|
| 1 | Connect without a Facebook Page | Yes | |
| 2 | Granted permissions match the three requested | Yes | |
| 3 | Photo, carousel, Reel and Story each appear in Instagram | Yes | |
| 4 | Token still works after 24 hours and after 7 days | Yes | |
| 5 | Remove the app's access in Instagram or Meta settings: what error do we get? | Yes | |
| 6 | Connect a second business: does the first still work? | Yes | |
| 7 | Same portfolio authorised twice: does the first token survive? | Yes | |
| 8 | AI label visible on the labelled post | Yes | |
| 9 | Insights for each format, checked after 48 hours; do whole carousels return any? | No, but shapes ANA-1 | |
| 10 | Audio search works, and a track can be attached to a Reel | No, decides AUD-3 | |
| 11 | **A shop owner with no business portfolio connects alone.** Time it and note each point of confusion. Use `CUSTOMER_CONNECT_GUIDE.md` and its sheet | Yes, or agree a remedy | |
| 12 | `phase0/reel-benchmark.sh` on Render Standard: under 90 seconds, under 1.2 GB | Yes | |
| 13 | A signed R2 link works as the media address | Yes | |

**Gate:** if 1, 3, 4 or 6 fails, stop and rethink before Phase 1. The 90-second and 1.2 GB figures in test 12 are our own targets.
