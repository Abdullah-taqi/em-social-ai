import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import helmet from '@fastify/helmet'; import rateLimit from '@fastify/rate-limit'; import fastifyStatic from '@fastify/static';
import { createHash, randomBytes } from 'node:crypto'; import { existsSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { z, ZodError } from 'zod';
import { designRoutes } from './design.ts'; import { tasteRoutes } from './taste.ts'; import { planRoutes } from './plan.ts'; import { weekRoutes } from './week.ts'; import { sampleRoutes } from './sample.ts'; import { aiRoutes, providerFromEnv, type AiProvider } from './ai.ts'; import { mediaPublicRoutes, mediaRoutes } from './media.ts'; import { makeAuth, type Session } from './auth.ts'; import type { Config } from './config.ts'; import type { Db } from './db.ts'; import { adminRoutes } from './admin.ts'; import { dbTokenStore, phase0Routes } from './phase0.ts'; import { contentRoutes } from './content.ts'; import { instagramRoutes } from './instagram.ts'; import type { CallbackHandler } from './callbacks.ts';

declare module 'fastify' { interface FastifyRequest { session: Session } }
export class Problem extends Error { status: number; code?: string; constructor(status: number, message: string, code?: string) { super(message); this.status = status; this.code = code; } }
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const text = (max: number) => z.string().trim().min(1).max(max), id = z.object({ id: z.uuid() });
export const GOALS = ['enquiries', 'awareness', 'followers', 'website', 'products', 'sales', 'local', 'wholesale', 'credibility', 'seasonal'] as const;
const business = z.object({ name: text(120), products: text(500), region: text(120), country: text(80), goal: z.enum(GOALS), timezone: z.string().max(60).default('Asia/Kolkata') });
const edit = z.object({ name: text(120), products_summary: text(500), description: z.string().trim().max(2000), tagline: z.string().trim().max(70), theme_colours: z.union([z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Please choose a colour.')).max(5), z.string().transform(v => v.split(',').map(x => x.trim()).filter(Boolean)).pipe(z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Please choose a colour.')).max(5))]), contact_phone: z.union([z.literal(''), z.string().trim().regex(/^[0-9+() .-]{6,20}$/, 'Please enter a phone number with digits only.')]).transform(v => v || null), contact_email: z.union([z.literal(''), z.string().trim().max(120).pipe(z.email())]).transform(v => v || null),
  design_show: z.object({ logo: z.boolean(), name: z.boolean(), tagline: z.boolean(), phone: z.boolean(), email: z.boolean(), website: z.boolean() }),
  theme_colour: z.union([z.literal(''), z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Please choose a colour.')]).transform(v => v || null), website: z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(300)]),
  region: text(120), country: text(80), objectives: z.array(z.enum(GOALS)).max(10), timezone: z.string().max(60) }).partial();
