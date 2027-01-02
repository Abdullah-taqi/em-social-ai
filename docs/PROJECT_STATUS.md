# Project Status

30 December 2026 · **Phase 1 is live at https://em-social-ai.onrender.com (free Render plan, Supabase database in Frankfurt). Real sign-in not yet tested. No Instagram connection yet.**

## Live set-up (30 December 2026)

- Render free web service `em-social-ai` (Singapore), deploys from GitHub `Abdullah-taqi/em-social-ai`, branch `main`. Free plan sleeps when idle and is too small for Reels; move to Standard before customers.
- Supabase project (Frankfurt). The three migrations were applied by hand in the SQL editor and recorded in `app_meta.migrations`, so the server does not run them again. Checked after: 44 tables, none without row security, 33 policies.
- Meta app **EM Social AI** (App ID 1566316485635095, in development, linked to the Lebras Studio business). Unified Login configuration ID **1493472062267223** ("EM Social AI Instagram v2": basic, content publish, insights only; system-user token that never expires; Instagram account required). The first configuration, 1213452727909699, is superseded: it had no insights permission. Redirect URL registered: https://em-social-ai.onrender.com/callback. The first Meta app on the restricted Facebook account (2022 ad restriction) is abandoned.
- "A product by EM Space" removed from the app, preview and docs by owner decision. Name stays EM Social AI.

## Phase 1

| Feature | State |
|---|---|
| Sign up, sign in, sign out | Works with the development stand-in. Supabase version written, **not tested** |
| Google sign-in, email verification, password reset | Written for Supabase, **not tested** |
| Create, edit and switch businesses | Tested |
| All Businesses, pause one, pause all | Tested. Pausing has no effect yet because nothing publishes |
| Invite a business owner, billing visibility, remove access | Tested. The link is copied by hand; no email is sent yet |
| Isolation between businesses | Tested |
| Admin: totals, switches, suspend and restore, activity log | Tested |
| Admin two-step sign-in | Server refuses admins without it on Supabase. **Set-up screen not built** |
| Content and Calendar | Empty screens until Phases 4 and 5 |
| Logo concepts | Not started. The current icon is temporary |
| Docker image, Render deploy | Deployed and running (health check passes). Automatic GitHub checks not yet seen running |

## To finish Phase 1

1. ~~GitHub, Supabase and Render accounts~~ done.
2. Test real sign-up, verification, Google and reset on the live site; set the Supabase site address; rerun the isolation tests against Supabase.
3. Build the two-step sign-in screen and send invitations by email.
4. Logo concepts for the owner to choose from.
5. Test on ordinary phones.

## Build order change (owner decision, 30 December 2026)
The owner asked to keep building while the Phase 0 token checks run. Agreed: screens and server code that do not need Instagram are built first. **Update, 30 Dec 2026, 6:23 PM: the owner also allowed Instagram connect and publishing (Phase 2) to be built now, before the token checks.** If the 24-hour or 7-day check fails, stop and rethink. Any real post to a real account still needs a separate go-ahead. No outside customer connects before the 7-day check and the other must-pass tests. `CLAUDE.md` rule 2 was updated to say so.

### Built under this decision
- **Weekly approval flow (CAL-1, CAL-2, CAL-3; UX-1, UX-3, UX-5).** Migration `0005_content_drafts.sql` (create, send for approval, delete drafts); server routes in `apps/server/src/content.ts`; screens Content (waiting list, choose several and approve, write a post, review, change words, change time, do not use, history) and Calendar (week and month). Approval covers exactly the version the person saw; editing withdraws approval; moving the time keeps it; times are stored in UTC and shown in the business's time zone. Nothing is published: an approved post with no connected Instagram account stays "Approved" (the screen says so). Tests: 6 new API tests (PGlite), 8 new database rule checks (other agencies cannot read, write, approve, change or delete). Checked at phone width (390 px). Not built yet: filters by account and type (CAL-2), email and browser notifications, pause from the calendar, "create a new plan" (needs AI).
- **Instagram connect and posting (IG-1 to IG-8), built 30 Dec 2026, NOT yet tried with a real account.** Migrations `0006_instagram_connect.sql` (single-use connect attempts) and `0007_failed_posts.sql` (a post Instagram refused can be changed, moved or set aside). Server: `tokens.ts` (access saved encrypted, AES-256-GCM, key from `TOKEN_ENCRYPTION_KEY`, each token bound to its own connection), `instagram.ts` (connect, reconnect, disconnect; shares the one Meta callback address with the Phase 0 page), `publisher.ts` (worker every 30 s; one publish request per post, ever; a lost answer is checked and then reported as unknown, never resent; restart recovery; missing media, daily limit, lost access, over-long words all stop before sending). `START_MODE` = all (default), api or worker. Screens: Connect Instagram in Settings, plain-word reasons on posts that need a look. **All Instagram tests use a MOCK stand-in: they prove our once-only logic, not that live Instagram accepts it.**
  - **Needed before it works live:** the owner adds `TOKEN_ENCRYPTION_KEY` (32 or more random characters, never pasted in chat) in Render.
  - **Not built yet:** the media library, so a post has no real picture or video to send (the publisher says "missing media"); alerts when a post fails; the AI-label setting (test 8 not run). Render must move off the Free plan before real scheduling, because a sleeping instance does not post.
  - **No real post will be made** without a separate go-ahead from the owner.
