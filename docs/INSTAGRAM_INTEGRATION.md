# Instagram Integration

Checked 29 December 2026. Nothing here has yet been tested with our own Meta app. Phase 0 does that.

**Confidence:** *Official* = Meta's documentation. *Reported* = other developers' published experience, to be confirmed in Phase 0.

## 1. Decision: Instagram API with Unified Login

- Meta recommends it for new integrations. It needs no Facebook Page but does need a business portfolio. *Official:* [overview](https://developers.facebook.com/documentation/instagram-platform/overview)
- Apps created since late October 2026 are reportedly not offered the older Instagram Login at all. *Reported:* [TryPost pull request](https://github.com/trypostit/trypost/pull/592), [Statamic add-on notes](https://statamic.com/addons/marcorieser/statamic-instagram)

Many online tutorials and code samples describe the older login. Do not copy them.

| Item | Value | Confidence |
|---|---|---|
| Login | Facebook Login for Business with a configuration ID; no scope list in the link | Reported |
| Code exchange | Must include `redirect_uri`, though Meta's guide omits it | Reported |
| API host | `graph.facebook.com` | Official |
| Token | Business Integration System User token. Reported not to expire by default; the configuration decides | Official type, reported lifetime |
| Find accounts | `/me/assigned_instagram_accounts` | Reported |
| Permissions | `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights` | Official names; exact set for our app confirmed in Phase 0 |

**Biggest usability risk.** Many small business owners do not have a business portfolio and will not know what one is. Phase 0 measures how hard this step is for a real shop owner. If it is hard, the mitigation is a guided connect screen, and possibly assisted connection for early customers.

**One authorisation, one organization.** A client's portfolio can share several Instagram accounts with one token. Each of our organizations stores its own connection, so an agency connecting two businesses authorises twice. Phase 0 checks whether a second authorisation disturbs the first.

## 2. What the API can do

| Capability | Plan | Evidence |
|---|---|---|
| Photo, carousel (up to 10), Reel, Story | Automatic | Official: [publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/) |
| Reel cover | Automatic | Official: [media reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media) |
| AI label | Automatic, set when the post is created; cannot be added later through the API | Official changelog, June 2026: [changelog](https://developers.facebook.com/documentation/instagram-platform/changelog/); limit reported |
| Trial Reels | Available; not in beta | Official |
| Location, user tags, up to 3 collaborators | Available; collaborators not for Stories. After beta | Official |
| Music on Reels | **Unverified for our login type.** Audio API released June 2026 "for apps using Facebook Login" | Official changelog |
| Product tags | Not planned. Needs a catalogue and extra permissions | Official |
| Polls, questions, countdowns, link and music stickers | Assisted | Not found in the publishing documentation we read |
| Filters, shopping tags, branded content tags | Unsupported in the publishing guide | Official |

The Audio API means the original assumption that music can never be added through the API is out of date. Commercial-use terms for each track still need checking.

## 3. Limits the app must respect

| Rule | Value |
|---|---|
| Images | JPEG only, 8 MB, 4:5 to 1.91:1 for feed, 320–1440 px wide |
| Reels | 3 seconds to 15 minutes, 300 MB, H.264 or HEVC, 23–60 fps, 9:16 advised |
| Story video | 3 to 60 seconds, 100 MB |
| Caption | 2,200 characters, 30 hashtags, 20 mentions |
| Container life | 24 hours; 400 containers per account per 24 hours |
| Posts | Meta's guide gives both 100 and 50 per 24 hours. Read the live limit from the API; far above our plans either way |
| Status checks | Once a minute, at most five minutes |
| Media access | Meta downloads from a public address at publishing time. We use a short-lived signed link |
| Page Publishing Authorization | If a linked Page requires it, publishing is blocked until the customer completes it |

## 4. Publishing sequence

1. A due post is claimed once. The database allows only one open or successful attempt per post.
2. Check pause switches, connection, permission, quota and media.
3. Create the container shortly before the scheduled time, never days ahead.
4. Wait until Instagram has processed it. Failures up to here may be retried.
5. Send the publish request **once**.
6. If the answer is lost, ask for the container's status. `PUBLISHED` means success; then find the post in recent media.
7. If still unclear, mark it "uncertain", hold it, and check again later. Never resend.

## 5. Analytics facts

- Data can lag up to 48 hours. Missing data comes back empty, not zero.
- Story numbers last 24 hours only, so they must be collected in time by webhook. Stories with fewer than five viewers return an error.
- Meta states insights are not available for album media. We must confirm in Phase 0 whether this covers whole carousels or only the slides inside them. It affects whether the app can judge carousel performance.
- `impressions`, `plays` and `video_views` are retired. Use `views`.

Source: [media insights](https://developers.facebook.com/docs/instagram-platform/reference/instagram-media/insights)

## 6. What Meta requires before customers can connect

| Requirement | Detail |
|---|---|
| Standard Access | Our own and test accounts only |
| Advanced Access | Needed for customers' accounts. Requires App Review and Business Verification. *Official:* [App Review](https://developers.facebook.com/documentation/instagram-platform/app-review) |
| Access Verification as a Tech Provider | Separate from App Review, needed because we serve other businesses. *Official:* [Tech Providers](https://developers.facebook.com/docs/development/release/tech-providers/) |
| Successful API calls | At least one per requested permission within 30 days before submission. *Official:* [tutorial](https://developers.facebook.com/documentation/resp-plat-initiatives/appreview/tutorial) |
| Public pages | Privacy policy, terms, data deletion instructions or callback |
| Review pack | Screen recording of the full flow, test login, reason for each permission |

In development mode, test accounts must be added to the app as Instagram Testers. *Reported.*

**The private beta with outside businesses depends on this approval.** Until then, only accounts we own or have added as testers can connect.
