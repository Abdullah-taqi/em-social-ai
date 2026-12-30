import { existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts'; import { makePublisher } from './publisher.ts'; import { linkKey, mediaLink } from './media.ts'; import { loadConfig } from './config.ts'; import { openDb } from './db.ts';
process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));
if (existsSync('.env')) process.loadEnvFile('.env');
let kick = () => {};
const cfg = loadConfig(), db = await openDb(cfg), app = await buildApp(cfg, db, { logger: true, afterPostNow: () => kick() });
if (cfg.mode === 'local') console.log('\n*** DEVELOPMENT MODE: local sign-in and a local database. Not for real customers. ***\n');
await app.listen({ port: cfg.port, host: cfg.production ? '0.0.0.0' : '127.0.0.1' });
// START_MODE: all (default) runs the web app and the posting worker together; api = web app only; worker = posting only.
const mode = process.env.START_MODE ?? 'all', lk = linkKey(process.env, cfg),
  pub = makePublisher({ db, env: process.env, mediaUrl: async a => { const u = mediaLink(lk, cfg.appUrl, a.id, 3600); if (!u) throw new Error('no link key'); return u; }, log: (m, x) => app.log.warn(x ?? {}, m) });
let timer: NodeJS.Timeout | undefined;
if (mode !== 'api') kick = () => { setTimeout(() => pub.tick().catch(() => {}), 500); };   // pressing Post now should not wait for the next 30 second round
if (mode !== 'api') { if (pub.enabled) { timer = setInterval(() => { pub.tick().catch(e => app.log.error({ message: String(e?.message).slice(0, 200) }, 'posting worker')); }, 30_000); app.log.info('posting worker on (every 30 seconds)'); } else app.log.info('posting worker off: Instagram settings are not complete'); }
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, async () => { clearInterval(timer); await app.close(); await db.close(); process.exit(0); });
