// PHASE 0 ONLY. A read-only Instagram connection check for the owner. Remove when Phase 0 has passed.
// Switched off unless PHASE0_KEY and the META_* settings are all present. It can read, never post.
// The token is used inside one request and then dropped: it is not saved and not shown.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

const REQUIRED = ['PHASE0_KEY', 'META_APP_ID', 'META_APP_SECRET', 'META_LOGIN_CONFIG_ID', 'META_REDIRECT_URI', 'META_GRAPH_VERSION'];
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const sha = (s: string) => createHash('sha256').update(s).digest();
const page = (body: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Instagram check</title>
<body style="font-family:system-ui,sans-serif;max-width:34rem;margin:1.5rem auto;padding:0 1rem;line-height:1.5">${body}</body>`;

export async function phase0Routes(app: FastifyInstance, env: Record<string, string | undefined> = process.env, fetchImpl: typeof fetch = fetch) {
  const missing = REQUIRED.filter(k => !env[k]?.trim());
  const why = missing.length ? `missing or empty: ${missing.join(', ')}` : env.PHASE0_KEY!.length < 24 ? `PHASE0_KEY is ${env.PHASE0_KEY!.length} characters; it needs 24 or more` : '';
  if (why && missing.length < REQUIRED.length) console.log(`Phase 0 check page is OFF (${why}).`);   // names and lengths only, never values
  if (why) return false;
  const { makeClient, configFromEnv } = await import(['..', '..', '..', 'phase0', 'instagram.mjs'].join('/')) as any;
  const ig = makeClient(configFromEnv(env), { fetchImpl });
  const callbackPath = new URL(env.META_REDIRECT_URI!).pathname;
  let pending: { state: string; expires: number } | null = null;   // one connection attempt at a time
  const limit = { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } };

  await app.register(async s => {
    s.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_r, body, done) => done(null, Object.fromEntries(new URLSearchParams(body as string))));
    s.get('/phase0', limit, async (_r, reply) => reply.type('text/html').send(page(`<h1>Instagram connection check</h1>
      <p>Read-only. This page cannot post anything.</p>
      <form method="post" action="/phase0/start"><label>Test key<br><input name="key" type="password" autocomplete="off" required style="width:100%;padding:.6rem;font-size:1rem"></label>
      <p><button style="padding:.7rem 1.2rem;font-size:1rem">Start</button></p></form>`)));
    s.post('/phase0/start', limit, async (r, reply) => {
      const key = String((r.body as any)?.key ?? '');
      if (!timingSafeEqual(sha(key), sha(env.PHASE0_KEY!))) return reply.status(403).type('text/html').send(page('<p>That key is not right.</p><p><a href="/phase0">Try again</a></p>'));
      const state = ig.newState(); pending = { state, expires: Date.now() + 10 * 60_000 };
      return reply.type('text/html').send(page(`<h1>Ready</h1><p>Next, Instagram will ask you to sign in and allow the connection. Sign in as the test account.</p>
        <p><a href="${esc(ig.loginUrl(state))}" style="display:inline-block;padding:.7rem 1.2rem;background:#111;color:#fff;border-radius:.4rem;text-decoration:none">Continue to Instagram</a></p>
        <p>This link works once and for 10 minutes.</p>`));
    });
    s.get(callbackPath, limit, async (r, reply) => {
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
          <p>No Facebook Page was needed. Nothing was posted. The access token was not saved.</p>`));
      } catch (e: any) { return fail(`Meta said: ${e.message}${e.code ? ` (code ${e.code})` : ''}`); }
    });
  });
  return true;
}
