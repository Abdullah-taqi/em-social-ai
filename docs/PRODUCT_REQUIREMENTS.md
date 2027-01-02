# EM Social AI: Master Requirements

**This is the only source of truth for what we build.** It replaces the original Sections 1–32. If another document disagrees with this one, this one wins. Change it first, then change the code.

Version 1.1 · 29 December 2026 · Status: approved by the owner, Phase 1 started

**How to read it.** Each requirement has an ID and a release stage:

| Stage | Meaning |
|---|---|
| **Beta** | In the MVP, needed for the private beta |
| **Launch** | Needed before the public can pay |
| **Later** | Designed for, not built |

Section 2 lists the conflicts found and how each was settled. Section 21 maps every original section to its new home.

---

## 1. The product

EM Social AI is an AI social media manager for Instagram. It learns a business, asks for fresh photos each week, prepares the week's posts, gets approval, publishes, reports, and improves.

**For:** shop owners, manufacturers, restaurants, exporters, e-commerce sellers, creators, freelancers, social media managers, agencies, and people who own several businesses.

**The customer does five things:** create a business, connect Instagram, tell us about it, upload photos and videos, approve the week. Everything else happens in the background.

### Principles that decide arguments

1. If a customer needs training to use it, simplify it.
2. Real customer photos come before generated images.
3. Nothing goes out that the customer has not allowed.
4. Every feature must save time, improve content or improve results. Otherwise it is not built.
5. Every paid AI call has a limit, a recorded cost and a reason.
6. A business's data never reaches another business.
7. We never promise followers, sales or virality, and never report something as done unless it was.
8. Fewer services, fewer moving parts.

---

## 2. Conflicts found and how they were settled

Rule used: the most recent explicit requirement wins, and earlier compatible requirements stay.

| # | Conflict | Decision |
|---|---|---|
| D1 | Seven navigation items (§18) or five (§29.2) | Five: Home, Content, Calendar, My Business, Settings. Agencies also get All Businesses. Media library and brand sit in My Business. Analytics sits in Home (summary) and Content (per post). |
| D2 | One owner only, client access deferred (§5, §22) or Agency Admin inviting Organization Admins (§31) | Exactly three roles in beta: Super Admin, Agency Admin (workspace owner), Organization Admin (invited business owner). Extra team roles, custom permissions and white-label stay Later. |
| D3 | User owns organizations directly (§4) or through a workspace (§31.2) | User → Workspace → Organization → Instagram account. A single-business owner never sees the word "workspace". |
| D4 | Billing deferred (§22) or plans, discounts and agency invoices (§31) | Plans, limits, custom prices and discounts are database settings from the start. Beta plans are assigned and invoiced by hand. Razorpay and automatic invoices are a Launch requirement. |
| D5 | Limits per account (§15) or per organization (§31.6) | The subscription and customer allowance belong to the organization. Internal spending caps also exist for workspace and platform. |
| D6 | Stories not in the first MVP list (§3) or core (§30.2) | Stories are in the beta. |
| D7 | "Basic Reels" (§12) or a full Reel creator with voiceover and music sync (§30.1, §30.4) | Beta: photo-to-video, trimming, transitions, text, subtitles from the script, cover, customer audio and original clip sound. Voiceover, AI music and beat-matching come after beta as paid add-ons. Full AI video is Later. |
| D8 | Trending music needs manual completion (§30.4) | Out of date. Meta added an Audio API in June 2026. We test it in Phase 0. If it works with our login type we attach music automatically; otherwise the assisted flow applies. |
| D9 | Master Instructions can set the schedule (§28.2) and so can automation settings | Settings win. The app shows the difference and offers to update the setting. Security, platform rules, plan limits and approval can never be overridden by instructions. |
| D10 | Approval needed (§28.1) or autopilot publishes unaided (§14) | Approval is the default. Autopilot is switched on per Instagram account by the customer. An autopilot post the customer edits, or that fails a check, needs approval. |
| D11 | "Material edit" was not defined (§28.1) | Any change to words, images, design, audio or format needs approval again. Changing only the time does not. |
| D12 | Retry failures automatically (§29.8) but never risk duplicates (§16) | Steps before the final publish call may retry. The publish call is sent once. If the answer is lost, we ask Instagram what happened; if still unclear, the post is held. |
| D13 | Scheduled jobs survive restarts (§25) but missed posts must not go out on reactivation (§31.5) | Up to 60 minutes late: publish. Later than that: return to the customer with new times suggested. |
| D14 | At the usage limit, approved posts still publish (§15); suspended organizations stop (§31.5) | Both. A usage limit stops new AI work only. Suspension, pause or lost Instagram access stops publishing. |
| D15 | "AI credits" throughout, but customers must not see the term (§29.6) | Customers see plain counts: posts, Reels, Stories, AI images. "AI usage allowance" is the group name. Money and tokens stay internal. |
| D16 | Preserve the product exactly (§8) or AI lifestyle scenes (§11) | The product is cut out of the real photo and placed on a generated background. The AI never redraws the product. If the cut-out is poor, use the original photo. |
| D17 | Avoid an AI look (§8) but keep required disclosure labels | Both. Photo and template posts carry no AI imagery. Realistic AI imagery sets Instagram's AI label automatically and customers cannot remove it. |
| D18 | "Use natural daylight" or "darker background" as a simple request (§28.3) | Template and colour changes are free. Changes to the photograph itself use an AI image, and the app says so before using one. |
| D19 | Economical batch AI (§28.8) or preview within five minutes (§29.11) | Onboarding, edits and chat run immediately. Weekly plans use batch processing at half price, started a day early, with immediate processing as backup. |
| D20 | Usage limits in Phase 7 (§24), but AI calls start in Phase 3 | Usage ledger, limits and off-switches move to Phase 3, before the first paid call. |
| D21 | Meta App Review in Phase 7 (§24) | Business verification starts now. The review package is prepared at the end of Phase 2, because nobody outside our test accounts can connect until it passes. |
| D22 | Fabric.js editor (§19) or no training (§29) | No canvas editor. Simple controls: photo, text, crop, logo position, colours, template, or just tell the AI. |
| D23 | Separate jobs table (§20) or keep it simple | Use the pg-boss library, which keeps its queue in our own PostgreSQL. No Redis. |
| D24 | Single deployment (§19) or separate worker (§19) | One codebase with two start modes. One server in beta; a second is a setting, not a rebuild. |
| D25 | Organization Admins see allowance but not commercial information (§31.3) | They see usage counts. Prices and invoices appear only if the Agency Admin delegates billing access. |
| D26 | Agency discount counts active paid organizations (§31.8) | Counted on the billing date. Trials, suspended and expired organizations are excluded. The tier applies to every paid organization in the workspace. Custom-priced organizations count but are not discounted again. |

---

## 3. Accounts and organizations

