// PHASE 0 ONLY. An Instagram connection check for the owner. Remove when Phase 0 has passed.
// Switched off unless PHASE0_KEY and the META_* settings are all present.
// Connecting only reads. The one write per connection is a plain test post the owner chooses (Story, feed photo,
// two-picture carousel, or a 5-second Reel), sent once, only after the connection, the key again and the word POST.
// Test posts are labelled as tests and are deleted by hand. The token lives in server memory for 10 minutes
// for that one step, is never saved, and is never shown.
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import type { Db } from './db.ts'; import { configFromEnv, makeClient } from './meta.mjs'; import type { CallbackHandler } from './callbacks.ts';

const asset = (n: string) => readFileSync(new URL('../assets/' + n, import.meta.url));
const ASSETS: Record<string, { type: string; data: Buffer }> = {
  'test-story.jpg': { type: 'image/jpeg', data: asset('phase0-test-story.jpg') },
  'test-feed-1.jpg': { type: 'image/jpeg', data: asset('phase0-test-feed-1.jpg') },
  'test-feed-2.jpg': { type: 'image/jpeg', data: asset('phase0-test-feed-2.jpg') },
  'test-reel.mp4': { type: 'video/mp4', data: asset('phase0-test-reel.mp4') },
};
// Optional long-term check (test 4): one token kept encrypted in the database so it can be tried again on later days.
export type SavedToken = { ciphertext: string; account_id: string; username: string; expires_in: number | null; saved_at: Date | string };
export type TokenStore = { save(r: Omit<SavedToken, 'saved_at'>): Promise<void>; load(): Promise<SavedToken | null> };
export const dbTokenStore = (db: Db): TokenStore => ({
  save: r => db.asService(q => q(`insert into phase0_token(id, account_id, username, ciphertext, expires_in, saved_at) values (1, $1, $2, $3, $4, now())
    on conflict (id) do update set account_id = $1, username = $2, ciphertext = $3, expires_in = $4, saved_at = now()`, [r.account_id, r.username, r.ciphertext, r.expires_in])).then(() => {}),
  load: () => db.asService(q => q<SavedToken>('select ciphertext, account_id, username, expires_in, saved_at from phase0_token where id = 1')).then(r => r[0] ?? null),
});
const cryptoKey = (k: string) => Buffer.from(hkdfSync('sha256', k, 'em-social-ai-phase0', 'token-encryption', 32));
export const seal = (token: string, k: string) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', cryptoKey(k), iv); const e = Buffer.concat([c.update(token, 'utf8'), c.final()]); return [iv, c.getAuthTag(), e].map(b => b.toString('base64')).join('.'); };
export const unseal = (blob: string, k: string) => { const [iv, tag, e] = blob.split('.').map(x => Buffer.from(x, 'base64')); const d = createDecipheriv('aes-256-gcm', cryptoKey(k), iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString('utf8'); };
const ago = (d: Date | string) => { const m = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000)); return m < 120 ? `${m} minutes` : m < 2880 ? `${Math.floor(m / 60)} hours` : `${Math.floor(m / 1440)} days`; };
const KINDS: Record<string, string> = { story: 'Story (gone after 24 hours)', photo: 'feed photo', carousel: 'carousel of 2 pictures', reel: 'Reel (5 seconds)' };
const CAPTION = 'Test post for our app check. Please ignore. It will be deleted.';