// Database messages turned into words a customer can act on
const FRIENDLY: [string, number, string][] = [
  ['not found', 404, 'We could not find that, or you do not have access to it.'], ['paused by agency', 403, 'Your agency paused posting for this business. Please ask them to resume it.'],
  ['invitation expired', 410, 'This invitation has expired or was already used. Ask for a new one.'], ['invitation other email', 403, 'This invitation was sent to a different email address. Sign in with that address.'],
  ['suspended', 403, 'Your account is on hold. Please contact support.'], ['forbidden', 403, 'Your account is on hold. Please contact support.'], ['invalid timezone', 400, 'Please choose a time zone from the list.'],
  ['edited elsewhere', 409, 'This post was changed by someone else. Please open it again to see the latest.'], ['already publishing', 409, 'This post is already being posted, so it can no longer be changed.'],
  ['time must be in the future', 400, 'Please choose a time at least 3 minutes from now. If you took a while to confirm, choose a later time.'], ['account limit', 409, 'Your plan does not have room for another Instagram account, or your plan is not running. Please contact us to change your plan.'], ['invalid text', 400, 'Please write something, up to 5,000 characters.'], ['version not found', 404, 'We could not find that version.'], ['plan not found', 400, 'Please choose a plan that is switched on.'], ['overlap', 409, 'This business owner already has a running plan. Leave the start date empty to renew it, or change the plan now.'], ['too many extra slots', 400, 'That is more extra accounts than this plan allows.'], ['no price for period', 400, 'This plan has no price for that billing period. Add one in Plans first.'], ['expiry before start', 400, 'The end date must be after the start date.'], ['last admin', 409, 'This is the last administrator who can manage administrators, so this cannot be done. Invite another administrator first.'], ['time too far', 400, 'Please choose a time within the next 90 days.'], ['caption too long', 400, 'A caption can have up to 2,200 characters.'], ['too many hashtags', 400, 'Please use up to 30 hashtags.'],
  ['items and versions must match', 400, 'We could not understand that request.'], ['invalid format', 400, 'Please choose what kind of post this is.'], ['not approved', 409, 'Please approve this exact version of the post first. If it was changed, open it again and approve it.'], ['no account', 409, 'Connect an Instagram account in Settings first.'], ['posting paused', 403, 'Posting is paused or not available for this business right now. Check Settings.'], ['media not allowed', 400, 'Those pictures or videos do not fit this kind of post. A photo post takes one photo, a carousel two to ten photos, a Reel one video, and a Story one photo or video.']];

