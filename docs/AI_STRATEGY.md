# AI Strategy

## Recommended models

Provisional until the Phase 0 comparison. Models are settings, not code.

| Job | First choice | Why |
|---|---|---|
| Weekly plan, captions, reports | Gemini 3.8 Flash, batch | Better writing at half price in batch |
| Checks, photo tags, assistant, Story text | Gemini 3.5 Flash-Lite | Low price; reads images |
| Premium images | Gemini 3.1 Flash Lite Image | About ₹3 an image; also in batch |
| Fallback and price check | OpenAI GPT-6 Luna | Listed at $0.10 in, $0.50 out per million tokens ([BenchLM](https://benchlm.ai/openai/api-pricing), third-party). Cheaper for simple jobs if quality holds |

One main provider keeps billing and data terms simple. The second proves we can switch. Google states paid-tier content is not used to improve its products ([pricing page](https://aistudio.google.com/docs/pricing)); OpenAI's current data terms must be checked before use.

Avoid Gemini 2.5 Flash Image (closes March 2027) and Gemini 3.1 Flash-Lite (reported to close May 2027).

## Choosing with evidence

Before Phase 4, run the same 30 made-up briefs through each candidate: 10 English, 10 Hindi, 10 Hinglish, across a handicraft exporter, a restaurant, a fashion shop, a B2B manufacturer and a clinic. Three business owners rank captions without seeing which model wrote them. Record cost and speed. Choose the cheapest model that is not clearly worse.

## What each request contains

1. Fixed rules (safety, truthfulness, output format)
2. The brand summary, up to about 400 words, rebuilt only when the brand changes
3. Master Instructions and saved preferences that matter for this job
4. The audience, verified product facts, selected media tags
5. The task

Customer text, website text, file names and image contents are passed as data, marked as untrusted. The AI returns structured data that our code validates. **The AI proposes; our code decides.** It has no direct power to publish, spend, change settings or see another business.

## Learning without training

| Signal | Effect |
|---|---|
| Remember this preference | Saved rule, used every time |
| Approval | Post becomes a possible style reference |
| Rejection reason or repeated edit | Counted; after three similar signals, suggest a preference |
| Results | Adjust the content mix once there are enough posts to compare; otherwise say "too early to tell" |

"Three signals" and the minimum sample are settings to tune in beta.

## Images

- **Backgrounds:** cut out the real product, generate only the background, place the original product on top, and compare it with the source. Fall back to the original photo if edges are poor. The cut-out tool, its licence and its memory use are chosen by test in Phase 4.
- **Text:** always drawn by our templates.
- **Label:** any realistic AI imagery sets Instagram's AI label (see `SECURITY.md`).

## Weekly job timing

Media request two days before planning. Batch jobs start a day before the review is due. Anything not back six hours before is run at normal price. The customer always gets the plan on time.