| ID | Requirement | Stage |
|---|---|---|
| ACC-1 | Sign up and sign in with email and password or Google; email verification; secure password reset. App login is separate from Instagram. | Beta |
| ACC-2 | Never collect an Instagram password or use Instagram as the app login. | Beta |
| ACC-3 | A workspace holds many organizations. An organization holds one or more Instagram accounts. | Beta |
| ACC-4 | Switch between businesses and accounts without signing out. The current business is always visible. | Beta |
| ACC-5 | Each organization has its own brand, audiences, products, media, strategy, calendar, automation, analytics, allowance and subscription. Nothing is shared or mixed. | Beta |
| ACC-6 | Agency Admin: create organizations, connect accounts, invite business owners, set strategies and schedules, set organization budgets, approve content, pause one or all, view all analytics, manage plans and renewals. | Beta |
| ACC-7 | Organization Admin: manage only their own business: profile, instructions, media, Instagram connection, audience, approvals, calendar, pause, analytics, allowance. | Beta |
| ACC-8 | A person can own businesses and be invited to others. Same app, same code. | Beta |
| ACC-9 | One Instagram account can be live in only one organization at a time. | Beta |
| ACC-10 | More team roles, custom permissions, white-label, separate client portal. | Later |

**All Businesses overview (ACC-11, Beta).** For each business: Instagram status, next post, posts awaiting approval, failures, allowance left, automation state, short performance summary, weekly plan status. Emergency pause for all businesses. Weekly plans can be reviewed one business after another without returning to the list.

---

## 4. Onboarding

Target: under 10 minutes to set up, first preview within 5 minutes after. Saves as it goes. Only the starred fields are required; the AI suggests the rest for confirmation.

| ID | Requirement | Stage |
|---|---|---|
| ONB-1 | **Business:** name*, what you sell*, city and country*, main goal*. Optional: website, industry, description, business size or type, selling points, how customers should contact you. | Beta |
| ONB-2 | Optional: read the customer's own website and suggest answers. Customer confirms. Never required. Website text is treated as untrusted. | Beta |
| ONB-3 | **Audience:** suggested in plain words, editable. Stores countries, cities, languages, age groups, customer type, B2B/B2C, price sensitivity, interests, motivations, problems, objections, keywords, categories, how they buy. | Beta |
| ONB-4 | Several audiences per organization. Each post names the one it serves. | Beta |
| ONB-5 | Audience guides the content. The app must not claim Instagram will deliver to those people. No sensitive traits are inferred, and no data is collected on individual followers. | Beta |
| ONB-6 | **Brand:** logo, colours, fonts, style, tone, caption style, languages, words to use and avoid, topics to avoid, examples liked, guidelines. All optional; the AI proposes defaults from the logo and photos. | Beta |
| ONB-7 | **Photos:** upload some now or later. | Beta |
| ONB-8 | **Goals:** enquiries, awareness, relevant followers, website visits, promote products, sales, local customers, wholesale leads, credibility, seasonal campaigns. Goals drive content types, calls to action and the numbers shown. | Beta |
| ONB-11 | **Guided first-time setup.** A new business is led one step at a time, each with one button and the option to skip and come back: about the business, brand look and colour, tone and what you like and dislike, weekly plan (STR-8), connect Instagram, add photos, make and approve the first post. Setup can be left and resumed; Today (UX-15) shows the next step. **Owner decision, 2 January 2027.** | Beta |
| ONB-9 | **First plan:** show "Here's what I understood", let the customer correct it, suggest audiences, strategy and several sample posts, then confirm posting frequency and mode. | Beta |
| ONB-10 | Regulated industries (health, finance, legal, alcohol, tobacco, gambling and similar) are flagged and always need human approval. | Beta |

---

## 5. Brand intelligence

| ID | Requirement | Stage |
|---|---|---|
| BRD-1 | Persistent brand memory per organization: business, products, voice, audience, goals, approved and rejected posts, edits, results. | Beta |
| BRD-2 | Built from database records and a short summary reused in every request. No per-customer model training. No vector database unless a measured need appears. | Beta |
| BRD-3 | **Master Instructions**, labelled "Tell your AI what you prefer": free text on design, themes, colours, backgrounds, type, logo position, product presentation, captions, tone, audience, keywords, languages, categories, frequency, days, times, promotions, festivals, calls to action, topics to avoid. Editable any time. | Beta |
| BRD-4 | Every version of the instructions is kept and can be restored. | Beta |
| BRD-5 | Conflicts between instructions and settings are shown and confirmed (D9). | Beta |
| BRD-6 | **Remember this preference** on any change request. Without it, the change applies to that post only. Saved preferences can be viewed, edited and removed. | Beta |
| BRD-7 | **Reference designs:** upload examples or pick approved posts. Extract palette, type style, layout, composition, lighting, background, text placement, density, product position. Create original designs; never copy a third party's design. | Beta |
| BRD-8 | **Create more like this** on any post: same style, different content and layout. | Beta |
| BRD-9 | **What your AI has learned:** short, plain, editable summary. | Beta |
| BRD-10 | Learns from approvals, rejections with reasons, feedback, edits, references, instructions and results. One edit or rejection never becomes a permanent rule by itself; a repeated pattern becomes a suggestion the customer accepts. **Owner decision, 2 January 2027:** one approval or rejection takes effect straight away as a gentle lean for the next suggestion (see LRN-2); it still does not become a permanent rule until the customer accepts one (LRN-3). | Beta |
| BRD-11 | Product facts are stored as customer-verified. Captions may claim only verified facts, prices and offers. | Beta |

---

## 6. Media library

| ID | Requirement | Stage |
|---|---|---|
| MED-1 | Upload product, lifestyle, workshop, team and business photos, videos, logos, marketing material and product information. Many files at once through the browser's file chooser (on a phone browser this offers photos and camera), resumable on slow connections. | Beta |
| MED-2 | Group by product, service or campaign. AI suggests tags. Optional note per file. | Beta |
| MED-3 | Oversized supported files are compressed automatically. Unsupported files get a plain explanation. HEIC and PNG photos are converted to JPEG for Instagram. | Beta |
| MED-4 | Customer confirms they have rights, including permission from people shown. | Beta |
| MED-5 | Track last use to avoid repetition. Duplicates are detected. | Beta |
| MED-6 | Private by default, with temporary links. Storage limit per plan. | Beta |
| MED-7 | **Photos keeps only the customer's own raw pictures and videos.** Finished designs made by the app are not listed in Photos. They belong to the post they were made for, where they can be downloaded, and can still be attached from the post. **Owner request, 2 January 2027.** | Beta |

---

## 7. Strategy and weekly cycle