export async function buildApp(cfg: Config, db: Db, opts: { logger?: boolean; rateLimit?: number; env?: Record<string, string | undefined>; fetchImpl?: typeof fetch; afterPostNow?: () => void; ai?: AiProvider | null } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ? { redact: ['req.headers.authorization'], serializers: { req: (r: FastifyRequest) => ({ method: r.method, url: r.url.replace(/([?&](?:code|state|access_token)=)[^&]*/g, '$1[removed]'), host: r.headers.host, remoteAddress: r.ip, remotePort: r.socket?.remotePort }) } } : false, trustProxy: cfg.production ? (_address: string, hop: number) => hop < 1 : false, bodyLimit: 200_000 });
  const auth = makeAuth(cfg, db);
  await app.register(helmet, { contentSecurityPolicy: { directives: { connectSrc: ["'self'", ...(cfg.supabaseUrl ? [cfg.supabaseUrl] : [])], imgSrc: ["'self'", 'data:', 'blob:'], upgradeInsecureRequests: cfg.production ? [] : null } }, referrerPolicy: { policy: 'no-referrer' } });
  await app.register(rateLimit, { max: opts.rateLimit ?? 300, timeWindow: '1 minute', errorResponseBuilder: () => new Problem(429, 'Too many requests. Please try again shortly.') });
  app.setErrorHandler((e: any, req, reply) => {
    if (e instanceof Problem) return reply.status(e.status).send({ message: e.message, ...(e.code ? { code: e.code } : {}) });
    if (e instanceof ZodError) return reply.status(400).send({ message: 'Please check the highlighted details and try again.', fields: [...new Set(e.issues.map(i => String(i.path[0])))] });
    const f = FRIENDLY.find(([k]) => e?.code === 'P0001' && e.message === k); if (f) return reply.status(f[1]).send({ message: f[2] });
    if (e.statusCode && e.statusCode < 500) return reply.status(e.statusCode).send({ message: 'We could not understand that request.' });
    req.log.error(e); return reply.status(500).send({ message: 'Something went wrong on our side. Nothing was changed. Please try again.' });
  });
  app.get('/api/health', async () => { await db.asOwner(q => q('select 1')); return { ok: true }; });
  app.get('/api/config', async () => ({ mode: cfg.mode, supabaseUrl: cfg.supabaseUrl, supabaseAnonKey: cfg.supabaseAnonKey }));
  if (cfg.mode === 'local' && !cfg.production) {
    const cred = z.object({ email: z.email().max(200), password: z.string().min(8).max(200), name: z.string().trim().max(120).default('') });
    const limit = { config: { rateLimit: { max: opts.rateLimit ?? 20, timeWindow: '1 minute' } } };
    app.post('/api/local/signup', limit, async r => { const b = cred.parse(r.body), token = await auth.localSignUp(b.email, b.password, b.name); if (!token) throw new Problem(409, 'An account with this email already exists. Sign in instead.'); return { token }; });
    app.post('/api/local/signin', limit, async r => { const b = cred.parse(r.body), token = await auth.localSignIn(b.email, b.password); if (!token) throw new Problem(401, 'That email and password do not match.'); return { token }; });
  }
  const twoStepOn = cfg.requireTwoStep ?? cfg.mode === 'supabase';
  const signedIn = (s: FastifyInstance) => s.addHook('preHandler', async (req: FastifyRequest) => {
    const t = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    try { req.session = await auth.verify(t ?? ''); } catch { throw new Problem(401, 'Please sign in again.'); }
  });
  await app.register(async s => {
    signedIn(s);
    const user = <T>(r: FastifyRequest, fn: Parameters<typeof db.asUser<T>>[1]) => db.asUser<T>(r.session.userId, fn, r.method === 'GET');

    s.get('/api/me', async r => {   // one trip for the profile, businesses and workspace; the admin check runs at the same time
      const [mine, a] = await Promise.all([
        user(r, async q => {
          const sql = (first: boolean) => `select ${first ? `ensure_profile($2)` : `(select status from profiles where id = $1)`} as status, (select to_jsonb(p) from (select id, full_name from profiles where id = $1) p) as profile,
            (select coalesce(jsonb_agg(to_jsonb(b) - 'created_at' order by b.created_at), '[]'::jsonb) from (select o.id, o.name, o.status, o.publishing_paused, o.workspace_id, o.created_at, o.is_demo,
               exists(select 1 from workspace_members m where m.workspace_id = o.workspace_id and m.user_id = $1) as is_owner from organizations o) b) as businesses,
            (select to_jsonb(w) from (select id, name, status, publishing_paused from workspaces limit 1) w) as workspace`;
          let [m] = await q(sql(true), [r.session.userId, r.session.name ?? null]);
          if (!m.profile) [m] = await q(sql(false), [r.session.userId]);   // only the very first time: the profile was just created
          if (m.status !== 'active') throw new Problem(403, 'Your account is on hold. Please contact support.'); return m; }),
        db.asService(q => q(`select 1 from platform_admins where user_id = $1 and status = 'active'`, [r.session.userId]), true)]);
      return { profile: mine.profile, businesses: mine.businesses, workspace: mine.workspace ?? null, isAdmin: a.length > 0, adminReady: a.length > 0 && (!twoStepOn || r.session.twoStep) };
    });
    s.post('/api/businesses', async r => { const b = business.parse(r.body); return user(r, async q => (await q('select create_business($1,$2,$3,$4,$5,$6) id', [b.name, b.products, b.region, b.country, b.goal, b.timezone]))[0]); });
    s.get('/api/businesses', async r => user(r, q => q(`select o.id, o.name, o.is_demo, o.status, o.publishing_paused, private.plan_summary(o.id) as plan,
        (select count(*)::int from social_accounts a where a.organization_id = o.id and a.status = 'connected') as connected,
        (select count(*)::int from social_accounts a where a.organization_id = o.id and a.status = 'needs_reconnect') as reconnect,
        (select count(*)::int from content_items c where c.organization_id = o.id and c.status = 'pending_approval') as waiting,
        (select count(*)::int from content_items c where c.organization_id = o.id and c.status = 'scheduled') as scheduled,
        (select count(*)::int from content_items c where c.organization_id = o.id and c.status in ('failed','needs_review')) as attention,
        (select min(c.scheduled_at) from content_items c where c.organization_id = o.id and c.status = 'scheduled') as next_post
      from organizations o join workspace_members m on m.workspace_id = o.workspace_id and m.user_id = $1
      order by o.created_at`, [r.session.userId])));
    s.get('/api/businesses/:id', async r => { const { id: o } = id.parse(r.params); return user(r, async q => {
      const [b] = await q(`select id, name, is_demo, tagline, theme_colour, theme_colours, contact_phone, contact_email, design_show, products_summary, description, website, region, country, objectives, timezone, status, status_reason, publishing_paused, publishing_paused_by_owner,
        exists(select 1 from workspace_members m where m.workspace_id = organizations.workspace_id and m.user_id = $2) as is_owner,
        (select publishing_paused from workspaces w where w.id = organizations.workspace_id) as workspace_paused,
        (select count(*)::int from social_accounts a where a.organization_id = organizations.id and a.status = 'connected') as connected,
        (select count(*)::int from media_assets a where a.organization_id = organizations.id and a.purpose = 'library') as photos,
        (select count(*)::int from content_items c where c.organization_id = organizations.id and c.status = 'pending_approval') as waiting,
        (select count(*)::int from content_items c where c.organization_id = organizations.id and c.status in ('scheduled','publishing')) as scheduled,
        (select count(*)::int from content_items c where c.organization_id = organizations.id and c.status = 'published') as published,
        exists(select 1 from content_feedback f where f.organization_id = organizations.id and f.action = 'approved') as has_approved,
        exists(select 1 from brand_profiles bp where bp.organization_id = organizations.id and (bp.ai_summary is not null or bp.tone is not null)) as brand_ready,
        exists(select 1 from weekly_plans wp where wp.organization_id = organizations.id) as plan_saved,
        private.plan_summary(organizations.id) as plan from organizations where id = $1`, [o, r.session.userId]);
      if (!b) throw new Problem(404, 'We could not find that, or you do not have access to it.');
      return { ...b, plan: b.plan ?? null };
    }); });
    // Brand memory (BRD-1 to BRD-4): saved as plain records and a short summary built from them. No AI call is made here.
    const list = z.array(z.string().trim().min(1).max(60)).max(30).default([]), opt = z.string().trim().max(300).nullable().default(null);
    const brandBody = z.object({ tone: opt, visual_style: opt, caption_style: opt, languages: list, words_to_use: list, words_to_avoid: list, restricted_topics: list });
    s.get('/api/businesses/:id/brand', async r => { const { id: o } = id.parse(r.params); return user(r, async q => {
      const [p] = await q('select tone, visual_style, caption_style, languages, words_to_use, words_to_avoid, restricted_topics, ai_summary, learned_summary from brand_profiles where organization_id = $1', [o]); if (!p) throw new Problem(404, 'We could not find that, or you do not have access to it.');
      const versions = await q('select version, body, created_at from master_instruction_versions where organization_id = $1 order by version desc limit 20', [o]);
      return { profile: p, instructions: versions[0]?.body ?? '', versions: versions.map(v => ({ version: v.version, created_at: v.created_at, preview: String(v.body).slice(0, 80) })) }; }); });
    s.put('/api/businesses/:id/brand', async r => { const { id: o } = id.parse(r.params), b = brandBody.parse(r.body);
      const sum = [b.tone && `Tone: ${b.tone}.`, b.visual_style && `Look: ${b.visual_style}.`, b.caption_style && `Captions: ${b.caption_style}.`, b.languages.length && `Languages: ${b.languages.join(', ')}.`, b.words_to_use.length && `Use these words: ${b.words_to_use.join(', ')}.`, b.words_to_avoid.length && `Never use these words: ${b.words_to_avoid.join(', ')}.`, b.restricted_topics.length && `Never write about: ${b.restricted_topics.join(', ')}.`].filter(Boolean).join(' ');
      return user(r, async q => { const u = await q('update brand_profiles set tone=$2, visual_style=$3, caption_style=$4, languages=$5, words_to_use=$6, words_to_avoid=$7, restricted_topics=$8, ai_summary=$9, updated_at=now() where organization_id=$1 returning organization_id',
        [o, b.tone, b.visual_style, b.caption_style, b.languages.length ? b.languages : ['en'], b.words_to_use, b.words_to_avoid, b.restricted_topics, sum || null]); if (!u.length) throw new Problem(404, 'We could not find that, or you do not have access to it.'); return { saved: true, summary: sum }; }); });
    s.post('/api/businesses/:id/instructions', async r => { const { id: o } = id.parse(r.params), b = z.object({ body: z.string().max(5000) }).parse(r.body); return user(r, async q => (await q('select save_instructions($1,$2) version', [o, b.body]))[0]); });
    s.post('/api/businesses/:id/instructions/:version/restore', async r => { const { id: o, version: v } = z.object({ id: z.uuid(), version: z.coerce.number().int().min(1) }).parse(r.params); return user(r, async q => (await q('select restore_instructions($1,$2) version', [o, v]))[0]); });
    // Alerts (UX-8, IG-7): the person's own notifications only; the database row security does the filtering.
    s.get('/api/notifications', async r => user(r, async q => ({ items: await q(`select id, organization_id, kind, body, read_at, created_at from notifications order by created_at desc limit 40`), unread: (await q('select count(*)::int n from notifications where read_at is null'))[0].n })));
    s.get('/api/notifications/count', async r => user(r, async q => (await q('select count(*)::int unread from notifications where read_at is null'))[0]));
    s.post('/api/notifications/read', async r => { const b = z.object({ id: z.uuid().optional() }).parse(r.body ?? {}); return user(r, async q => { await q('update notifications set read_at = now() where read_at is null and ($1::uuid is null or id = $1::uuid)', [b.id ?? null]); return { ok: true }; }); });
    s.get('/api/plans', async () => db.asService(q => q(`select id, name, description, price_paise::float price, annual_price_paise::float annual_price, (limits->>'instagram_accounts')::int accounts from plans where active and public order by sort`), true));   // same list for everyone who is signed in
    s.post('/api/businesses/:id/plan-request', async r => { const { id: o } = id.parse(r.params), b = z.object({ kind: z.enum(['renew', 'upgrade', 'downgrade', 'extra_account', 'other']), plan_id: z.uuid().optional(), message: z.string().trim().max(500).optional() }).parse(r.body);
      return user(r, async q => (await q('select request_plan_change($1,$2,$3,$4) id', [o, b.kind, b.plan_id ?? null, b.message ?? null]))[0]); });
    s.get('/api/businesses/:id/plan-requests', async r => { const { id: o } = id.parse(r.params); return user(r, q => q(`select x.id, x.kind, x.status, x.created_at from plan_requests x join organizations g on g.workspace_id = x.workspace_id where g.id = $1 order by x.created_at desc limit 5`, [o])); });
    s.patch('/api/businesses/:id', async r => { const { id: o } = id.parse(r.params), b: any = edit.parse(r.body); if (b.theme_colours) b.theme_colour = b.theme_colours[0] ?? null; const k = Object.keys(b); if (!k.length) throw new Problem(400, 'Nothing to save.');
      if (b.timezone && !Intl.supportedValuesOf('timeZone').concat('Asia/Kolkata', 'UTC').includes(b.timezone)) throw new Problem(400, 'Please choose a time zone from the list.');
      return user(r, async q => { const u = await q(`update organizations set ${k.map((c, i) => `${c} = $${i + 2}`).join(', ')} where id = $1 returning id`, [o, ...Object.values(b)]);   // names come from the schema above, never the request
        if (!u.length) throw new Problem(404, 'We could not find that, or you do not have access to it.'); return { saved: true }; }); });
    const paused = z.object({ paused: z.boolean() });
    s.post('/api/businesses/:id/pause', async r => user(r, async q => (await q('select set_business_paused($1,$2) paused', [id.parse(r.params).id, paused.parse(r.body).paused]))[0]));
    s.post('/api/workspaces/:id/pause', async r => user(r, async q => (await q('select set_workspace_paused($1,$2) paused', [id.parse(r.params).id, paused.parse(r.body).paused]))[0]));
    s.get('/api/businesses/:id/access', async r => user(r, q => q('select * from list_access($1)', [id.parse(r.params).id])));
    s.post('/api/businesses/:id/invitations', async r => { const { email } = z.object({ email: z.email().max(200) }).parse(r.body), token = randomBytes(24).toString('base64url');
      await user(r, q => q('select create_invitation($1,$2,$3)', [id.parse(r.params).id, email, hash(token)]));
      return { link: `${cfg.appUrl}/invite#${token}`, emailed: false }; });   // after "#", so the code never reaches server logs
    s.delete('/api/businesses/:id/access/:who', async r => { const p = z.object({ id: z.uuid(), who: z.uuid() }).parse(r.params); return user(r, async q => (await q('select remove_access($1,$2) removed', [p.id, p.who]))[0]); });
    s.post('/api/businesses/:id/access/:who/billing', async r => { const p = z.object({ id: z.uuid(), who: z.uuid() }).parse(r.params); return user(r, async q => (await q('select set_billing_access($1,$2,$3) allowed', [p.id, p.who, z.object({ allowed: z.boolean() }).parse(r.body).allowed]))[0]); });
    s.post('/api/invitations/accept', async r => { const { token } = z.object({ token: z.string().min(20).max(100) }).parse(r.body);
      return user(r, async q => { await q('select ensure_profile($1)', [r.session.name ?? null]); return (await q('select accept_invitation($1) id', [hash(token)]))[0]; }); });
    await contentRoutes(s, db, cfg, opts.env ?? process.env, opts.afterPostNow);
    await designRoutes(s, db, opts.env ?? process.env);
    await tasteRoutes(s, db); await planRoutes(s, db); await weekRoutes(s, db, cfg, opts.env ?? process.env); await sampleRoutes(s, db);
    await aiRoutes(s, db, opts.ai !== undefined ? opts.ai : providerFromEnv(opts.env ?? process.env, opts.fetchImpl), opts.rateLimit ? Math.max(10, opts.rateLimit) : 10);
    await mediaRoutes(s, cfg, db, opts.env ?? process.env);
    await adminRoutes(s, cfg, db, auth, opts.rateLimit);
  });
  await mediaPublicRoutes(app, cfg, db, opts.env ?? process.env);
  const callbacks: CallbackHandler[] = [];
  await phase0Routes(app, process.env, fetch, undefined, dbTokenStore(db), callbacks);
  await instagramRoutes(app, cfg, db, opts.env ?? process.env, opts.fetchImpl ?? fetch, callbacks, signedIn);   // Phase 0 only: stays off unless PHASE0_KEY and the META_* settings are set
  const dist = fileURLToPath(new URL('../../web/dist', import.meta.url));
  if (existsSync(dist)) {
    // The page itself carries the app's settings (no extra trip), is never cached, and is sent at once from memory.
    const html = readFileSync(join(dist, 'index.html'), 'utf8').replace('__CFG__', JSON.stringify({ mode: cfg.mode, supabaseUrl: cfg.supabaseUrl, supabaseAnonKey: cfg.supabaseAnonKey }).replace(/</g, '\\u003c'));
    const page = (reply: FastifyReply) => reply.header('cache-control', 'no-cache').type('text/html; charset=utf-8').send(html);
    // Files named with a fingerprint never change, so browsers keep them for a year; compressed copies are made at build time.
    await app.register(fastifyStatic, { root: dist, index: false, preCompressed: true, setHeaders: (res, path) => { res.header('cache-control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400'); } });
    app.get('/', async (_r, reply) => page(reply));
    app.setNotFoundHandler((req, reply) => req.method === 'GET' && !req.url.startsWith('/api/') && !req.url.startsWith('/m/') ? page(reply) : reply.status(404).send({ message: 'Not found.' }));
  } else app.setNotFoundHandler((_r, reply) => reply.status(404).send({ message: 'Not found.' }));
  return app;
}
