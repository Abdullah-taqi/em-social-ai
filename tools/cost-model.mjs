// EM Social AI cost-per-customer model. Run: node tools/cost-model.mjs
// PRICES are published list prices (checked 29 Dec 2026). USAGE figures are ASSUMPTIONS until Phase 0/beta measures them.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const FX = 93.6;                       // INR per USD, 29 Dec 2026
const GST = 0.18;
const PRICE = {                        // USD per 1M tokens
  lite:  { in: 0.30, out: 2.50 },      // Gemini 3.5 Flash-Lite
  main:  { in: 1.50, out: 7.50 },      // Gemini 3.8 Flash from 1 Jan 2027 (0.75/3.75 until 31 Dec 2026)
  batch: 0.5,                          // batch discount
  image: 0.0336,                       // Gemini 3.1 Flash Lite Image, 1K
  storageGb: 0.015,                    // Cloudflare R2, per GB-month
};
const PAY = { razorpay: 0.02, subscription: 0.009 };   // each + GST; subscription add-on listed at 0.9%
const SAFETY = 1.5;                    // 50% headroom on all AI usage
const WEEKS = 4.33;
// Proposed starting limits (configurable in the plans table, not in code)
export const PLANS = {
  Starter:      { price: 499,  posts: 12, reels: 4,  stories: 8,  images: 5,  gb: 2 },
  Growth:       { price: 999,  posts: 20, reels: 8,  stories: 20, images: 15, gb: 5 },
  Professional: { price: 1499, posts: 30, reels: 12, stories: 45, images: 40, gb: 15 },
}; // "posts" includes the Reels
const call = (m, i, o, batch = false) => (i * PRICE[m].in + o * PRICE[m].out) / 1e6 * (batch ? PRICE.batch : 1);
export function aiCost(p, share = 1) {   // share = fraction of allowance used
  const n = p.posts * share, s = p.stories * share;
  const c = {
    'Weekly plan and report': WEEKS * (call('main', 8000, 4000, true) + call('main', 4000, 1000, true)),
    'Post copy':     n * call('main', 3000, 1500, true),
    'Story copy':    s * call('lite', 1500, 500, true),
    'Quality checks': (n + s) * call('lite', 2000, 300, true),
    'Photo tagging': n * call('lite', 1500, 300),
    'Rewrites on request': 0.4 * n * call('main', 3000, 1500),
    'Assistant chat': 30 * share * call('lite', 3000, 500),
    'Premium images': p.images * share * PRICE.image * 1.3,   // 30% retries
  };
  for (const k in c) c[k] *= SAFETY * FX;
  return c;
}
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
export function customer(p, { gstInclusive, discount = 0, share = 1 }) {
  const list = p.price * (1 - discount);
  const net = gstInclusive ? list / (1 + GST) : list;
  const charged = gstInclusive ? list : list * (1 + GST);
  const pay = charged * (PAY.razorpay + PAY.subscription) * (1 + GST);
  const ai = sum(aiCost(p, share)), storage = p.gb * PRICE.storageGb * FX;
  return { net, ai, storage, pay, variable: ai + storage + pay, margin: net - ai - storage - pay };
}
// Fixed monthly infrastructure. Items marked * are planning assumptions, not quoted prices.
export const FIXED = {
  'Private beta (up to about 25 businesses)': { 'Render Standard 2 GB (app and worker together)': 25, 'Supabase Pro': 25, 'Domain, email, other*': 5 },
  'About 100 businesses': { 'Render web Standard': 25, 'Render worker Standard': 25, 'Supabase Pro': 25, 'Email, monitoring, domain*': 30 },
  'About 500 businesses': { 'Render web Standard x2': 50, 'Render worker Pro': 85, 'Supabase Pro, larger compute*': 85, 'Email, monitoring, domain*': 60 },
};
const r = n => '₹' + Math.round(n).toLocaleString('en-IN'), pc = n => Math.round(n * 100) + '%';
export function report() {
  const L = [], row = (...a) => L.push('| ' + a.join(' | ') + ' |'), head = (...a) => { row(...a); row(...a.map(() => '---')); };
  const P = Object.entries(PLANS);
  L.push('### AI cost per business per month, full allowance used', '');
  head('Cost', ...P.map(([k]) => k));
  const costs = P.map(([, p]) => aiCost(p));
  for (const k of Object.keys(costs[0])) row(k, ...costs.map(c => '₹' + c[k].toFixed(1)));
  row('**Total AI**', ...costs.map(c => '**' + r(sum(c)) + '**'));
  for (const inc of [true, false]) {
    L.push('', `### Margin per business per month, price ${inc ? 'includes' : 'excludes'} 18% GST`, '');
    head('', ...P.map(([k]) => k));
    const c = P.map(([, p]) => customer(p, { gstInclusive: inc }));
    row('Your revenue after GST', ...c.map(x => r(x.net)));
    row('AI', ...c.map(x => r(x.ai))); row('Storage', ...c.map(x => r(x.storage))); row('Payment fees', ...c.map(x => r(x.pay)));
    row('**Contribution margin**', ...c.map(x => `**${r(x.margin)} (${pc(x.margin / x.net)})**`));
    const d = P.map(([, p]) => customer(p, { gstInclusive: inc, discount: 0.2 }));
    row('Margin with 20% agency discount', ...d.map(x => `${r(x.margin)} (${pc(x.margin / x.net)})`));
  }
  L.push('', '### Fixed infrastructure and break-even', '');
  head('Stage', 'Per month', 'Starter customers to cover it (GST-inclusive / exclusive price)');
  for (const [k, v] of Object.entries(FIXED)) {
    const f = sum(v) * FX, be = i => Math.ceil(f / customer(PLANS.Starter, { gstInclusive: i }).margin);
    row(k, `$${sum(v)} (${r(f)})`, `${be(true)} / ${be(false)}`);
  }
  L.push('', '### What if AI usage is much heavier than assumed?', '', 'Starter plan, GST-inclusive price.', '');
  head('AI usage against estimate', 'Contribution margin');
  for (const m of [1, 2, 3, 5]) { const c = customer(PLANS.Starter, { gstInclusive: true }); const x = c.margin - c.ai * (m - 1); row(m + '×', `${r(x)} (${pc(x / c.net)})`); }
  const one = SAFETY * FX;
  L.push('', '### One-off and unit costs', '');
  head('Item', 'Cost');
  row('Onboarding one business (profile, strategy, 3 sample posts)', r(call('main', 40000, 15000) * one));
  row('One premium AI image, one attempt, no headroom', '₹' + (PRICE.image * FX).toFixed(2));
  row('One post rewritten on request', '₹' + (call('main', 3000, 1500) * one).toFixed(2));
  return L.join('\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const t = report(); console.log(t); if (process.argv[2]) writeFileSync(process.argv[2], t); }
