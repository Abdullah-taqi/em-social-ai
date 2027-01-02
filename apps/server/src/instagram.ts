// Connecting a business's Instagram account (IG-4), keeping access safe (IG-5) and losing it gracefully (IG-6).
// Uses Meta's sign-in with the login configuration proven in Phase 0. Tokens are encrypted and never sent to the browser.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { Problem } from './app.ts'; import type { CallbackHandler } from './callbacks.ts'; import type { Config } from './config.ts'; import type { Db } from './db.ts';
import { configFromEnv, makeClient } from './meta.mjs'; import { keyRingFromEnv, sealToken } from './tokens.ts';

const REQUIRED = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'];
const META = ['META_APP_ID', 'META_APP_SECRET', 'META_LOGIN_CONFIG_ID', 'META_REDIRECT_URI', 'META_GRAPH_VERSION'];
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const page = (m: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EM Social AI</title><body style="font-family:system-ui,sans-serif;max-width:34rem;margin:2rem auto;padding:0 1rem;line-height:1.5"><p>${m}</p>`;
export const instagramReady = (env: Record<string, string | undefined>) => META.every(k => env[k]?.trim()) && !!keyRingFromEnv(env);

export async function instagramRoutes(app: FastifyInstance, cfg: Config, db: Db, env: Record<string, string | undefined>, fetchImpl: typeof fetch, callbacks: CallbackHandler[], authed: (s: FastifyInstance) => void) {
  const haveMeta = META.every(k => env[k]?.trim()), ring = keyRingFromEnv(env);
  const ig = haveMeta ? makeClient(configFromEnv(env), { fetchImpl }) : null;
  if (haveMeta && !ring) console.log('Instagram connect is OFF (TOKEN_ENCRYPTION_KEY is missing or shorter than 32 characters).');
  const back = (org: string, result: string, from = 'settings') => `${cfg.appUrl}/b/${org}/${from === 'setup' ? 'setup?step=4&' : 'settings?'}instagram=${result}`;

  // The one callback address Meta sends people back to. Ours first; anything else goes to the other handlers (Phase 0 check page).
  const mine: CallbackHandler = async (r, reply) => {
    const q = r.query as Record<string, string | undefined>; if (!q.state || !ig || !ring) return false;
    const [a] = await db.asService(x => x<{ organization_id: string; expires_at: string; return_to: string }>('delete from private.connect_attempts where state_hash = $1 returning organization_id, expires_at, return_to', [hash(q.state!)]));   // single use
    if (!a) return false;
    const org = a.organization_id, to = (result: string) => reply.redirect(back(org, result, a.return_to));
    if (new Date(a.expires_at) < new Date()) { to('expired'); return true; }
    if (!q.code) { to('cancelled'); return true; }
    try {
      const { access_token: t, expires_in } = await ig.exchangeCode(q.code), granted: string[] = await ig.permissions(t);
      if (REQUIRED.some(p => !granted.includes(p))) { to('permissions'); return true; }
      const accounts: { id: string; username: string }[] = await ig.accounts(t); if (!accounts.length) { to('none'); return true; }
      const { client_business_id } = await ig.businessId(t), id = randomUUID(), sealed = sealToken(t, id, ring);
      const result = await db.asService(async x => {
        const owned = await x<{ id: string; organization_id: string; external_id: string }>(`select id, organization_id, external_id from social_accounts where platform = 'instagram' and status <> 'disconnected' and external_id = any($1)`, [accounts.map(i => i.id)]);
        // Meta may hand over every account the person ever shared with the app. Accounts that belong to another business are left where they are, never moved;
        // only the rest are connected here. If nothing is left, say so.
        const mine = accounts.filter(i => !owned.some(o => o.external_id === i.id && o.organization_id !== org));
        if (!mine.length) return 'taken';
        await x(`insert into social_connections(id, organization_id, external_business_id, permissions, token_expires_at, last_checked_at) values ($1, $2, $3, $4, $5, now())`,
          [id, org, client_business_id ?? null, granted, Number.isFinite(Number(expires_in)) && Number(expires_in) > 0 ? new Date(Date.now() + Number(expires_in) * 1000) : null]);
        await x('insert into private.connection_credentials(connection_id, ciphertext, nonce, key_version) values ($1, $2, $3, $4)', [id, sealed.ciphertext, sealed.nonce, sealed.key_version]);
        for (const a of mine) {
          const have = owned.find(o => o.external_id === a.id);
          if (have) await x(`update social_accounts set connection_id = $2, status = 'connected', username = $3 where id = $1`, [have.id, id, a.username]);
          else await x('insert into social_accounts(organization_id, connection_id, external_id, username) values ($1, $2, $3, $4)', [org, id, a.id, a.username]);
        }
        await x('delete from social_connections where organization_id = $1 and id not in (select connection_id from social_accounts where organization_id = $1)', [org]);   // old, unused authorisations go
        return 'connected';
      });
      to(result);
    } catch (e: any) { r.log.warn({ code: e.code, subcode: e.subcode }, 'Instagram connect failed'); to('problem'); }
    return true;
  };
  if (haveMeta) {
    const path = new URL(env.META_REDIRECT_URI!).pathname;
    app.get(path, { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (r, reply) => {
      for (const h of [mine, ...callbacks]) if (await h(r, reply)) return reply;
      return reply.status(400).type('text/html').send(page('This link is not active. Please start again from the app.'));
    });
  }

  await app.register(async s => {
    authed(s);
    const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, r.method === 'GET');
    const gone = () => new Problem(404, 'We could not find that, or you do not have access to it.');
    s.get('/api/businesses/:id/instagram', async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params);
      return user(r, async q => { if (!(await q('select 1 from organizations where id = $1', [id])).length) throw gone();
        const accounts = await q(`select a.id, a.username, a.status, a.publishing_paused, c.status as connection_status from social_accounts a join social_connections c on c.id = a.connection_id where a.organization_id = $1 and a.status <> 'disconnected' order by a.created_at`, [id]);
        return { available: instagramReady(env), accounts }; }); });
    s.post('/api/businesses/:id/instagram/connect', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params), from = z.object({ from: z.enum(['settings', 'setup']).default('settings') }).parse(r.body ?? {}).from;
      if (!ig || !ring) throw new Problem(503, 'Connecting Instagram is not switched on yet. Please try again later.');
      await user(r, async q => { const [o] = await q(`select status, is_demo from organizations where id = $1`, [id]); if (!o) throw gone(); if (o.is_demo) throw new Problem(403, 'This is a sample business, so it cannot connect a real Instagram account. Create your own business to connect Instagram.'); if (o.status !== 'active') throw new Problem(403, 'This business is on hold, so it cannot connect Instagram right now.'); });
      const state = randomBytes(24).toString('base64url');
      await db.asService(async x => { await x('delete from private.connect_attempts where expires_at < now()'); await x(`insert into private.connect_attempts(state_hash, organization_id, user_id, expires_at, return_to) values ($1, $2, $3, now() + interval '10 minutes', $4)`, [hash(state), id, r.session.userId, from]); });
      return { url: ig.loginUrl(state) }; });
    s.post('/api/instagram/accounts/:id/disconnect', async r => { const { id } = z.object({ id: z.uuid() }).parse(r.params);
      await user(r, async q => { if (!(await q('select 1 from social_accounts where id = $1', [id])).length) throw gone(); });
      await db.asService(async x => { const [a] = await x<{ organization_id: string; connection_id: string }>(`update social_accounts set status = 'disconnected' where id = $1 and status <> 'disconnected' returning organization_id, connection_id`, [id]);
        if (a) { await x(`update content_items set status = 'needs_review', approved_version = null, attention_reason = 'account_disconnected' where social_account_id = $1 and status in ('scheduled','approved')`, [id]);
          await x('delete from social_connections where id = $1 and not exists (select 1 from social_accounts where connection_id = $1 and status <> $2)', [a.connection_id, 'disconnected']); } });
      return { disconnected: true }; });
  });
}