| ID | Requirement | Stage |
|---|---|---|
| STR-1 | Strategy considers industry, goals, audience, place, language, keywords, season, brand personality, products, past content, results and current platform guidance. | Beta |
| STR-2 | Possible content: product showcases, education, story, behind the scenes, demonstrations, seasonal, festivals, offers, trust, supplied and authorised reviews, FAQs. Options, not a fixed recipe. A wholesaler and a restaurant get different plans. | Beta |
| STR-3 | Balanced format mix (Reels, carousels, Stories, photos) based on goals, media, preference, budget and results. Example only: 3 Reels, 2 carousels, 2 photos and several Stories. Adjustable by a simple setting. | Beta |
| STR-4 | Platform guidance is stored as editable settings, not code. No claims about the algorithm, hashtag counts, times or frequency guaranteeing growth. | Beta |
| STR-5 | Sensible defaults for frequency, formats, categories, times, style, caption length, keywords and calls to action. Advanced settings are hidden until wanted. | Beta |
| STR-6 | **Repurposing:** one set of photos or a clip can become a post, Reel, carousel and Stories, each with a different purpose and layout. | Beta |
| STR-7 | A campaign (such as Diwali or a new range) can be requested in chat or settings and takes priority for the chosen dates. | Beta |
| STR-8 | **Weekly plan, set up once, changeable any time.** Each business chooses how its week of posts is planned: **Recommended** (the default, the numbers in STR-9), **My own** (the customer sets how many posts, Reels and Stories, and on which days), or **Let the AI plan** (shown as "coming soon" until the AI planner exists, and never selectable before then). Changing it affects only weeks not yet planned. **Owner decision, 2 January 2027.** | Beta |
| STR-9 | The Recommended numbers are stored as an editable setting, not in code (STR-4), and shown as "common Instagram guidance", never as Instagram's official rule: Instagram has published no required posting frequency, and nothing promises growth. Starting values: 3 feed posts, 2 Reels and 5 Stories a week on five days. | Beta |

### The weekly cycle

| ID | Step | Stage |
|---|---|---|
| WK-1 | Runs per Instagram account on a planning day and review deadline the customer can change. | Beta |
| WK-2 | Reviews last week's results, instructions, festivals and campaigns. | Beta |
| WK-3 | Asks for fresh media. The number follows the posting frequency (about seven for daily posting) and is never compulsory. Customer can upload, pick unused photos, link products, add notes, name offers and priorities, or skip. | Beta |
| WK-4 | Without new media: use suitable existing photos without overusing them. Without enough real media: ask, or suggest educational posts. Never invent a product image. | Beta |
| WK-5 | Prepares every post, Reel, carousel and Story for the week together, with caption, hook, hashtags, audio and times. | Beta |
| WK-6 | Runs quality checks, then sends "Your next week's posts are ready!" | Beta |
| WK-7 | **Review screen:** clear preview of everything. Approve all, approve selected, approve one, reject, ask for changes in plain words, redo the picture or the caption alone, swap the photo, change the date or time. Usable with one hand on a phone. Target: under two minutes. | Beta |
| WK-8 | Approved posts join the queue automatically. Rejected posts never publish. Unapproved posts never publish in approval mode. | Beta |
| WK-9 | "Approve all" approves exactly what was shown. A post changed meanwhile stays pending. | Beta |
| WK-10 | Rejection reason is optional: design style, unnatural, wrong product, poor caption, wrong audience, incorrect information, repetitive, wrong time, other. | Beta |
| WK-11 | Only the rejected part is redone. A caption change never remakes the picture. Text, layout and colour changes use templates, not paid AI. | Beta |
| WK-12 | If the deadline passes, send one reminder. Unapproved posts whose time passes are offered new times. | Beta |
| WK-13 | Collects results and feeds them into the next cycle. The cost of every weekly cycle is recorded. | Beta |
| WK-15 | **One review a week for the whole week.** The customer reviews and approves the entire week's posts in a single sitting, on a review day they choose (default Sunday, 6 pm, for the week ahead). No daily approvals. **Owner decision, 2 January 2027.** | Beta |
| WK-16 | **Make my week.** One tap makes the coming Monday-to-Sunday week of drafts from the weekly plan (posts, Reels and Stories on the chosen days, at set times, never in the past). Each draft gets one of the customer's own raw photos, the least used first, and is sent for approval. Reels are made only when a video exists. Words come from the customer's own photo note or business summary until AI writing is on; nothing is invented. The same week is made once. Drafts are not linked to an Instagram account and nothing is posted. **Owner request, 2 January 2027.** | Beta |
| WK-17 | **One review a week.** The week is shown day by day with picture, time and words. The customer can change or skip any post and then approve all that are chosen in one tap. Approving schedules each post through the same rules as Schedule (connected account, posting not paused, time in the future). A post that cannot be scheduled stays approved and is reported. A post edited while the customer was looking is not approved. | Beta |
| WK-14 | When other platforms arrive, one weekly plan produces a version for each, approved separately or together. | Later |

---

## 8. Content creation

| ID | Requirement | Stage |
|---|---|---|
| CRE-1 | Create a post, carousel, Reel or Story on request; ask for other ideas. | Beta |
| CRE-2 | Edit caption, hook, call to action, hashtags, photo, audience, template, colours, type, crop, logo position. Redo any single part. | Beta |
| CRE-3 | Ask for design changes in plain words ("more premium", "make the product larger"). Applies to this post, or is remembered (BRD-6). | Beta |
| CRE-4 | Save drafts, download, schedule, publish now. | Beta |
| CRE-5 | Each item stores goal, audience, media, hook, caption, keywords, hashtags, call to action, suggested time, format, approval state and expected allowance use. | Beta |
| CRE-6 | No Canva-style editor. | n/a |

### Looking natural

| ID | Requirement | Stage |
|---|---|---|
| NAT-1 | **Level 1, real photos:** crop, light colour and brightness correction. The default whenever a suitable photo exists. May be posted without text or a template. | Beta |
| NAT-2 | **Level 2, templates:** showcases, education, announcements, festivals, offers, carousel slides, business information, services. Rendered by our own code from real photos and approved text. No image AI cost. | Beta |
| NAT-3 | **Level 3, AI imagery:** lifestyle backgrounds, presentation settings, concepts, campaign images, enhancement. Uses the AI image allowance. Needs confirmation or a set autopilot limit. | Beta |
| NAT-4 | Never change a product's shape, material, size, colour, finish, design, branding or packaging unless the customer asks and approves (D16). | Beta |
| NAT-5 | Avoid heavy gradients, stock corporate art, glossy fakes, odd textures, distorted products, invented features, wrong logos, misspelled image text, artificial people, repeated templates, stickers, badges, clutter. Text on images is always rendered by our templates, never by image AI. | Beta |
| NAT-6 | Captions suit the industry, audience, place, language and brand. Avoid stock AI phrases, stuffed keywords, needless emojis and exclamation marks, generic motivation, unsupported claims, irrelevant hashtags, repeated calls to action and repeated structure. | Beta |
| NAT-7 | Never invent testimonials, endorsements, offers or prices. | Beta |
| NAT-8 | Apply required AI labels automatically (D17). | Beta |