- **Photos and videos (MED-1, MED-3, MED-4, MED-6; CAL-2), built 30 Dec 2026.** Migration `0008_media_library.sql` (private file table, `set_content_media`). `apps/server/src/media.ts`: upload one file per request, type read from the file itself, photos rewritten as clean JPEG up to 1440 wide (hidden location and camera details removed), videos checked (H.264/AAC MP4 or MOV, 3 to 90 seconds, up to 60 MB) and rewritten without hidden details, duplicates recognised, rights box required, plain-word refusals. Files are private; browsers and Instagram only get short-lived signed links (`/m/:id`, 15 minutes for the app, 1 hour for the publisher, Range supported). Screens: Media page (upload, notes, delete) and "Pictures and videos" on each post (choose in order; changing them makes a new version and asks for approval again). The Dockerfile now installs ffmpeg. Tests use real generated photos and videos, no Instagram.
  - **Decision recorded (storage, owner can overrule):** for the beta, files are kept in the database behind a small storage layer, so no new account or secret is needed. Cap 500 MB per business (`MEDIA_LIMIT_MB` changes it). The Supabase free database is 500 MB in total, so move to object storage (or a paid database) before more than a few businesses upload videos.
  - **Not done:** HEIC photos (refused with instructions), automatic compression of oversized files (refused with a plain message instead), resumable uploads on slow connections, grouping by product and AI tags (MED-2), duplicate-use tracking and last-used ordering (MED-5), per-plan storage limits (MED-6), safety scan of pictures. Existing posts have no media until chosen.
- **Home checklist, "Approve your first week" (CAL-1; ONB-9).** The step is now real: it opens Content and turns to Done after the first approval. The waiting list has Choose all / Choose none for approving a week at once.
- **Post now (IG-7, CAL-2), built 30 Dec 2026, NOT yet pressed on a real account.** Migration `0009_post_now.sql`; route `POST /api/content/:id/post-now`; a Post now box on each approved post (confirmation step, then the page updates itself until it shows Posted). It needs: the exact word POST, the approved version still being the current one, at least one picture or video, a connected account that is not paused, and Instagram switched on. It is the only thing that links a post to an account, so **approved posts never go out on a schedule by themselves** until automatic scheduling is switched on on purpose (owner go-ahead needed). The worker is nudged half a second after the press, then checks every 30 seconds. The end-to-end test (upload, attach, approve, Post now, worker, exactly one publish request) uses a MOCK for Instagram.
  - **The first real press** is the owner's separate go-ahead, given on 30 Dec 2026 ("implement 2") only for building the button. Plan: one photo on `@lebras.studio`, pressed by the owner, then deleted by hand on Instagram.
  - **Not done:** alerts when a post fails (the post shows its reason when opened), a link to the live post, automatic scheduling.

## Phase 0, still open

The live Instagram tests in `TESTING.md` have not been run. **Phase 2 cannot start without them.** The Meta app and login configuration exist. On 30 Dec 2026 the owner added **@puritanical.in** as an Instagram Tester and accepted the invitation (shown accepted in Meta). It is the real Puritanical Healthcare account, so the owner agreed: **read-only checks only; nothing is posted without a separate go-ahead.**

