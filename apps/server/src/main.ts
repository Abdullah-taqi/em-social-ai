import { existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts'; import { loadConfig } from './config.ts'; import { openDb } from './db.ts';
process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));
if (existsSync('.env')) process.loadEnvFile('.env');
const cfg = loadConfig(), db = await openDb(cfg), app = await buildApp(cfg, db, { logger: true });
if (cfg.mode === 'local') console.log('\n*** DEVELOPMENT MODE: local sign-in and a local database. Not for real customers. ***\n');
await app.listen({ port: cfg.port, host: cfg.production ? '0.0.0.0' : '127.0.0.1' });
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, async () => { await app.close(); await db.close(); process.exit(0); });