### Quality check before approval or publishing

| ID | Requirement | Stage |
|---|---|---|
| QC-1 | Free rule-based checks first: file specifications, caption length, hashtag count, banned words, repetition, unverified prices or claims, spelling. | Beta |
| QC-2 | One low-cost AI check for brand fit, product accuracy, facts, audience, visual quality, caption quality, call to action. Not repeated on unchanged content. | Beta |
| QC-3 | Serious concerns go to revision or to the customer with a plain reason. They never auto-publish. | Beta |

---

## 9. Formats

| ID | Requirement | Stage |
|---|---|---|
| FMT-1 | **Photo posts.** | Beta |
| FMT-2 | **Carousels** with a clear purpose: opening slide, logical middle, closing call to action, one visual style. Guides, collections, problem and solution, comparisons, buying guides, steps, story, FAQs, features. | Beta |
| FMT-3 | **Stories**, image and video, single or several frames: highlights, updates, announcements, offers, behind the scenes, supplied testimonials, festivals, FAQs, reminders. Approved together with the week. | Beta |
| FMT-4 | **Reels, priority format:** demonstrations, lifestyle, behind the scenes, education, launches, promotions, storytelling, genuine before-and-after, reused clips, photos to video. | Beta |
| FMT-5 | Reel tools: choose media, short script, trim, arrange, simple transitions, movement on photos, animated text, subtitles from the script, brand and call to action, cover image, vertical MP4. | Beta |
| FMT-6 | Reel choices consider opening shot, pacing, story, length, readability and retention. | Beta |
| FMT-7 | Subtitles transcribed from speech in customer clips. | Launch |
| FMT-8 | Length, resolution, simultaneous renders and storage limited by measured server performance. | Beta |
| FMT-9 | Fully AI-generated video, separately priced. | Later |
| FMT-10 | **Assisted publishing** for what the API cannot do (polls, questions, countdowns, link and music stickers): prepare the creative, remind the customer, give short steps to finish in Instagram. | Beta |
| FMT-11 | Capability matrix kept current in the database: publishing types, audio, covers, location, user and collaborator tags, product tags, stickers, trial Reels, analytics. Automatic only where official, authorised and tested. | Beta |

### Audio

| ID | Requirement | Stage |
|---|---|---|
| AUD-1 | Sound from the customer's own clips; customer music with confirmed rights. Volume and fades. | Beta |
| AUD-2 | Music recommended by brand, audience, market, content, pacing, mood and goal. | Beta |
| AUD-3 | Instagram audio through the official Audio API, if Phase 0 confirms it for our login type and commercial accounts. Otherwise suggest a track and use FMT-10. | Beta |
| AUD-4 | Licensed music library; AI voiceover; AI music; music matched to cuts. Optional paid add-ons. | Launch or Later, by demand |
| AUD-5 | Never use music without authorisation or assume the consumer catalogue is licensed for business. | Beta |

---

## 10. Calendar and automation

| ID | Requirement | Stage |
|---|---|---|
| CAL-1 | Week and month views. States: draft, waiting for approval, approved, scheduled, publishing, published, failed, needs attention. | Beta |
| CAL-2 | Review, edit, reschedule, delete drafts, approve one or several, pause, create a new plan. Filter by business, account and type. | Beta |
| CAL-3 | Shown in the business's time zone. Stored in UTC. | Beta |
| AUT-1 | **Manual:** the app suggests, the customer decides when to publish. | Beta |
| AUT-2 | **Approval (default):** the app prepares and schedules; nothing goes out without approval. | Beta |
| AUT-3 | **Autopilot:** switched on explicitly, per Instagram account. Settings: posts per week, days, times, formats, audience, language, allowed categories, restricted topics, promotion frequency, budget, AI images, types that still need approval. | Beta |
| AUT-4 | Autopilot never publishes unverified claims or prices, invented offers or testimonials, sensitive content, or high-risk industry content. | Beta |
| AUT-5 | Pause takes effect immediately for an account, business, workspace or the whole platform. | Beta |
| AUT-6 | Publishing continues with the browser closed and after server restarts. | Beta |

---

## 11. AI assistant