const REQUIRED = ['PHASE0_KEY', 'META_APP_ID', 'META_APP_SECRET', 'META_LOGIN_CONFIG_ID', 'META_REDIRECT_URI', 'META_GRAPH_VERSION'];
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const sha = (s: string) => createHash('sha256').update(s).digest();
const page = (body: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Instagram check</title>
<body style="font-family:system-ui,sans-serif;max-width:34rem;margin:1.5rem auto;padding:0 1rem;line-height:1.5">${body}</body>`;

export async function phase0Routes(app: FastifyInstance, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch, sleep?: (ms: number) => Promise<void>, store?: TokenStore, callbacks?: CallbackHandler[]) {
  const missing = REQUIRED.filter(k => !env[k]?.trim());
  const why = missing.length ? `missing or empty: ${missing.join(', ')}` : env.PHASE0_KEY!.length < 24 ? `PHASE0_KEY is ${env.PHASE0_KEY!.length} characters; it needs 24 or more` : '';
  if (why && missing.length < REQUIRED.length) console.log(`Phase 0 check page is OFF (${why}).`);   // names and lengths only, never values
  if (why) return false;
  const ig = makeClient(configFromEnv(env), { fetchImpl, ...(sleep && { sleep }) });
  const url = (n: string) => new URL('/phase0/' + n, env.META_REDIRECT_URI).toString();
  const keyOk = (k: unknown) => timingSafeEqual(sha(String(k ?? '')), sha(env.PHASE0_KEY!));
  const sessions = new Map<string, { token: string; account: string; username: string; expires_in?: number; expires: number }>();   // memory only, 10 minutes, one use
  const callbackPath = new URL(env.META_REDIRECT_URI!).pathname;
  let pending: { state: string; expires: number } | null = null;   // one connection attempt at a time
  const limit = { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } };

  await app.register(async s => {
    s.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_r, body, done) => done(null, Object.fromEntries(new URLSearchParams(body as string))));
    s.get('/phase0', limit, async (_r, reply) => reply.type('text/html').send(page(`<h1>Instagram connection check</h1>
      <p>Read-only. This page cannot post anything.</p>
      <form method="post" action="/phase0/start"><label>Test key<br><input name="key" type="password" autocomplete="off" required style="width:100%;padding:.6rem;font-size:1rem"></label>
      <p><button style="padding:.7rem 1.2rem;font-size:1rem">Start</button></p></form>${store ? '<hr><p><a href="/phase0/check">Check the saved token</a> (read only, for the long-term test)</p>' : ''}`)));
    s.post('/phase0/start', limit, async (r, reply) => {
      const key = String((r.body as any)?.key ?? '');
      if (!keyOk(key)) return reply.status(403).type('text/html').send(page('<p>That key is not right.</p><p><a href="/phase0">Try again</a></p>'));
      const state = ig.newState(); pending = { state, expires: Date.now() + 10 * 60_000 };
      return reply.type('text/html').send(page(`<h1>Ready</h1><p>Next, Instagram will ask you to sign in and allow the connection. Sign in as the test account.</p>
        <p><a href="${esc(ig.loginUrl(state))}" style="display:inline-block;padding:.7rem 1.2rem;background:#111;color:#fff;border-radius:.4rem;text-decoration:none">Continue to Instagram</a></p>
        <p>This link works once and for 10 minutes.</p>`));
    });
    for (const [name, a] of Object.entries(ASSETS)) s.get('/phase0/' + name, limit, async (_r, reply) => reply.type(a.type).header('cache-control', 'no-store').send(a.data));   // Instagram fetches these
    s.post('/phase0/post', limit, async (r, reply) => {
      const b = (r.body ?? {}) as Record<string, string>, sess = sessions.get(String(b.sid ?? '')), kind = String(b.kind ?? '');
      const stop = (code: number, m: string) => reply.status(code).type('text/html').send(page(`<h1>Not posted</h1><p>${esc(m)}</p><p>Nothing was sent to Instagram.</p>`));
      if (!keyOk(b.key)) return stop(403, 'That key is not right.');
      if (!(kind in KINDS)) return stop(400, 'Choose what to post.');
      if (b.confirm !== 'POST') return stop(400, 'You need to type POST in capital letters to confirm.');
      if (!sess || sess.expires < Date.now()) { sessions.delete(String(b.sid ?? '')); return stop(400, 'This button is no longer active. Connect again from the check page.'); }
      sessions.delete(b.sid);   // one use, and never resent: removed before anything is sent
      const what = KINDS[kind].split(' (')[0];
      try {
        let container: string, wait = { tries: 10, everyMs: 3000 };
        if (kind === 'story') container = await ig.createContainer(sess.account, { media_type: 'STORIES', image_url: url('test-story.jpg') }, sess.token);
        else if (kind === 'photo') container = await ig.createContainer(sess.account, { image_url: url('test-feed-1.jpg'), caption: CAPTION }, sess.token);
        else if (kind === 'carousel') {
          const kids: string[] = [];
          for (const n of ['test-feed-1.jpg', 'test-feed-2.jpg']) kids.push(await ig.createContainer(sess.account, { image_url: url(n), is_carousel_item: true }, sess.token));
          container = await ig.createContainer(sess.account, { media_type: 'CAROUSEL', children: kids, caption: CAPTION }, sess.token);
        } else { container = await ig.createContainer(sess.account, { media_type: 'REELS', video_url: url('test-reel.mp4'), caption: CAPTION }, sess.token); wait = { tries: 20, everyMs: 3000 }; }
        await ig.waitUntilReady(container, sess.token, wait);
        const res = await ig.publishOnce(sess.account, container, sess.token);
        if (res.state === 'succeeded') return reply.type('text/html').send(page(`<h1>${esc(what)} posted</h1><p>It is on <b>@${esc(sess.username)}</b> now. ${kind === 'story' ? 'It disappears after 24 hours.' : 'Please delete it by hand in the Instagram app.'}</p><p>Post ID: ${esc(res.postId ?? 'confirmed from status; not returned')}</p>${res.note ? `<p>${esc(res.note)}</p>` : ''}`));
        if (res.state === 'failed') return reply.status(502).type('text/html').send(page(`<h1>Not posted</h1><p>Instagram said: ${esc(res.error)}${res.code ? ` (code ${esc(res.code)})` : ''}</p><p>Nothing was posted.</p>`));
        return reply.status(202).type('text/html').send(page(`<h1>Result unknown</h1><p>Instagram did not give a clear answer. <b>Do not press the button again.</b> Look at @${esc(sess.username)} to see whether it appeared, and tell Claude.</p>`));
      } catch (e: any) { return reply.status(502).type('text/html').send(page(`<h1>Not posted</h1><p>Meta said: ${esc(e.message)}${e.code ? ` (code ${esc(e.code)})` : ''}</p><p>${e.uncertain ? 'The answer was unclear. <b>Do not retry.</b> Check the account, then tell Claude.' : 'Nothing was posted, or a half-made post that Instagram discards by itself.'}</p>`)); }
    });
    if (store) {
      s.post('/phase0/save', limit, async (r, reply) => {
        const b = (r.body ?? {}) as Record<string, string>, sess = sessions.get(String(b.sid ?? ''));
        const stop = (code: number, m: string) => reply.status(code).type('text/html').send(page(`<h1>Not saved</h1><p>${esc(m)}</p>`));
        if (!keyOk(b.key)) return stop(403, 'That key is not right.');
        if (b.confirm !== 'SAVE') return stop(400, 'You need to type SAVE in capital letters to confirm.');
        if (!sess || sess.expires < Date.now()) return stop(400, 'This button is no longer active. Connect again from the check page.');
        try { await store.save({ ciphertext: seal(sess.token, env.PHASE0_KEY!), account_id: sess.account, username: sess.username, expires_in: sess.expires_in ?? null }); }
        catch (e: any) { return stop(500, 'The token could not be saved. Nothing was kept.'); }
        return reply.type('text/html').send(page(`<h1>Token saved</h1><p>Saved, encrypted, for <b>@${esc(sess.username)}</b>. It is never shown. To test it later, open <a href="/phase0/check">the saved-token check</a>. Do it again tomorrow and in 7 days.</p>`));
      });
      s.get('/phase0/check', limit, async (_r, reply) => reply.type('text/html').send(page(`<h1>Check the saved token</h1><p>Read only. Posts nothing.</p>
        <form method="post" action="/phase0/check"><label>Test key<br><input name="key" type="password" autocomplete="off" required style="width:100%;padding:.6rem;font-size:1rem"></label>
        <p><button style="padding:.7rem 1.2rem;font-size:1rem">Check now</button></p></form>`)));
      s.post('/phase0/check', limit, async (r, reply) => {
        if (!keyOk((r.body as any)?.key)) return reply.status(403).type('text/html').send(page('<p>That key is not right.</p><p><a href="/phase0/check">Try again</a></p>'));
        const row = await store.load();
        if (!row) return reply.type('text/html').send(page('<h1>Nothing saved</h1><p>No token has been saved yet. Connect from the check page and use the save button.</p>'));
        const age = ago(row.saved_at), life = row.expires_in == null ? 'not reported' : `${row.expires_in} seconds`;
        try {
          const t = unseal(row.ciphertext, env.PHASE0_KEY!);
          const permissions: string[] = await ig.permissions(t), accounts: { id: string; username: string }[] = await ig.accounts(t);
          let quota = 'not available'; try { const u = (await ig.quota(row.account_id, t)).data?.[0]; quota = u ? `${u.quota_usage} of ${u.config?.quota_total ?? '?'} used` : 'no figure returned'; } catch (e: any) { quota = 'error: ' + e.message; }
          const here = accounts.some(a => a.id === row.account_id);
          return reply.type('text/html').send(page(`<h1>${here ? 'Token still works' : 'Token works, but the account is gone from it'}</h1>
            <p>Saved <b>${esc(age)}</b> ago for <b>@${esc(row.username)}</b>. Lifetime reported when issued: ${esc(life)}.</p>
            <p>Permissions: ${esc(permissions.join(', ') || 'none')}</p><p>Accounts it can reach: ${esc(accounts.map(a => '@' + a.username).join(', ') || 'none')}</p><p>Posting allowance: ${esc(quota)}</p>
            <p>Nothing was posted. Tell Claude this result and the time shown above.</p>`));
        } catch (e: any) {
          return reply.status(200).type('text/html').send(page(`<h1>Token no longer works</h1><p>Saved <b>${esc(age)}</b> ago for <b>@${esc(row.username)}</b>.</p><p>Meta said: ${esc(e.message)}${e.code ? ` (code ${esc(e.code)})` : ''}</p><p>Tell Claude this exact result and the time shown above. This is an important finding.</p>`));
        }
      });
    }
    const phase0Callback = async (r: any, reply: any) => {
      const q = r.query as Record<string, string | undefined>, attempt = pending; pending = null;   // single use
      const fail = (m: string) => reply.status(400).type('text/html').send(page(`<h1>Not connected</h1><p>${esc(m)}</p><p><a href="/phase0">Start again</a></p>`));
      if (!attempt || attempt.expires < Date.now()) return fail('This link is not active. Start again from the check page.');
      if (!ig.stateMatches(q.state, attempt.state)) return fail('Security check failed. Start again.');
      if (!q.code) return fail(q.error_description ?? 'The connection was cancelled.');
      try {
        const { access_token: t, expires_in } = await ig.exchangeCode(q.code);
        const permissions: string[] = await ig.permissions(t);
        const missing = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'].filter(p => !permissions.includes(p));
        const accounts: { id: string; username: string }[] = await ig.accounts(t);
        const { client_business_id } = await ig.businessId(t);
        let storyForm = '<p>The access token was not saved.</p>';
        if (accounts.length === 1 && !missing.includes('instagram_content_publish')) {
          const sid = randomBytes(24).toString('base64url');
          sessions.set(sid, { token: t, account: accounts[0].id, username: accounts[0].username, expires_in: Number.isFinite(Number(expires_in)) ? Number(expires_in) : undefined, expires: Date.now() + 10 * 60_000 });
          storyForm = `<hr><h2>Optional: post one test post</h2>
            <p>This posts a plain grey test picture (or a 5-second grey test video) to <b>@${esc(accounts[0].username)}</b>. Feed photos, carousels and Reels stay on the account until you delete them by hand. It is sent once. To skip it, just close the page.</p>
            <form method="post" action="/phase0/post"><input type="hidden" name="sid" value="${esc(sid)}">
            <p>${Object.entries(KINDS).map(([k, v]) => `<label style="display:block;padding:.3rem 0"><input type="radio" name="kind" value="${k}" required> ${esc(v)}</label>`).join('')}</p>
            <label>Test key<br><input name="key" type="password" autocomplete="off" required style="width:100%;padding:.6rem;font-size:1rem"></label>
            <p><label>Type POST to confirm<br><input name="confirm" autocomplete="off" required style="width:100%;padding:.6rem;font-size:1rem"></label></p>
            <p><button style="padding:.7rem 1.2rem;font-size:1rem">Post the test</button></p></form>
            <p>This button works once, for 10 minutes. The access token is held in server memory until then, and never saved.</p>
            ${store ? `<hr><h2>Optional: keep this token for the long-term check</h2>
            <p>Saves the token encrypted, replacing any earlier one, so we can check on later days that it still works. It is never shown. Saving posts nothing.</p>
            <form method="post" action="/phase0/save"><input type="hidden" name="sid" value="${esc(sid)}">
            <label>Test key<br><input name="key" type="password" autocomplete="off" required style="width:100%;padding:.6rem;font-size:1rem"></label>
            <p><label>Type SAVE to confirm<br><input name="confirm" autocomplete="off" required style="width:100%;padding:.6rem;font-size:1rem"></label></p>
            <p><button style="padding:.7rem 1.2rem;font-size:1rem">Save the token</button></p></form>` : ''}`;
        }
        const rows: string[] = [];
        for (const a of accounts) {
          let quota = 'not available', recent = 'not available';
          try { const u = (await ig.quota(a.id, t)).data?.[0]; quota = u ? `${u.quota_usage} of ${u.config?.quota_total ?? '?'} used` : 'no figure returned'; } catch (e: any) { quota = 'error: ' + e.message; }
          try { const m = await ig.recentMedia(a.id, t); recent = m.length ? m.map((x: any) => `${x.media_product_type ?? x.media_type}, ${x.timestamp}`).join('; ') : 'no posts found'; } catch (e: any) { recent = 'error: ' + e.message; }
          rows.push(`<li><b>@${esc(a.username)}</b><br>Posting allowance: ${esc(quota)}<br>Latest posts (read only): ${esc(recent)}</li>`);
        }
        return reply.type('text/html').send(page(`<h1>${missing.length ? 'Connected, but permissions are missing' : 'Connected'}</h1>
          <p>Accounts found: ${accounts.length}</p><ul>${rows.join('')}</ul>
          <p>Permissions granted: ${esc(permissions.join(', ') || 'none')}</p>
          <p>Missing: ${esc(missing.join(', ') || 'none')}</p>
          <p>Business portfolio ID: ${esc(client_business_id ?? 'not reported')}</p>
          <p>Token lifetime reported: ${esc(expires_in ?? 'not reported')}</p>
          <p>No Facebook Page was needed. Nothing has been posted.</p>${storyForm}`));
      } catch (e: any) { return fail(`Meta said: ${e.message}${e.code ? ` (code ${e.code})` : ''}`); }
    };
    // Inside the app the one shared callback address asks this handler last; on its own (tests) it registers the address itself.
    if (callbacks) callbacks.push(async (r, reply) => { if (!pending) return false; await phase0Callback(r, reply); return true; });
    else s.get(callbackPath, limit, phase0Callback);
  });
  return true;
}
