# Costs

Prices checked 29 December 2026 at ₹93.6 to the dollar. Usage figures are **assumptions** until measured. Change them in `tools/cost-model.mjs` and run `npm run cost`.

## Result in one line

At the proposed limits, AI costs about ₹85 to ₹350 per business per month, and each plan keeps roughly 65–80% of its revenue before shared costs, support and marketing.

## Proposed starting limits

| | Starter ₹499 | Growth ₹999 | Professional ₹1,499 |
|---|---|---|---|
| Posts a month | 12 | 20 | 30 |
| of which Reels | 4 | 8 | 12 |
| Stories | 8 | 20 | 45 |
| Premium AI images | 5 | 15 | 40 |
| Storage | 2 GB | 5 GB | 15 GB |

### AI cost per business per month, full allowance used

| Cost | Starter | Growth | Professional |
| --- | --- | --- | --- |
| Weekly plan and report | ₹16.9 | ₹16.9 | ₹16.9 |
| Post copy | ₹13.3 | ₹22.1 | ₹33.2 |
| Story copy | ₹1.0 | ₹2.4 | ₹5.4 |
| Quality checks | ₹1.9 | ₹3.8 | ₹7.1 |
| Photo tagging | ₹2.0 | ₹3.4 | ₹5.1 |
| Rewrites on request | ₹10.6 | ₹17.7 | ₹26.5 |
| Assistant chat | ₹9.1 | ₹9.1 | ₹9.1 |
| Premium images | ₹30.7 | ₹92.0 | ₹245.3 |
| **Total AI** | **₹85** | **₹167** | **₹348** |

### Margin per business per month, price includes 18% GST

|  | Starter | Growth | Professional |
| --- | --- | --- | --- |
| Your revenue after GST | ₹423 | ₹847 | ₹1,270 |
| AI | ₹85 | ₹167 | ₹348 |
| Storage | ₹3 | ₹7 | ₹21 |
| Payment fees | ₹17 | ₹34 | ₹51 |
| **Contribution margin** | **₹318 (75%)** | **₹638 (75%)** | **₹850 (67%)** |
| Margin with 20% agency discount | ₹236 (70%) | ₹476 (70%) | ₹606 (60%) |

### Margin per business per month, price excludes 18% GST

|  | Starter | Growth | Professional |
| --- | --- | --- | --- |
| Your revenue after GST | ₹499 | ₹999 | ₹1,499 |
| AI | ₹85 | ₹167 | ₹348 |
| Storage | ₹3 | ₹7 | ₹21 |
| Payment fees | ₹20 | ₹40 | ₹61 |
| **Contribution margin** | **₹391 (78%)** | **₹784 (79%)** | **₹1,069 (71%)** |
| Margin with 20% agency discount | ₹295 (74%) | ₹593 (74%) | ₹781 (65%) |

### Fixed infrastructure and break-even

| Stage | Per month | Starter customers to cover it (GST-inclusive / exclusive price) |
| --- | --- | --- |
| Private beta (up to about 25 businesses) | $55 (₹5,148) | 17 / 14 |
| About 100 businesses | $105 (₹9,828) | 31 / 26 |
| About 500 businesses | $280 (₹26,208) | 83 / 68 |

### What if AI usage is much heavier than assumed?

Starter plan, GST-inclusive price.

| AI usage against estimate | Contribution margin |
| --- | --- |
| 1× | ₹318 (75%) |
| 2× | ₹232 (55%) |
| 3× | ₹147 (35%) |
| 5× | ₹-24 (-6%) |

### One-off and unit costs

| Item | Cost |
| --- | --- |
| Onboarding one business (profile, strategy, 3 sample posts) | ₹24 |
| One premium AI image, one attempt, no headroom | ₹3.14 |
| One post rewritten on request | ₹2.21 |

## What this tells us

1. **Text is cheap; AI images are the cost.** On Professional, images are about 70% of the AI cost. Real photos and templates protect the margin.
2. **Starter becomes loss-making at about five times the assumed AI use.** Hard limits matter more than model choice.
3. **Whether prices include GST matters more than any model choice.** On Starter it changes revenue by ₹76 a month.
4. **People cost more than servers.** Support time is not in this model. One 15-minute support call can cost more than a month's AI for that customer.

## Prices used

| Item | Price | Source |
|---|---|---|
| Gemini 3.8 Flash | $1.50 in, $7.50 out per million tokens **from 1 January 2027** (half that until 31 December) | [Google](https://aistudio.google.com/docs/pricing) |
| Gemini 3.5 Flash-Lite | $0.30 in, $2.50 out | Google, same page |
| Batch | Half price | Google, same page |
| Gemini 3.1 Flash Lite Image | $0.0336 per 1K image | Google, same page |
| Cloudflare R2 | $0.015 per GB a month, first 10 GB free, no download fee | [Cloudflare](https://developers.cloudflare.com/r2/pricing/index.md) |
| Supabase Pro | $25 a month; the free plan pauses when idle and has no backups | [Supabase](https://supabase.com/pricing), [review](https://instapods.com/blog/supabase-pricing/) |
| Render Standard, 2 GB | $25 a month; Starter 512 MB is $7 | Third-party: [Tutorsbot](https://tutorsbot.com/blog/render-pricing-2026-plans-cost) |
| Razorpay | 2% plus 0.9% for subscriptions, plus GST on the fee. Temporary offers are lower; UPI AutoPay is quoted on request | Third-party: [Scalesaathi](https://scalesaathi.in/comparisons/cashfree-vs-razorpay/) |

Email, monitoring, domain and larger database sizes are planning allowances, not quotes.

## Assumptions to measure

- Tokens per weekly plan, caption, check and chat; output counts include the model's thinking.
- 40% of posts get one rewrite; images need 1.3 attempts on average; 30 assistant messages a month.
- 50% safety margin added to all AI use.
- Customers use their full allowance. Most will use less.

Not included: salaries, support, marketing, accounting, income tax, GST credits, refunds.

## Measured so far

One 15-second Reel, 1080×1920, five photos with movement and transitions, on one processor thread in our test environment: **37.5 seconds, 558 MB memory, 11.7 MB file.** This rules out the 512 MB server. Repeat on Render with `phase0/reel-benchmark.sh`.

## Free and paid

| Free | Paid |
|---|---|
| Local development, GitHub, Supabase free plan for development, R2 first 10 GB, Meta API, fonts, FFmpeg, Sharp | Hosting that stays on, Supabase Pro for backups, AI for customer data, domain, payment fees, trademark filing, legal review |

Google's free AI tier uses submitted content to improve its products, so it is only for made-up test data (COST-8).
