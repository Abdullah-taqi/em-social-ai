// One-time Super Admin set-up and recovery (ADM-11, ADM-13). Run by whoever runs the servers; it is not part of the web app and has no web address.
//   npm run bootstrap-admin -- you@example.com            first administrator
//   npm run bootstrap-admin -- you@example.com --recover  only if every administrator is locked out
// It needs DATABASE_URL (in .env), which is the infrastructure access. It never asks for or stores a password.
import { existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.ts'; import { openDb } from './db.ts';
process.chdir(fileURLToPath(new URL('../../..', import.meta.url)));
if (existsSync('.env')) process.loadEnvFile('.env');
const args = process.argv.slice(2), recover = args.includes('--recover'), email = args.find(a => !a.startsWith('--')) ?? '';
if (!email) { console.error('Usage: npm run bootstrap-admin -- you@example.com [--recover]'); process.exit(1); }
const cfg = loadConfig(), db = await openDb(cfg);
try {
  const [r] = await db.asOwner(q => q<{ out: string }>('select private.bootstrap_admin($1, $2) out', [email, recover]));
  if (r.out === 'already') console.log('This person is already a Super Admin. Nothing was changed.');
  else if (r.out === 'granted') console.log('Done. This account is now a Super Admin. Sign in, then finish two-step sign-in when the Admin area asks for it.');
  else {
    const link = `${cfg.appUrl}/admin-invite#${r.out.slice('invite:'.length)}`;
    console.log(`\nOne-time Super Admin link for ${email}\n\n${link}\n\nIt works once and expires in 24 hours. Send it only to ${email}. It is shown only now and is not saved anywhere.\nThey must first create an account with exactly that email (Sign in page, "Create account"), then open this link while signed in.\nThen they set up two-step sign-in. Running this again makes a new link and cancels this one.\n`);
  }
} catch (e: any) {
  if (/an administrator already exists/.test(e.message)) console.error('A Super Admin already exists. More administrators are invited from the Admin area, Administrators page.\nIf every administrator is locked out, run again with --recover.');
  else if (/invalid email/.test(e.message)) console.error('That does not look like an email address.');
  else console.error('Could not finish: ' + e.message);
  process.exitCode = 1;
} finally { await db.close(); }
