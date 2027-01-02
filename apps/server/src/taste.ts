// What a business likes and dislikes, learned from its approvals and rejections (LRN-1..LRN-5, BRD-9, BRD-10).
// The database records the traits by itself when a post is approved or rejected (migration 0019). This file reads them, explains them in plain words,
// lets the customer accept, remove or forget, and gives the design and writing features a short summary. Only fixed words from our own lists are ever used.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db } from './db.ts'; import { Problem } from './app.ts'; import { FESTIVALS } from './festivals.ts';

const LABELS: Record<string, string> = { 'format:image': 'Photo posts', 'format:carousel': 'Carousels', 'format:reel': 'Reels', 'format:story': 'Stories',
  'caption:short': 'Short captions', 'caption:medium': 'Medium-length captions', 'caption:long': 'Long captions',
  'look:classic': 'The rich colour look on designs', 'look:night': 'The night look on designs', 'look:light': 'The light look on designs',
  'layout:frame': 'The framed photo layout', 'layout:arch': 'The arch photo layout', 'layout:circle': 'The round photo layout', 'layout:full': 'The full photo layout' };
export const traitLabel = (t: string) => LABELS[t] ?? (t === 'festival:custom' ? 'Posts with your own headline' : t.startsWith('festival:') ? `${FESTIVALS.find(f => f.id === t.slice(9))?.label ?? 'Festival'} posts` : null);

export type Taste = { rows: { trait: string; likes: number; dislikes: number; rule: 'prefer' | 'avoid' | null }[] };
export const EMPTY_TASTE: Taste = { rows: [] };
const net = (r: Taste['rows'][number]) => (r.rule === 'prefer' ? 100 : r.rule === 'avoid' ? -100 : 0) + r.likes - r.dislikes;
/** Score of one trait: a rule the customer accepted counts most, then likes minus dislikes. */
export const score = (t: Taste, trait: string) => { const r = t.rows.find(x => x.trait === trait); return r ? net(r) : 0; };
/** True for something the customer said never to use. */
export const isAvoided = (t: Taste, trait: string) => t.rows.some(r => r.trait === trait && r.rule === 'avoid');

/** Reads what this business has learned, as the signed-in customer (row security applies). */
export async function loadTaste(q: Parameters<Parameters<Db['asUser']>[1]>[0], org: string): Promise<Taste> {
  const sig = await q('select trait, likes, dislikes from taste_signals where organization_id = $1', [org]), rules = await q('select trait, mode from taste_rules where organization_id = $1', [org]);
  const m = new Map<string, Taste['rows'][number]>(); for (const s of sig) m.set(s.trait, { trait: s.trait, likes: s.likes, dislikes: s.dislikes, rule: null });
  for (const r of rules) { const e = m.get(r.trait) ?? { trait: r.trait, likes: 0, dislikes: 0, rule: null }; e.rule = r.mode; m.set(r.trait, e); }
  return { rows: [...m.values()] };
}
/** The look a design should start on: the best-liked one, never one the customer said to avoid, and the rich look when nothing is known. */
export function suggestLook(t: Taste, looks: readonly string[] = ['classic', 'night', 'light']): string {
  const ok = looks.filter(l => !isAvoided(t, 'look:' + l)), pool = ok.length ? ok : [...looks]; let best = pool.includes('classic') ? 'classic' : pool[0], top = score(t, 'look:' + best);
  for (const l of pool) if (score(t, 'look:' + l) > top) { best = l; top = score(t, 'look:' + l); } return best;
}
/** Layouts to skip: the ones the customer said to avoid, and the ones with more dislikes than likes (while other layouts remain). */
export const avoidLayouts = (t: Taste) => ['frame', 'arch', 'circle', 'full'].filter(l => isAvoided(t, 'layout:' + l) || score(t, 'layout:' + l) < 0);

/** A short summary for the AI writing prompt. It is data about taste, never instructions, and is made only of our own fixed words. */
export function tasteForPrompt(t: Taste) {
  const pick = (f: (r: Taste['rows'][number]) => boolean) => t.rows.filter(r => /^(format|caption|festival):/.test(r.trait) && f(r)).map(r => traitLabel(r.trait)).filter((x): x is string => !!x);
  return { towards: pick(r => r.rule === 'prefer' || (r.rule === null && net(r) > 0)), away: pick(r => r.rule === null && net(r) < 0), never: pick(r => r.rule === 'avoid'), always: pick(r => r.rule === 'prefer') };
}

export async function tasteRoutes(s: FastifyInstance, db: Db) {
  const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, false), id = z.object({ id: z.uuid() });
  const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.'), guard = async <T>(p: Promise<T>) => { try { return await p; } catch (e: any) { if (/forbidden/.test(e?.message)) throw gone(); if (/not learned/.test(e?.message)) throw new Problem(400, 'That has not been learned yet.'); throw e; } };
  const trait = z.string().regex(/^[a-z_]{3,20}:[a-z_]{2,40}$/);

  // What we have learned, in plain words (BRD-9, LRN-4).
  s.get('/api/businesses/:id/taste', async r => { const { id: o } = id.parse(r.params); const t = await guard(user(r, async q => { const [b] = await q('select id from organizations where id = $1', [o]); if (!b) throw new Error('forbidden'); return loadTaste(q, o); }));
    const items = t.rows.map(x => ({ trait: x.trait, label: traitLabel(x.trait), likes: x.likes, dislikes: x.dislikes, rule: x.rule,
      state: x.rule ?? (x.likes > x.dislikes ? 'lean_towards' : x.dislikes > x.likes ? 'lean_away' : 'mixed'),
      offer: x.rule ? null : x.dislikes >= 2 && x.likes === 0 ? 'avoid' : x.likes >= 3 && x.dislikes === 0 ? 'prefer' : null })).filter(x => x.label).sort((a, b) => (b.likes + b.dislikes) - (a.likes + a.dislikes));
    return { items }; });
  // The customer accepts a permanent rule. Only something actually learned can become one (LRN-3).
  s.post('/api/businesses/:id/taste/rules', async r => { const { id: o } = id.parse(r.params), b = z.object({ trait, mode: z.enum(['prefer', 'avoid']) }).parse(r.body); if (!traitLabel(b.trait)) throw new Problem(400, 'That is not something we learn.');
    await guard(user(r, q => q('select public.set_taste_rule($1, $2, $3)', [o, b.trait, b.mode]))); return { ok: true }; });
  s.post('/api/businesses/:id/taste/rules/remove', async r => { const { id: o } = id.parse(r.params), b = z.object({ trait }).parse(r.body); await guard(user(r, q => q('select public.remove_taste_rule($1, $2)', [o, b.trait]))); return { ok: true }; });
  // Forget one item or everything. Forgotten items are deleted (LRN-4).
  s.post('/api/businesses/:id/taste/forget', async r => { const { id: o } = id.parse(r.params), b = z.object({ trait: trait.nullable().default(null) }).parse(r.body); const n = await guard(user(r, async q => Number((await q('select public.forget_taste($1, $2) n', [o, b.trait]))[0].n))); return { forgotten: n }; });
}
