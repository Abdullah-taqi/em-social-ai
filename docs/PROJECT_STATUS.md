# Project Status

29 December 2026 · **Phase 1 built and working locally. Not yet on Supabase or the internet.**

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
| Docker image, Render file, automatic checks | Written, **not run** |

## To finish Phase 1

1. Owner creates GitHub, Supabase and Render accounts.
2. Connect Supabase; test real sign-up, verification, Google and reset; rerun the isolation tests there.
3. Build the two-step sign-in screen and send invitations by email.
4. Logo concepts for the owner to choose from.
5. Test on ordinary phones.

## Phase 0, still open

The live Instagram tests in `TESTING.md` have not been run. **Phase 2 cannot start without them.** They need a Meta developer app and a spare professional Instagram account. Business Verification, Tech Provider verification and App Review are also needed before outside businesses can connect.

## Assumptions in use

The owner approved the plan without choosing between these, so the recommendations apply until changed:

- "Get Started Free" is a 14-day Starter trial. For now every new business gets one; decide a limit before paid AI is switched on in Phase 3.
- GST is added on top of plan prices. Not shown in the app yet.
- Approval alerts start with email and browser notifications, not WhatsApp.
- Beta customers are invoiced by hand.
- EM Social AI has its own database and code, separate from Export Media.

**Still needs an answer:** which registered business will own the Meta app.