| ID | Requirement | Stage |
|---|---|---|
| AST-1 | Chat for common requests: create a post, change next week's style, change days, promote a collection, change audience or colours, pause posting. | Beta |
| AST-2 | Shows what will change and asks before changing it. Each action uses the same permission checks as the buttons. | Beta |
| AST-3 | Says "done" only after the system confirms it. If it cannot do something, it says so and points to the right place. | Beta |
| AST-4 | Same assistant helps with problems, using the account's real status, and can pass the case to a person. | Beta |
| WRT-1 | **Write with AI** on the new-post screen: the customer says in a few words what the post is about, and the AI drafts the hook, caption, call to action and hashtags from the brand memory (BRD-1 to BRD-4). The customer reads, edits and saves. The AI never approves, schedules or posts. | Beta |
| WRT-2 | Each write reserves one AI write before the call and settles after it. A failed or refused write gives it back (COST-5). Writes per business per month and the most AI cost per business per month are platform settings an administrator changes in Admin; every change is logged (COST-6). First placeholders: 100 writes and about Rs 250. At a limit the customer is told plainly and approved posts still go out (COST-7). | Beta |
| WRT-3 | Our code checks every answer: correct shape, no price, discount or offer the customer did not give, no word the customer banned (NAT-6, NAT-7, AUT-4). Customer text is passed to the AI as untrusted data and cannot change the rules. | Beta |
| WRT-4 | The AI service, model, key and prices are settings, never named in feature code (COST-1). Without a key the screen says AI writing is not switched on yet. Logs never hold the text, the idea or the key. | Beta |
| DSN-1 | **Festival design** (NAT-2): the customer chooses a photo from Media, a festival, a colour look and a size (Post, Story or Reel), sees a preview, and saves the result to Media or straight into a new post. Drawn by our own code. No AI, and nothing is counted against the AI allowance. | Beta |
| DSN-2 | The photo is only cropped to fit, never repainted (NAT-4). All words are drawn from fonts we ship, so they are never misspelled (NAT-5). | Beta |
| DSN-3 | The business name and tagline on a design are read from that business's own saved details. They cannot be typed in or sent with the request, so a design can never show another business's words. A business with no tagline shows none. | Beta |
| DSN-4 | A design attached to a post is part of the post's version, so approval covers the final picture (CRE-2). | Beta |
| DSN-5 | Festival greetings are fixed English text only, for example "Happy Diwali", never typed in and never in Hindi, because some businesses have customers abroad. There are 16 main Indian festivals: Diwali, Holi, Eid, Christmas, New Year, Republic Day, Independence Day, Navratri, Dussehra, Raksha Bandhan, Janmashtami, Ganesh Chaturthi, Makar Sankranti, Onam, Baisakhi and Durga Puja. National-day designs use only saffron, white and green, and never draw the flag, the State Emblem or the Ashoka Chakra. Religious festivals never draw deities or people. | Beta |
| DSN-6 | Each business can save a theme colour (About my business; DSN-10 allows up to five). Designs follow it, so the same template looks brown for one business and blue for another. With no theme colour the festival's own colours are used. The colour is checked as a six-digit hex value. | Beta |
| DSN-7 | Size rules, decided by the post type: Photo post and Carousel use Post (1080 × 1350, 4:5); Story uses Story (1080 × 1920, 9:16); Reel uses Reel (1080 × 1920, 9:16), saved as an 8-second silent video, because Instagram accepts only video as a Reel. Stories and Reels keep words inside the safe zones that Instagram covers with its own buttons. | Beta |
| DSN-8 | Four basic layouts (framed, arch, circle, full photo). Each business gets its own order of them, worked out from its name and theme colour, and each festival takes the next one in that order. Two businesses' posts therefore do not look alike, and one business's neighbouring festivals do not look the same. The same business always gets the same result. Only the words, colour and photo change; no layout lets customer text reach outside its place. | Beta |
| DSN-9 | **Designs gallery.** Posts has a Designs tab showing every festival design in the business's own colour and photo, soonest festival first, each opening the design screen with that festival chosen. Previews load as they come into view. While a preview is being made, the screen shows a spinner, a plain message and a labelled button, never a silently disabled one. **Owner request, 2 January 2027.** | Beta |
| DSN-10 | **Several theme colours.** A business can save up to five colours (DSN-6 now allows more than one). The first is the main colour. On the design screen the customer picks which colour a design uses; the layout choice still follows the main colour, so a business keeps one look. **Owner request, 2 January 2027.** | Beta |
| DSN-11 | **Logo and details on every design.** The customer uploads a logo once and chooses what appears on every festival design: logo, business name, tagline, phone number, email and website. Each is a separate on/off choice and all are on by default where a value exists. Nothing is added that the customer has not saved or has switched off. Each has a fixed place: the logo in a badge at the bottom right, the name and one line of contact details at the bottom centre, the tagline under the greeting. Customer text is never treated as an instruction. **Owner request, 2 January 2027.** | Beta |
| DSN-12 | **Suggest a post for me.** From New post, the customer describes the post in a few words, picks a type (Post, Story or Reel) and one of their photos, and optionally up to 30 letters to show on the picture. The app writes the words (when AI is switched on; otherwise the customer writes them) and makes the picture in the business's colours, logo and details, then opens it for checking. The customer can download the picture, or approve it and post or schedule it as usual. Nothing is posted by this step. Words on the picture are limited to 30 letters and are never treated as instructions. **Owner request, 2 January 2027.** | Beta |
| FCL-1 | **Festival calendar for any year.** Dates of the 16 festivals are worked out from the real calendar date, the sun and the moon, with no table of years, so it keeps working in 2027, 2100 or 3027. Fixed-date festivals use their date. Moon festivals are worked out as a printed panchang does for New Delhi, and Eid from the built-in Islamic calendar. The screen tells the customer to check moon-based dates, because some places celebrate a day earlier or later. | Beta |
| FCL-2 | **Festivals coming up.** The post list shows festivals in the next 60 days, counted from today in the business's own time zone, each with a button that opens the design screen with that festival chosen. Nothing is made, approved or posted by itself. | Beta |
| LRN-1 | **Likes and dislikes are learned from approvals and rejections.** When a post is approved, its traits count as liked: post type, festival, design look, photo layout and caption length. When it is rejected, the traits the customer's reason points at count as disliked (a design reason counts against the look and layout, a caption reason against the caption length, a timing, product or wrong-fact reason against nothing). Only fixed words from our own lists are stored, never customer text. | Beta |
| LRN-2 | **Gentle lean, straight away (BRD-10).** The next suggestion leans towards traits with more likes than dislikes and away from traits with more dislikes. Designs start on the look the customer likes most, and a photo layout they dislike is skipped for the next one in that business's order. The AI writing prompt is told what the business likes and dislikes as plain data, never as instructions that can change its rules. | Beta |
| LRN-3 | **Permanent rules are always the customer's choice.** After a trait has been disliked at least twice and never liked, the customer is offered "Always avoid this". After it has been liked at least three times and never disliked, "Always use this". Accepted rules are hard: an avoided look or layout is never chosen, and the AI is told never to do it. One rejection alone never makes a rule. | Beta |
| LRN-4 | **What your AI has learned (BRD-9)** shows likes, dislikes and rules in plain words. The customer can accept or remove a rule and can forget any single item or everything. Forgotten items are deleted, not hidden. | Beta |
| LRN-5 | Learning is private to each business (row security, isolation tested). The customer reads it through the server; nothing is written by the browser directly. It needs no AI and no cost. | Beta |

---

## 12. Instagram

| ID | Requirement | Stage |
|---|---|---|
| IG-1 | Official Meta API only, through Instagram API with Unified Login. No unofficial APIs, browser automation, scraping, bots, fake engagement or automated follows. | Beta |
| IG-2 | Professional accounts only. Guide customers through switching account type and any business portfolio step in plain language. | Beta |
| IG-3 | Request only: basic account access, content publishing, insights. No messaging or comment permissions. | Beta |
| IG-4 | Connect flow: choose business, Connect Instagram, Meta approval, choose account, see it connected. Several accounts supported. | Beta |
| IG-5 | Tokens encrypted on the server and never sent to the browser. Connection checked daily and before publishing. | Beta |
| IG-6 | When access is lost: pause publishing, tell the customer, offer one-tap reconnect. | Beta |
| IG-7 | Publish: check media, account, permission and quota; create container close to the publish time; wait until ready; publish once; save the post ID; update calendar; notify on failure. | Beta |
| IG-8 | Never create a duplicate post (D12). | Beta |
| IG-9 | Privacy policy, terms, data deletion callback, verified webhooks, business verification, App Review. | Beta |
| IG-10 | Not described as working until a real authorised post is confirmed. | Beta |

---

## 13. Results

| ID | Requirement | Stage |
|---|---|---|
| ANA-1 | Followers and growth, reach, views, likes, comments, shares, saves, engagement, top posts, Reel watch time, Story results, results by category, format and time. Only what the API provides. | Beta |
| ANA-2 | "Not available" is never shown as zero. | Beta |
| ANA-3 | Short weekly report: what worked, what did not, what will change, formats to favour, what will be tested. | Beta |
| ANA-4 | Compare category, format, time, hook and call to action. State when there is too little data to conclude. | Beta |
| ANA-5 | Results adjust the next plan: more Reels, carousels or promotional Stories where they do better for this business. | Beta |
| ANA-6 | No sales attribution without conversion tracking. | Beta |
| ANA-7 | Website conversion tracking. | Later |

---

## 14. Experience