A connection check page (`/phase0`, `apps/server/src/phase0.ts`) was added for this. It is off unless `PHASE0_KEY` and the `META_*` settings are set in Render; the owner enters the App Secret and key there. Owner go-ahead 30 Dec 2026: one plain test Story may be posted to `@lebras.studio` (the owner's own brand account; no spare account), by the owner pressing the button; further feed, carousel or Reel tests need a separate go-ahead and are deleted by hand. Owner go-ahead 30 Dec 2026, 5:03 PM ("ok approved", after being told the plan): one feed photo, one carousel and one Reel to `@lebras.studio`, each only when the owner presses its button, each deleted by hand afterwards. Mock tests cover the page logic. Delete it when Phase 0 passes. Not yet run live: connect, posting tests, 24-hour and 7-day token checks. Business Verification, Tech Provider verification and App Review are also needed before outside businesses can connect.

### Phase 0 result so far (30 Dec 2026, read-only, real Instagram)

- **Test 1 passed** for `@lebras.studio`: connected with no Facebook Page, through Lebras Studio's business portfolio. The posting allowance read 0 of 100 used and the latest posts read back. Nothing was posted. The token was not saved.
- **Test 2 not passed.** Granted: instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_messages, public_profile. **Missing: instagram_manage_insights.** The login configuration holds six permissions (ads_management, ads_read, basic, content_publish, manage_comments, manage_messages) and Meta's list does not offer insights when the configuration is edited. **Fix made 30 Dec 2026:** `instagram_manage_insights` had to be added to the app's use case first (Use cases > Permissions and features > Add), then a new configuration was created with only the three permissions. Needs a re-run of the read-only check with `META_LOGIN_CONFIG_ID` set to the new ID in Render.
- **Meta confirms** the older Instagram-only login is "not available for newer apps"; this app must use Unified Login. The sign-in page is a business-asset picker (portfolio, then Instagram account), so customers need a Facebook login and a business portfolio. `@puritanical.in` is not in any portfolio and cannot be reached; it stays an Instagram Tester only. Customer-connection risk (restricted or missing Facebook accounts) is for test 11: guided connect screen, assisted connection, and an honest requirements note at sign-up.
- **Re-run with configuration 1493472062267223 (30 Dec 2026, real Instagram, read-only):** connected, 1 account (`@lebras.studio`), **Missing: none**. Granted: instagram_basic, instagram_content_publish, instagram_manage_insights, plus instagram_manage_comments, instagram_manage_messages and public_profile. The comments and messages permissions were not requested by this configuration (it holds three); Meta appears to add them. **Test 2 is a pass on the three required, with two extras to explain** (check the Meta login preview, and tell customers truthfully what they are asked to allow). Token lifetime is not reported by the exchange; test 4 still needs a saved token on a later run.
- **Test 3, Story: posted (30 Dec 2026, real Instagram, owner pressed the button).** One plain test Story to `@lebras.studio` through the check page; the owner reports it posted. It expires by itself after 24 hours. Photo, carousel and Reel are not yet tested and need a separate go-ahead. (First attempt at 3:49 PM was refused with 403 because the key was mistyped; nothing reached Instagram.)
- **Business verification (30 Dec 2026, owner asked to start it):** nothing to start. Meta's Security Centre for the Lebras Studio portfolio already shows Business verification **Verified** ("Verification for Abdullah Taqi", originally verified 22 Sep 2026, use case "App requires access to permissions on Meta for Developers"). Nothing was submitted. Still open: App Review for Advanced Access (prepared at end of Phase 2, D21), whether Tech Provider status is also needed, and which legal entity should own the app long-term. The app stays unpublished (development mode).
- **Test 4 set-up (30 Dec 2026, owner go-ahead "YES" to keeping one encrypted token):** added `/phase0/save` and `/phase0/check`, table `phase0_token` (migration 0004: row security on, no access for signed-in or anonymous users, tested in `test:db`). Mock and PGlite tests pass; **not yet run live**. Checks due at 24 hours and 7 days after saving. Remove the table, routes and `PHASE0_KEY` when Phase 0 passes.
- **Test 3 completed (owner report, 30 Dec 2026, ~5:15 PM):** the owner pressed each button on `@lebras.studio` and reports that the feed photo, carousel, Reel and Story all worked. Reported by the owner; not yet independently read back from the account by us. Owner to delete the test feed posts by hand. Still to check from these posts: AI label (test 8) and insights after 48 hours (test 9).
- **Test 11 first try (owner, 30 Dec 2026, about 1 minute):** Meta's sign-in page offered **both "Sign in with Facebook" and "Sign in with Instagram"** when the person was not already signed in to Facebook. The owner chose Instagram as `@webidodesigns`, passed the OTP check, and **ended on Instagram's own page. The flow never came back to our site** (server log: start pressed at 4:40:28 PM, no callback after it). So this try did **not** connect. Most likely cause, not yet confirmed: the app is in development mode, so only accounts with an app role (Instagram Tester) may authorise, and `@webidodesigns` has none (and may not be a Professional account). Result of that repeat (30 Dec, ~4:57 PM): tester accepted (Meta shows no Pending), Start pressed several times, **still no callback reached our server**; the person stays on Instagram. So development-mode roles were not the cause. The Instagram sign-in choice shown inside Meta's dialog does not complete for this app. Treat Instagram-only connection as NOT available until Meta says otherwise; customers need a working Facebook login. **Owner decision (30 Dec 2026): option 1, connect every beta customer by hand; ask Meta support about Instagram-only sign-in in parallel.** Customers with no working Facebook login cannot be connected yet. Guide updated (`CUSTOMER_CONNECT_GUIDE.md`). (An earlier note here wrongly counted a callback at 4:30 PM as this try; that was the Story run.)
- Logs no longer record login codes (fix pushed).
- Not yet run: feed photo, carousel and Reel tests (need a separate go-ahead; the owner deletes any test post by hand), 24-hour and 7-day token checks, remove-access, second business, AI label, audio.

## Assumptions in use

The owner approved the plan without choosing between these, so the recommendations apply until changed:

- "Get Started Free" is a 14-day Starter trial. For now every new business gets one; decide a limit before paid AI is switched on in Phase 3.
- GST is added on top of plan prices. Not shown in the app yet.
- Approval alerts start with email and browser notifications, not WhatsApp.
- Beta customers are invoiced by hand.
- EM Social AI has its own database and code, separate from Export Media.

**Still needs an answer:** which registered business will own the Meta app.

## 30 December 2026, evening: redesign and speed (UX-*, BRA-3)
- Name rule: the app is always called "EM Social AI", never shortened. Updated in the brand guide, customer guide, manifest, sign-in, sidebar and Instagram result page.
- New logo (indigo tile with "EM" and a small violet dot), new sign-in with brand panel, desktop sidebar, phone top bar plus bottom tabs (Home, Content, Calendar, Media, More), new Home dashboard with stat tiles and a progress checklist, page transitions and skeleton loaders (reduced-motion respected).
- Speed: the slowest cause was distance (Render in Singapore, Supabase in Frankfurt, about 170 ms each way) multiplied by many database round trips per request. Requests now use one or two trips (simulated: sign-in data 3.4 s to 0.35 s, pages about 1.0 s to 0.35 s). Screens load as small separate files, are fetched in the background after sign-in, and data is fetched when you hover or touch a menu item. Settings are inside the page itself, files are cached for a year and pre-compressed (575 KB to 145 KB).
- Still owner actions for speed: Render free plan sleeps after idle (about 50 s to wake) so move to a paid plan; recommend Render in Frankfurt next to Supabase (changes the app address, so Meta and Supabase redirect addresses must be updated).
- Checks: typecheck, 64 tests, database tests, docs check and build all pass. Not yet checked on the live site.
- Same evening, owner feedback (UX-*): custom business picker (replaces the plain browser list), sidebar can be closed to icons and opened again (remembered; open by default on wide screens, closed by default on tablets), full account name shown with its own Sign out button, real month and week calendar (day grid, today ring, post chips, selected-day list), business form uses the full width with fields side by side, keyboard shortcuts (G then H/C/A/M/B/S, N, [, /, Ctrl K, ?, calendar arrows and T).
- Connect fix (IG-*): when Meta returns several accounts (it returns everything ever shared with the app), accounts that already belong to another business are skipped and only the free ones are connected; "already used" is shown only when none are free. Nothing is ever moved between businesses. Test added (MOCK Meta). Connect limit raised from 10 to 20 per minute.
- Hosting: Render moved to Frankfurt (free plan) next to the database; same address; variables kept in the Render group "em-social-ai-env".

## 30 December 2026, night: scheduled posting and fewer clicks (IG-7, IG-8, UX-*)
- **Scheduled posting built** (migration `0010_schedule_post.sql`, `POST /api/content/:id/schedule` and `/unschedule`). A person picks one approved post, one connected account and a future time (at least 2 minutes ahead, at most 90 days), then confirms. That confirmation is the per-post go-ahead. The existing worker posts it once at that time. A post more than 60 minutes late is held for review, never posted late. Taking a schedule back returns the post to Approved and removes the account link.
- Tests (MOCK Instagram, labelled in the file): schedule rules, wrong business, double schedule, take back, worker posts once at the time, late post held. This does not prove live Instagram scheduling. **Still to check by the owner: one real scheduled post on `@lebras.studio`.**
- Risk: on the Render free plan the app sleeps when idle, so a scheduled post can be missed and then held for review. A paid plan or a keep-awake ping is needed before customers rely on it.
- Interface: full business name (wrapped, not cut) in the switcher, its list and the phone bar; header with "New post" and a footer; phone "+" button; Approve on each waiting post card; "Save and approve" when writing a post; Post now and Schedule together on the post page. Keyboard shortcuts removed.

## 30 December 2026, late night: Super Admin set-up and administrator management (ADM-11 to ADM-14)
- **Built** (migration `0011_admin_management.sql`): one-time set-up and recovery by `npm run bootstrap-admin -- email [--recover]` (or `select private.bootstrap_admin(...)` in the Supabase SQL editor); steps in `docs/ADMIN_SETUP.md`. Nothing about it is reachable from the web app. Only a hash of the one-time link is stored; the log never holds links or tokens.
- Administrators page: invite with permissions (customers, platform, administrators), cancel invitation, suspend, restore, remove access, change permissions. Each needs a reason, a confirmation and a two-step code from the last 30 minutes. Suspension and removal take effect on the next request. Nobody can change their own access. The database refuses to lose the last administrator who can manage administrators. The audit log is append-only and searchable (Activity log tab).
- Admin area now needs a two-step code in Supabase mode; a screen sets it up (authenticator app, QR picture) and asks for it. Old `make-admin` script removed.
- Tests (65 tests became 74): the two-step code in tests is a MOCK token, so the real Supabase two-step sign-in is **not yet verified**. **Owner must do before relying on it:** in Supabase turn on TOTP multi-factor (Authentication, Multi-Factor), deploy, run the set-up for your own email, and finish two-step set-up once on the live site.
- Not built (owner sections 33 and 34, saved as `docs/OWNER_SECTION_33_*.md` and `docs/OWNER_SECTION_34_*.md`): plans, manual payments, entitlements, renewals, feature switches at five levels, separate admin web address, emailed invitations, ending a suspended administrator's Supabase session. **Decision needed before building plans:** section 33.3 prices (EM Solo ₹999, Agency 5 to 20, extra slots) replace the earlier ₹499/₹999/₹1,499 plans (33.22 says it supersedes), so the PRD plan section must be rewritten first.

## Plans and manual billing (30 December 2026)

Requirements PLN-1, PLN-2, PLN-7, PLN-11 to PLN-15 (owner section 33). Migration `0012_workspace_plans.sql`.

Built:
- One subscription per workspace, with plan limits and features copied when assigned, so editing a plan later changes nothing for existing customers.
- Section 33 plans seeded as editable rows: EM Solo, EM Agency 5/10/15/20, EM Enterprise (custom). The old Starter, Growth and Professional plans are switched off.
- Admin, "Plans and payments" tab (new `manage_billing` permission, fresh two-step code, reason and CONFIRM, all in the activity log): assign, renew or change a plan; paid, trial or complimentary; custom price, discount, extra accounts, custom account count, start and end dates; record the payment received; pause, resume or cancel; edit plans and prices; refund or reject a payment.
- Renewing the same plan extends from the current end (no overlap). The same payment reference cannot be recorded twice.
- Server rules: Instagram accounts cannot exceed plan plus extra slots (database trigger); a paused, cancelled, expired or unpaid plan stops publishing features and paid AI; new workspaces start a 14-day EM Solo trial; existing workspaces got a complimentary EM Agency 5 until 31 March 2027 so live posting is not interrupted.
- Customers see their plan, status and end date on the business page if they may see billing.

Not built yet (section 33): customer upgrade/downgrade requests, renewal reminder emails, monthly post and AI allowances per plan, feature switches at five levels, AI profit reports, payment gateway (PLN-7 is Later).

Checks: typecheck clean, `npm test` 75 pass, `test:db` all passed, check-docs OK. Tests that use a two-step code are MOCK-labelled.

Plan requests (PLN-16, migration `0013_plan_requests.sql`): owners ask to renew, upgrade, downgrade or add an account from Settings; Admin shows open requests on the Plans and payments tab with Assign, Done and Dismiss. Checks: typecheck clean, 76 tests pass, test:db passed, check-docs OK, build OK.

## Phase 0, Test 4: 24-hour token check (1 January 2027)

- **Passed (owner report, 1 Jan 2027, about 10:42 PM IST, `/phase0/check`).** The owner reports the page said "Token still works". The token was saved about 2 days earlier for `@lebras.studio`. Lifetime reported when issued: not reported. Permissions shown: instagram_basic, instagram_manage_comments, instagram_manage_insights, instagram_content_publish, instagram_manage_messages, public_profile. Accounts it can reach: `@puritanical.in`, `@lebras.studio`. Posting allowance 0 of 100 used. Nothing was posted. Reported by the owner; the exact time on the page was not passed on.
- The 24-hour gate in PRD is met. The **7-day check is still due** (about 6 January 2027, 7 days after saving). If it fails, stop and rethink.
- Outside customers still may not connect until the 7-day check and the other must-pass tests pass.
- Note: Meta does not report the token's lifetime, so only repeated checks show whether it lasts.

## First scheduled post, live (1 January 2027)

- **Passed (read from the live database, 1 Jan 2027).** The owner scheduled a Story on Puritanical Healthcare for 11:07 PM IST (17:37 UTC) in the app. At 17:37:29 UTC the database showed it **published**, with one publish attempt **succeeded**. So the scheduler and publisher worked end to end on the free Render plan, on time, for a real account (PUB-*, SCH-*). Before this, `@lebras.studio` had a scheduled-then-published image on 30 Dec.
- Lesson from the test: the owner first saw "Please choose a time in the future" because the time saved with the post was already past, and pressed only Approve. The post stays "Approved" until Schedule is confirmed. A later change could make the screen say this more clearly.
- Not yet verified: that the Story appears on the Instagram profile (owner to confirm by looking), and a scheduled post while the server is asleep.

## Brand memory (1 January 2027)

Requirements BRD-1 to BRD-4, partly BRD-9. Migration `0014_brand_instructions.sql`.

Built: on **About my business**, new boxes for tone, look, caption style, languages, words to use, words never to use and topics never to write about, saved to `brand_profiles` with a short plain summary (built from the boxes, no AI call) for later reuse in every AI request. **Tell your AI what you prefer**: free text (up to 5,000 characters) where every save is a new version, and an older version can be brought back as a new copy. "What your AI knows about you" shows the summary. Home's first-steps list has a new step for it. Only people with access to the business can read or change it (tested, including another business).

Not built yet: conflict warnings (BRD-5), "Remember this preference" on change requests (BRD-6), reference designs (BRD-7, BRD-8), learning from approvals (BRD-10), customer-verified product facts (BRD-11). The AI writing itself is not built, so nothing reads this summary yet.

Also: the post box now says plainly when a post is approved but not yet scheduled, and past times are refused before sending.

Checks: typecheck clean, 77 tests pass, test:db all passed, check-docs OK, build OK; phone layout checked on a 390 px screenshot.

## Failure alerts (1 January 2027)

Requirements IG-7 (notify on failure) and UX-8 (notifications in the app). Migration `0015_alerts.sql`.

Built: the database now writes an alert, once per change, for every person who looks after a business (the owner, and anyone invited to it) when a post becomes **failed** or **needs review** (any cause: Instagram refused it, access lost, result unknown, more than an hour late, missing picture) and when an Instagram account becomes **needs reconnect**. A **bell** with an unread count sits in the phone and desktop headers (checked every minute). The **Alerts** page shows each alert in plain words (the same wording as the post page), links to the post or to Settings, and can mark one or all as read. People only ever see their own alerts (tested, including another business).

Not built: email and browser push (UX-8 asks for them). Supabase's free email allows only a few messages an hour, so email needs a proper email sender first (see the password reset problem). Alerts for token about to expire, plan ending, and weekly approval reminders are also not built.

Checks: typecheck clean, 78 tests pass, test:db, check-docs and build run before the commit.

## AI writing, step 1: captions (2 January 2027)

Requirements WRT-1 to WRT-4 (new), COST-1, COST-4 to COST-7. Migration `0016_ai_writing.sql`. Owner decision, 2 January 2027: email setup waits; start AI writing with approval still on.

Built: a **Write with AI** box on the new-post screen. The customer types what the post is about, the server builds a request from the business details, brand summary, owner instructions and saved caption preferences, reserves one AI write, makes one call through the AI gateway (`apps/server/src/ai.ts`), checks the answer, settles, and fills the boxes. Nothing is saved, approved or posted by the AI. Database functions `ai_reserve`, `ai_settle`, `ai_status` run as the signed-in customer (no service identity). Admin has an **AI writing limits** form (writes per business per month, most cost per business per month), logged.

Placeholders, not measured: 100 writes per business per month and about Rs 250 (2,670,000 micro-dollars) per business per month. The cost notes' figures are estimates and are for the older plans.

**Not verified live.** All tests use a labelled MOCK provider. No real AI call has been made, because no key or model is set. To switch on, set `AI_API_KEY` and `AI_TEXT_MODEL` (optional: `AI_TEXT_PRICE_IN_USD_PER_M`, `AI_TEXT_PRICE_OUT_USD_PER_M`, `AI_API_BASE`, `AI_PROVIDER_NAME`) in Render. Without prices the reserved estimate is recorded as the cost. The provider request format is written for Google's text API and has not been run against it.

Known gaps: a reservation left behind by a server crash mid-call is not yet released automatically; weekly plan, rewrites, image AI, reels and autopilot are not built; brand checks on words like "never write about" topics are only in the prompt, not checked in code.

Checks: typecheck clean, 82 tests (80 before this step plus 4 new, minus none), test:db all passed, check-docs OK, build OK.

## Festival design, Diwali template (2 January 2027)

Requirements DSN-1 to DSN-4 (new), NAT-2, NAT-4, NAT-5, D22. Migration `0017_business_tagline.sql` (a new optional **Tagline** on About my business).

Built: **Make a festival design from a photo** on the new-post screen opens a design screen: choose a Media photo, a greeting (Happy Diwali, Hindi, Shubh Deepawali), a colour (maroon and gold, midnight blue, cream) and a size (Post 1080x1350, Story 1080x1920). A live preview is drawn by `apps/server/src/design.ts` using the `sharp` image library and shipped open-licence fonts (`apps/server/fonts`, SIL OFL). Saving puts the full-size picture in Media (cleaned through the same upload checks) and can attach it straight to a new post; the post is approved at its final version. Business name and tagline are read from the business itself, never typed or sent in.

Mistake corrected during this step: an early sample mixed one business's tagline with another business's name. Name and tagline can no longer be supplied by the request, and a test proves typed-in names are ignored and each business draws its own.

Not verified: a real look with real product photos (tested with a made-up photo only); the new image library on the live server (Render) until it deploys; the design on a very wide or very tall photo beyond the crop-to-fit. Only one template (Diwali) exists. Holi, Eid, Christmas, offers and announcements are not built, and there is no logo yet.

Checks: typecheck clean, full test run, test:db, check-docs and build are run before the commit.

## Festival designs: 16 festivals, brand colour, sizes, layouts (2 January 2027)
- Requirements DSN-5 to DSN-8. English-only greetings, 16 festivals, theme colour per business (migration 0018), Post / Story / Reel sizes (Reel is an 8-second silent video), four layouts chosen per business.
- Tested with a plain made-up picture and mock data only. Not yet tried with real product photos or on Render. The Reel video is made with ffmpeg on the server and has not been posted to Instagram.
- Owner to do: set a theme colour in About my business (Tajdaar brown, Lebras blue), make a design, and report anything that looks wrong.

## Festival calendar and learning likes and dislikes (2 January 2027)
- **FCL-1, FCL-2.** `apps/server/src/calendar.ts` works out the 16 festival dates for any year from the sun and moon (no year table). Checked against published 2027 lists, 2026 spot checks, and every year from 1990 to 3100 (all 16 festivals found once each). Moon festivals can differ by a day between places, so the screen says to check them. "Festivals coming up" box on the posts screen (next 60 days, real date in the business's time zone).
- **LRN-1 to LRN-5, BRD-9, BRD-10 (owner decision recorded in the PRD).** Migration 0019: the database learns from every approval and rejection by itself (post type, caption length, festival, look, layout). A design reason counts against look and layout only; timing, product and wrong-fact reasons count against nothing. Designs start on the liked look and skip a disliked layout straight away. After two dislikes (never liked) or three likes (never disliked) the customer may accept a permanent rule. Customers cannot write learning directly. Isolation tested in the database tests and the API tests. The AI writing prompt receives a short summary inside its data block.
- **Not built yet:** the "What your AI has learned" screen (the server side is finished and tested), and learning from edits, captions' wording and results.
- Tested with made-up data only. No real AI call and no Instagram post was made.

## Easier-to-use redesign, step 1 (2 January 2027; UX-1, UX-14, UX-15, UX-16, BRD-9, LRN-4)
- Owner asked for an app a non-technical person can use, running on autopilot with manual options kept.
- New menu: Today, Posts, Photos, My brand, Settings. Calendar is now a tab inside Posts (old /calendar link redirects).
- Today shows one next step: setup step, posts waiting, or make a post. Big buttons for Festival post, Write a post, Add photos. Festivals coming up and an honest "Autopilot: coming soon" note.
- New post opens with two choices (Festival post / Write a post).
- My brand now ends with "What your AI has learned" (likes, dislikes, accept or stop a rule, forget one or all). Design screen starts from the look the business liked and marks liked/skipped looks.
- Checks: typecheck clean, 101 tests pass, db tests pass, docs check OK, build OK. Not yet checked: phone screenshots of the new screens on the live site.
- Next: autopilot settings (posts per week, days, review deadline) and the setup wizard for brand details; autopilot itself is not built and is shown as coming soon.

## Weekly plan and guided setup (2 January 2027; STR-8, STR-9, WK-15, ONB-11)
- Migration 0020: `strategy_presets` (the Recommended numbers, editable data) and `weekly_plans` (per business; changed only through `save_weekly_plan`).
- Settings has "Your weekly plan": Recommended (default), My own numbers and days, and "Let the AI plan" shown as coming soon and refused by the server. One review day and time for the whole week.
- Guided setup at `/b/:id/setup`: about the business and colour, how posts should sound, weekly plan, Instagram, photos, first post. Today leads into it step by step.
- Not built: the plan does not run anything yet (no automatic weekly drafting). Instagram connect still returns to Settings rather than back into setup.
- Owner decision, 2 January 2027 (7:25 pm): finish the complete Instagram flow first. Privacy/data-deletion pages, Meta review preparation, email/alerts, payments and the later items wait until Instagram is done.
- Checks: typecheck clean, 104 tests pass, db tests pass, docs check OK, build OK.

## Sample business (2 January 2027; UX-17)
- Migration 0021: `organizations.is_demo`, publishing refused for sample businesses (in `can_publish` and a trigger), `create_sample_business`, `seed_sample_business`, `delete_sample_business`.
- One click ("Look at a sample business first" on the Add business screen) makes "Sample Brass Studio": 14 published, 4 scheduled, 3 waiting, 1 missed-time, 2 skipped and 1 draft post, 8 made-up pictures, a weekly plan, and likes/dislikes learned from the sample approvals. A banner on every screen says it is sample data and offers Delete.
- It cannot connect a real Instagram account, never publishes (tested with a due post), and shows no results numbers.
- Checks: typecheck clean, 107 tests pass, db tests pass, docs check OK, build OK. Not checked on the live site or a phone yet.
- Still next: weekly drafting from the plan and the one-review-a-week screen.

## Designs gallery and preview waiting state (2 January 2027; DSN-9)
- Posts now has three tabs: Posts, Calendar, Designs. Designs shows all 16 festival designs with the business's own photo and colour, soonest first; tapping one opens the design screen with it chosen.
- While a design preview is being made the screen shows a spinner on the picture, a message, and a labelled button ("Preparing your preview…") instead of a silently disabled button.
- Checks: typecheck clean, tests pass, docs check OK, build OK. Not yet checked on a phone or the live site.

## Theme colours, logo and details on designs (2 January 2027; DSN-10, DSN-11)
- Migration 0022: `theme_colours` (up to five, first is main), `contact_phone`, `contact_email`, `design_show` (logo, name, tagline, phone, email, website on/off).
- My brand: a colour list (add/remove up to five), phone and email fields, and a new "Logo and details on your designs" card with logo upload and an on/off switch for each item. Switches are off-limits for items that have no value yet.
- Designs: fixed places. Logo in a badge at the bottom right, business name and one line of contact details at the bottom centre, tagline under the greeting. Checked by rendering all four layouts in Post and Story sizes. The design screen lets you pick which colour a design uses and says what will be added.
- The logo is kept out of the photo library and out of the photo count. One logo per business; a new upload replaces it.
- Applies to festival designs only. Captions written by AI do not add contact details yet.
- Checks: typecheck clean, 112 tests pass, db tests pass, docs check OK, build OK. Not yet checked on a phone or live.

## Suggest a post for me (2 January 2027; DSN-12)
- New post now has three choices: Suggest a post for me, Festival post, Write a post.
- Suggest: describe the post, pick a type and a photo, optional words on the picture (30 letters). It writes the words with AI when switched on (reserves allowance first), makes the picture on a plain frame in the business colours with logo and details, saves it to Photos, creates the post and opens it for checking. Without AI the customer types the words.
- The post page now has a Download link under each picture. Posting to Instagram still goes through Approve, then Post now or Schedule, so nothing posts without the customer's own tap.
- Contact line near the bottom border now sits on a small patch so the frame line does not cut through it.
- Not checked: real AI call (no key yet), phone layout, live site.
- Suggest a post now shows the same large live preview as the festival design screen (sticky on wide screens, first on phones), with colour and look choices and the waiting spinner; the button waits until the preview is ready (DSN-12, DSN-9).

## Look and feel redesign, step 1 (2 January 2027; UX-18)
- New style system in one file (`styles.css`): calmer colours and shadows, gradient main buttons, choice chips, tab switch, dark side panel, floating phone tab bar, hero card on Today, clearer post cards, sign-in with a preview card. Only CSS and small class changes, so no extra download beyond about 1 KB of CSS.
- React Bits was considered and not added: its animated backgrounds need extra libraries and slow the site.
- Not done yet: phone check on a real phone, a full pass over Settings and My brand forms, thumbnails on post cards.
- Photos no longer lists finished designs (MED-7); the post page still lists them for attaching. "Save to Media only" removed from the festival design screen.
- Side panel is now fixed to the screen edge, so it never shows white when the page is pulled past its top or bottom, and the open/close button is no longer cut off. Photos page redesigned (upload box, storage bar, photo tiles).
- Inside-page redesign step 2 (UX-18): post page has a large picture preview with Download beside the words and the action buttons; the post list shows each post's first picture (new `thumb` field on the list, temporary link, images only); My brand form is split into four headed sections.
- Still to do: Calendar, Setup and Settings inner polish; check on a real phone.

## Make my week and one weekly review (2 January 2027; WK-16, WK-17)
- New tab Posts > This week. One tap ("Make my week") makes the coming Monday-to-Sunday drafts from the saved plan, with the customer's raw photos attached, all waiting for approval. One review screen shows the week by day; change or skip any post; "Approve and schedule N" approves the chosen ones and schedules them by the normal rules.
- Migration 0023 (`start_week`, `add_to_week`). No post is linked to an account until it is scheduled; nothing posts by itself. Tests use mocks only (labelled); no real Instagram post.
- Words come from the customer's photo note or business summary until the AI key is added. Reels are skipped when there is no video. Festival pictures stay in Designs.
- Not done: making the week automatically on the review day (needs a scheduler path that is not a customer), AI captions per post, swapping a photo inside the review screen (use Change), Instagram connect returning into Setup.

## Sample business button (2 January 2027)
- The "make a sample business" button on the new-business screen is now shown only to Super Admin (owner decision). Other customers no longer see it. The server route now also refuses anyone who is not an active Super Admin (404), so the limit is the same for everyone.

## Calendar and Settings polish (2 January 2027; UX-18)
- Calendar: the leftover keyboard-hint chips were removed. Settings: the Posting card now spans the full width and the Plan cards no longer stretch. Checked on desktop and phone width with screenshots.

## Instagram connect returns to Setup (2 January 2027; IG-1)
- Connecting from the guided Setup now returns to Setup step 4 with the result message, not to Settings (migration 0024 remembers where to return; only `settings` or `setup` are accepted). Tested with a mock Meta; no real account connected.
