// Usage (stop the app first in local mode): npm run make-admin -- you@example.com
import { existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.ts'; import { openDb } from './db.ts';
process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));
if (existsSync('.env')) process.loadEnvFile('.env');
const db = await openDb(loadConfig());
const r = await db.asOwner(q => q('insert into platform_admins(user_id) select id from auth.users where lower(email)=lower($1) on conflict (user_id) do update set user_id=excluded.user_id returning user_id', [process.argv[2] ?? '']));
console.log(r.length ? 'Done. Sign in again to see the admin area.' : 'No account uses that email. Create it in the app first.'); await db.close();