| ID | Requirement | Stage |
|---|---|---|
| UX-1 | Navigation: Today, Posts, Photos, My brand, Settings (D1). **Owner decision, 2 January 2027:** the app is for people who are not technical. The old names (Home, Content, Calendar, Media, My Business) are replaced by these; the Calendar is a tab inside Posts. All features are kept. | Beta |
| UX-2 | Home answers: what needs me, what is next, is automation working, how am I doing, what does the AI suggest, how much allowance is left. The first item is always the most important action, with a button. | Beta |
| UX-3 | Plain language. "Connect Instagram", "Reconnect your account", "Please try again shortly", "Create my posts", "About my business". No technical terms. | Beta |
| UX-4 | Errors say what happened, whether the customer must act, and how to fix it. | Beta |
| UX-5 | Phone first: large text, touch-friendly buttons, strong contrast, little typing, fast on slow networks. Tablet and desktop too. WCAG 2.2 AA. | Beta |
| UX-6 | **A web app first**, used in any computer or phone browser and installable to the home screen (PWA). Android and iOS apps come Later, using the same server. No text may assume a phone app: say "Choose photos", not "Open your gallery". | Beta |
| UX-7 | English first, with all text in language files so Hindi can follow. | Beta |
| UX-8 | Notifications in the app, by email and by browser push. | Beta |
| UX-9 | Help appears where it is needed. Searchable help and FAQs. No compulsory tour. | Beta |
| UX-10 | Problems found before the customer notices: missing brand details, too little media, unavailable files, approaching limits, reconnect needed. | Beta |
| UX-11 | Human support request with the relevant details attached. | Beta |
| UX-12 | Self-service plan, usage, invoices and account management. | Launch |
| UX-13 | Clear loading, empty and success states. Restrained design with no decorative clutter. | Beta |
| UX-14 | **Autopilot first.** The app is set up once (brand details, colour, tone, likes and dislikes, Instagram, photos) and then runs by itself. The owner only checks and approves. Manual actions (write a post, add a photo, change a time) always stay available. Autopilot is shown as "coming soon" until it exists; the app never says it is on when it is not. | Beta |
| UX-15 | **Today** shows one clear next step at the top. While setup is unfinished it is the next setup step with one button; after that it is the posts waiting for the owner's OK; otherwise it offers to make a post. Below it: Festival post, Write a post, Add photos, the festivals coming up and the autopilot note. | Beta |
| UX-16 | **New post** opens with two big choices, Festival post and Write a post. A photo, a festival design or a shortcut from Today goes straight to writing. | Beta |
| UX-17 | **Sample business.** One click makes a clearly marked business with about a month of made-up activity (published, scheduled, waiting, rejected and draft posts, pictures, a weekly plan, learned likes) so the owner can see the screens in use. It shows a banner on every screen, has no real Instagram account and cannot connect one, can never publish (refused in the database), shows no results or numbers, and can be deleted. **Owner decision, 2 January 2027.** | Beta |
| UX-18 | **Look and feel.** One consistent professional style across the whole web app: a dark side panel on wide screens and a floating tab bar on phones, a clear hero card on Today, tidy tabs and choice chips, calmer shadows, smooth short transitions that respect the reduced-motion setting, and no extra animation libraries so pages stay fast. The light CSS and the font files are the only added weight. **Owner request, 2 January 2027.** | Beta |

**Targets, not promises:** setup under 10 minutes; first preview within 5 minutes; weekly approval under 2 minutes; routine tasks within three clicks; 90% of beta users finish the core flow without help. Tested with non-technical owners. A repeated support question means the screen changes.

---

## 15. Super Admin

| ID | Requirement | Stage |
|---|---|---|
| ADM-1 | Separate protected area with mandatory two-step sign-in. Every action is logged. | Beta |
| ADM-2 | View and manage users, workspaces, organizations and connected accounts. Suspend and restore with a reason. | Beta |
| ADM-3 | Feature switches at platform, plan, workspace, organization and Instagram account level. An "off" at any level wins. Covers AI text, images, Reels, Stories, carousels, music, voiceover, publishing, scheduling, analytics, uploads, premium creatives and future platforms. Enforced on the server. | Beta |
| ADM-4 | Separate controls for login suspension, organization suspension, subscription suspension, disconnection, publishing pause and AI pause. | Beta |
| ADM-5 | Suspending an organization stops paid AI and publishing, keeps drafts, approvals and history, tells its admins, records who and why. Data is not deleted. Missed posts are not sent on return (D13). | Beta |
| ADM-6 | Global: maintenance mode, pause publishing, stop paid AI, choose AI providers and models, set limits. | Beta |
| ADM-7 | Edit plans, prices, limits, trials, promotional allowance, custom prices and discounts without code changes. | Beta |
| ADM-8 | Monitor users, organizations, content, AI usage and cost, publishing success, failed jobs, queue and server health, support requests. | Beta |
| ADM-9 | Profit by organization, agency, plan, AI provider and format: revenue, AI, images, video processing, storage, payment fees, shared infrastructure, contribution margin. | Launch |
| ADM-10 | No access to tokens or passwords. Private media only through a time-limited, logged support session the customer has approved. | Beta |
| ADM-11 | One-time Super Admin set-up by the person who runs the servers only (a script or the database console), never through the app. It takes the administrator's email, creates a single-use link or grants the role to an existing account, and can be run again safely. The administrator sets their own password through sign-in and must finish two-step sign-in before any admin screen or action opens. No password is stored, printed or committed. | Beta |
| ADM-12 | After set-up, more administrators are invited only from the protected Administrators page: invite with chosen permissions (customers, platform, administrators), time-limited single-use link tied to that email, revoke an invitation, suspend, restore, remove access, and change permissions. Each needs a reason, a confirmation and a recent two-step check. | Beta |
| ADM-13 | The last active administrator who can manage administrators can never be suspended, removed or reduced, by themselves or anyone else. Nobody can change their own access. The only way back is the set-up script run again on purpose with the recovery option, which is logged. | Beta |
| ADM-14 | The audit log is append-only (nobody can edit or delete a line), records who did what, to whom and why, never records links, tokens or passwords, and can be searched in the Admin area. Suspending an administrator ends their admin access on the very next request. | Beta |

---

## 16. Plans and billing

