// Phase 0 command line. Run from the repository root, for example:
//   node --env-file=.env phase0/cli.mjs connect
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { configFromEnv, makeClient } from '../apps/server/src/meta.mjs';

const { positionals: [cmd], values: o } = parseArgs({ allowPositionals: true, options: {
  account: { type: 'string' }, image: { type: 'string', multiple: true }, video: { type: 'string' }, type: { type: 'string', default: 'image' },
  caption: { type: 'string', default: '' }, 'ai-label': { type: 'boolean' }, media: { type: 'string' }, query: { type: 'string' }, confirm: { type: 'boolean' } } });
const DIR = '.phase0', FILE = `${DIR}/connection.json`;
const cfg = configFromEnv(), ig = makeClient(cfg);
if (process.env.META_GRAPH_HOST) console.log('*** MOCK MODE: talking to', cfg.graphHost, '- results prove nothing about live Instagram ***');
const saved = () => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { throw new Error('Run "connect" first.'); } };
const pick = c => { const a = o.account ? c.accounts.find(x => x.username === o.account || x.id === o.account) : c.accounts.length === 1 && c.accounts[0];
  if (!a) throw new Error('Choose one with --account: ' + c.accounts.map(x => x.username).join(', ')); return a.id; };

const commands = {
  connect() {
    const state = ig.newState(), cb = new URL(cfg.redirectUri);
    const server = createServer(async (req, res) => {
      const u = new URL(req.url, cfg.redirectUri);
      if (u.pathname !== cb.pathname) return res.writeHead(404).end();
      try {
        if (!ig.stateMatches(u.searchParams.get('state'), state)) throw new Error('Security check failed (state mismatch).');
        if (!u.searchParams.get('code')) throw new Error(u.searchParams.get('error_description') ?? 'Connection was cancelled.');
        const { access_token, expires_in } = await ig.exchangeCode(u.searchParams.get('code'));
        const permissions = await ig.permissions(access_token);
        const missing = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'].filter(p => !permissions.includes(p));
        const accounts = await ig.accounts(access_token);
        const { client_business_id } = await ig.businessId(access_token);
        mkdirSync(DIR, { recursive: true, mode: 0o700 });
        writeFileSync(FILE, JSON.stringify({ access_token, accounts }), { mode: 0o600 });   // test tool only; the app encrypts tokens
        console.log({ accounts, permissions, missing, client_business_id, expires_in: expires_in ?? 'not reported' });
        res.end('Connected. You can close this tab.');
      } catch (e) { console.error('FAILED:', e.message); res.writeHead(400).end('Connection failed. See the terminal.'); process.exitCode = 1; }
      server.close();
    }).listen(Number(process.env.PORT || cb.port || 3000), '127.0.0.1', () => console.log('Open this address in your browser:\n' + ig.loginUrl(state)));
  },
  async quota() { const c = saved(); console.log(JSON.stringify(await ig.quota(pick(c), c.access_token), null, 2)); },
  async publish() {
    const c = saved(), id = pick(c), t = c.access_token, label = o['ai-label'] ? { is_ai_generated: true } : {};
    const img = o.image?.[0], make = {
      image: () => ig.createContainer(id, { image_url: img, caption: o.caption, ...label }, t),
      story: () => ig.createContainer(id, { media_type: 'STORIES', ...(o.video ? { video_url: o.video } : { image_url: img }), ...label }, t),
      reel: () => ig.createContainer(id, { media_type: 'REELS', video_url: o.video, caption: o.caption, ...(img && { cover_url: img }), ...label }, t),
      carousel: async () => { const kids = []; for (const u of o.image) kids.push(await ig.createContainer(id, { image_url: u, is_carousel_item: true }, t));
        for (const k of kids) await ig.waitUntilReady(k, t);
        return ig.createContainer(id, { media_type: 'CAROUSEL', children: kids.join(','), caption: o.caption, ...label }, t); } }[o.type];
    if (!make) throw new Error('--type must be image, carousel, reel or story');
    if (!img && !o.video) throw new Error('Give a public --image or --video address');
    if (o.type === 'carousel' && (o.image.length < 2 || o.image.length > 10)) throw new Error('A carousel needs 2 to 10 --image values');
    if (o.type === 'reel' && !o.video) throw new Error('A Reel needs --video');
    if (!o.confirm) return console.log(`This would post a ${o.type} publicly to account ${id}. Add --confirm to do it.`);
    const started = Date.now(), container = await make(); console.log('container', container);
    await ig.waitUntilReady(container, t);
    console.log({ ...(await ig.publishOnce(id, container, t)), seconds: Math.round((Date.now() - started) / 1000) });
  },
  async recent() { const c = saved(); console.log(await ig.recentMedia(pick(c), c.access_token)); },
  async insights() { const c = saved(); console.log(await ig.insights(o.media, ['reach', 'views', 'likes', 'comments', 'shares', 'saved', 'total_interactions', 'ig_reels_avg_watch_time'], c.access_token)); },
  async audio() { const c = saved(); console.log(JSON.stringify(await ig.audio(c.access_token, o.query), null, 2)); },
};
if (!commands[cmd]) { console.log('Commands: ' + Object.keys(commands).join(', ')); process.exit(1); }
try { await commands[cmd](); } catch (e) { console.error('FAILED:', e.message, e.code ? `(Meta code ${e.code})` : ''); process.exitCode = 1; }