| ID | Requirement | Stage |
|---|---|---|
| PLN-1 | One subscription per workspace (owner owns one workspace; an agency owns one for all its businesses). Plan, agreed price, billing period, status, start, expiry and account slots belong to it. Supersedes the earlier one-per-organization rule (owner section 33.22). | Beta |
| PLN-2 | Starting plans (owner section 33.3, all editable in Admin, never hard-coded): EM Solo 1 account ₹999 monthly / ₹9,999 yearly; EM Agency 5 ₹3,999 / ₹39,999; Agency 10 ₹7,499 / ₹74,999; Agency 15 ₹10,499 / ₹1,04,999; Agency 20 ₹12,999 / ₹1,29,999; Enterprise custom. Extra accounts ₹899 monthly / ₹8,999 yearly, up to 3 extra on EM Solo. Replaces Starter, Growth, Professional (₹499, ₹999, ₹1,499). | Beta |
| PLN-3 | Limits: Instagram accounts, posts, Reels, Stories, AI text, AI images, storage. Features: autopilot, analytics, agency overview. | Beta |
| PLN-4 | An agreed price is kept when list prices change, unless the customer's agreement allows otherwise. | Beta |
| PLN-5 | Agency discounts: 3–5 organizations 10%, 6–10 15%, 11–20 20%, larger custom. Editable and can be switched off (D26). | Beta |
| PLN-6 | Agencies get one bill listing each organization, plan, base price, discount, extras, tax, total and renewal date. Never two charges for one organization in a period. | Launch |
| PLN-7 | Payment gateway (Razorpay or other) with verified webhooks and safe repeat handling. Not at first launch: payments are collected by hand and recorded (PLN-11). | Later |
| PLN-8 | Add-ons: extra Instagram accounts, content, AI images, premium Reels, premium video, music, voiceover, storage, future platforms. | Launch |
| PLN-9 | Never charge extra silently. No unlimited AI plan. | Beta |
| PLN-10 | Clients paying for their own organization directly. | Later |
| PLN-11 | Manual billing: an administrator assigns a plan to a workspace with billing period, list and agreed price, discount, extra account slots, start and expiry (monthly = one calendar month, yearly = twelve, end-of-month handled consistently), and records the payment received in a separate ledger (amount, method UPI, bank transfer, cash, cheque or other, reference, date, who recorded and verified it). A payment reference from a customer never activates anything by itself. | Beta |
| PLN-12 | Statuses are kept apart: subscription (awaiting payment, trial, active, renewal due, expired, paused, cancelled), user account, and Instagram account. Renewal due and expired follow from the dates, with no job needed. Renewing before expiry extends the current period. | Beta |
| PLN-13 | The plan is enforced on the server: Instagram accounts cannot exceed plan plus extra slots; with no active plan nothing is posted, no paid AI runs, and no new account connects. Drafts, media and history are kept. Posts missed while a plan was off are never sent on return; they go back to the customer (D13). | Beta |
| PLN-14 | An agreed price and the plan allowances at the time are saved with the subscription, so editing a plan later changes nothing for existing customers. | Beta |
| PLN-15 | New workspaces start a 14-day EM Solo trial. An administrator can assign, extend, pause, cancel, upgrade or downgrade, or grant a complimentary period, each with a reason, all in the audit log. | Beta |
| PLN-16 | The business owner can ask to renew, upgrade, downgrade or add an account from Settings. One open request per kind; asking changes nothing until an administrator assigns the plan and marks the request done. Invited clients cannot ask. | Beta |

---

## 17. Cost control

| ID | Requirement | Stage |
|---|---|---|
| COST-1 | One internal AI gateway for text, structured output, image understanding, image generation, usage and errors. Models are chosen in settings, never named in feature code. | Beta |
| COST-2 | Cheap model for simple tasks, better model for customer-facing writing, fallback only when justified. | Beta |
| COST-3 | Short prompts, reused brand summary, weekly batching, single-part redo, no repeated calls, limits on output, rate and retries. No always-running agents. | Beta |
| COST-4 | Every paid operation recorded: user, organization, cycle, post, operation, provider, model, tokens, images, processing time, estimated and actual cost, status, time. | Beta |
| COST-5 | Allowance reserved before the call and settled after. Parallel requests cannot exceed a limit. Retries never charge twice. A failed result returns the allowance. | Beta |
| COST-6 | Spending caps by platform, workspace and organization, daily and monthly. Warnings at 80%. | Beta |
| COST-7 | At a limit: explain, show options, keep approved posts publishing (D14). | Beta |
| COST-8 | Only paid commercial AI APIs that do not train on our customers' data. Free tiers and personal subscriptions are never used for customer data. | Beta |

---

## 18. Security and privacy

| ID | Requirement | Stage |
|---|---|---|
| SEC-1 | Isolation between organizations at three layers: server checks, database row security, and database links that refuse cross-organization references. | Beta |
| SEC-2 | Encrypted tokens, secrets only in the server environment, `.env.example` with placeholders, nothing secret in GitHub. | Beta |
| SEC-3 | OAuth state check, safe callbacks, verified webhooks, input validation, rate limits. | Beta |
| SEC-4 | Uploads checked by real content, size and dimensions, re-encoded, stored privately. | Beta |
| SEC-5 | Files, websites and AI output are untrusted. Text inside them can never change permissions, settings or approvals. | Beta |
| SEC-6 | Audit log for sensitive actions. | Beta |
| SEC-7 | Export and delete data, delete account, disconnect Instagram. | Beta |
| SEC-8 | Daily backups and a tested restore. | Beta |

---

## 19. Brand

| ID | Requirement | Stage |
|---|---|---|
| BRA-1 | Name EM Social AI, short name EM Social. No "A product by EM Space" line for now (owner decision, 30 Dec 2026). Taglines: "Your AI Social Media Manager." and "Create. Automate. Grow." | Beta |
| BRA-2 | Original logo set: horizontal, compact, icon, one-colour, light, dark, favicon, app icon, SVG and PNG. No robots, brains or Instagram lookalikes. | Beta |
| BRA-3 | Colours, fonts and voice as in `BRAND_GUIDELINES.md`. Name, logo, colours and tagline come from one config file. | Beta |
| BRA-4 | Design system: buttons, forms, navigation, cards, previews, calendar, approval controls, selectors, status, notifications, empty, error and loading states. Shared tokens for future products. | Beta |
| BRA-5 | Landing page: "Your social media. Managed by AI.", four-step explanation, "Get Started Free" and "See How It Works". For owners and agencies. Only working features are advertised. | Launch |
| BRA-6 | Trademark, domain and social handle checks before publishing the brand. | Launch |

---

## 20. Platforms, operations and governance

| ID | Requirement | Stage |
|---|---|---|
| PLT-1 | Content, connections, metrics and capabilities are stored in a platform-neutral way. | Beta |
| PLT-2 | Facebook, Google Business Profile, LinkedIn, Pinterest, cross-posting, paid ads. | Later |
| GOV-1 | Phased build with a review at each gate. See `DEVELOPMENT_ROADMAP.md`. | Beta |
| GOV-2 | A feature is complete only when tested. Mock and real integrations are always labelled. | Beta |
| GOV-3 | Versioned database migrations, meaningful commits, automated tests, setup and deployment guides, known limitations, measured costs. | Beta |

### Beta acceptance tests

The beta is accepted when all of these are demonstrated. Test methods are in `TESTING.md`.

1. Register, verify, sign in, reset password.
2. Create several businesses and switch without signing out.
3. An invited business owner sees only their own business and no prices.
4. One business cannot reach another's data, media or preferences.
5. Several Instagram accounts stay connected.
6. Profiles, audiences, instructions and preferences can be edited, and persist. Instructions can be restored to an earlier version.
7. Media can be uploaded from a phone and managed.
8. Content uses the right brand and audience, and the product looks unchanged.
9. Photos, carousels, Reels and Stories can be created, edited and published to a real account.
10. A whole week can be approved at once; one post can be rejected and revised alone.
11. Unapproved, rejected and edited-after-approval posts do not publish in approval mode.
12. Weekly media requests arrive, can be skipped, and do not block planning.
13. Agencies can review each business's week.
14. Posts publish with the browser closed and after a restart, at the chosen times.
15. No duplicate posts, including when Instagram's answer is lost.
16. Lost Instagram access pauses publishing. Pause works at once at all four levels.
17. Limits hold under simultaneous requests. Usage and cost records are accurate. Redoing one part does not consume more than that part.
18. A higher-level "off" cannot be bypassed.
19. Suspension preserves data, and missed posts are not sent on return.
20. Unavailable numbers are not shown as real.
21. Works on ordinary phones and desktop.
22. Data can be exported and deleted.
23. Errors are clear and tell the customer what to do.
24. Previously approved posts can guide new designs.

---

## 21. Where every original section went

| Original | Now |
|---|---|
| 1 Vision | §1 |
| 2 Principles | §1, UX-5, COST-1 |
| 3 Scope | All Beta items; PLT-2, ACC-10, ANA-7, FMT-9, UX-6 |
| 4 Accounts | ACC-1 to ACC-5 |
| 5 Dashboards | ACC-6, ACC-8, ACC-11, AUT-5 |
| 6 Onboarding | ONB-1 to ONB-9, MED-1 to MED-4 |
| 7 Brand intelligence | BRD-1, BRD-2, BRD-9, BRD-10 |
| 8 Natural content | NAT-1 to NAT-8, QC-1 to QC-3 |
| 9 Strategy | STR-1 to STR-5, ANA-4, ANA-5, IG-1 |
| 10 Studio | CRE-1 to CRE-6 |
| 11 Images | NAT-1 to NAT-3, COST-1 |
| 12 Basic Reels | FMT-4, FMT-5, FMT-8, FMT-9, AUD-1, AUD-5 |
| 13 Calendar | CAL-1 to CAL-3 |
| 14 Automation | AUT-1 to AUT-5, ONB-10 |
| 15 AI cost | COST-1 to COST-8 |
| 16 Instagram | IG-1 to IG-10 |
| 17 Analytics | ANA-1 to ANA-3, ANA-6 |
| 18 UI | UX-1, UX-2, UX-5, UX-6, UX-13, UX-18 |
| 19 Tech stack | `ARCHITECTURE.md`; D22 to D24 |
| 20 Database | `DATABASE_SCHEMA.md`; PLT-1 |
| 21 Security | SEC-1 to SEC-8, IG-6 |
| 22 Subscriptions | PLN-1 to PLN-3, PLN-7, PLN-11 to PLN-16 |
| 23 Admin | ADM-1, ADM-6 to ADM-8, ADM-10 to ADM-14 |
| 24 Phases | GOV-1; D20, D21 |
| 25 Acceptance | §20 acceptance tests |
| 26 Governance | GOV-2, GOV-3 |
| 27 First task | `PROJECT_STATUS.md` |
| 28.1 Weekly approval | WK-5 to WK-9; D11 |
| 28.2 Master prompt | BRD-3 to BRD-5; D9 |
| 28.3 Design chat | CRE-3, BRD-6; D18 |
| 28.4 References | BRD-7, BRD-8 |
| 28.5 Learning | BRD-9, BRD-10, WK-10 |
| 28.6 Media collection | WK-3, WK-4 |
| 28.7 Weekly workflow | WK-1 to WK-13, ACC-11 |
| 28.8 Weekly cost | WK-11, WK-13, COST-3, COST-4 |
| 28.9 Multi-platform | WK-14, PLT-1, PLT-2 |
| 28.10 Acceptance | §20 acceptance tests |
| 29.1 Journey | §1 |
| 29.2 Navigation | UX-1 |
| 29.3 Home | UX-2 |
| 29.4 Assistant | AST-1 to AST-3 |
| 29.5 Defaults | STR-5 |
| 29.6 Plain language | UX-3, UX-4 |
| 29.7 Self-service | UX-9, UX-11, UX-12, AST-4 |
| 29.8 Proactive fixes | UX-10, MED-3, COST-6, IG-6; D12 |
| 29.9 Mobile | UX-5, UX-7, MED-1 |
| 29.10 Experience | §1 |
| 29.11 Targets | §14 targets |
| 30.1 Reels | FMT-4 to FMT-7, STR-6, AUD-4; D7 |
| 30.2 Stories | FMT-3, FMT-10; D6 |
| 30.3 Carousels | FMT-2 |
| 30.4 Audio | AUD-1 to AUD-5; D8 |
| 30.5 Mix | STR-3 |
| 30.6 Repurposing | STR-6 |
| 30.7 Growth intelligence | ANA-1, ANA-4, ANA-5 |
| 30.8 Capability matrix | FMT-10, FMT-11 |
| 30.9 Simplicity | STR-5, WK-7 |
| 31.1 Super Admin | ADM-1 to ADM-14 |
| 31.2 Agency Admin | ACC-6, ACC-11 |
| 31.3 Organization Admin | ACC-7; D25 |
| 31.4 Feature control | ADM-3 |
| 31.5 Suspension | ADM-4, ADM-5; D13 |
| 31.6 Revenue model | PLN-1, PLN-3 |
| 31.7 Plans | PLN-2, PLN-4, ADM-7 |
| 31.8 Discounts | PLN-5; D26 |
| 31.9 Agency billing | PLN-6, PLN-10 |
| 31.10 Add-ons | PLN-8, PLN-9 |
| 31.11 Profitability | ADM-9 |
| 31.12 Simplicity | §1; D3 |
| 32.1 Architecture | BRA-1 |
| 32.2 Positioning | BRA-3 |
| 32.3 Logo | BRA-2 |
| 32.4 Colours | BRA-3 |
| 32.5 Type | BRA-3 |
| 32.6 Design system | BRA-4 |
| 32.7 Voice | BRA-3, UX-3 |
| 32.8 Landing page | BRA-5 |
| 32.9 Consistency | BRA-3 |
| 32.10 Deliverables | BRA-2, BRA-4, BRA-6 |

## 22. Changing this document

Propose the change, note which IDs it affects, get the owner's agreement if it affects cost, security, business operations or essential features, then update the version and this log.

| Version | Date | Change |
|---|---|---|
| 1.0 | 29 Dec 2026 | Sections 1–32 consolidated; 26 conflicts settled |
| 1.1 | 29 Dec 2026 | Owner approved. UX-6 and MED-1 clarified: web app now, phone apps later |
