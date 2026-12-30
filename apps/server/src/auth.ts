import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
const scrypt = promisify(scryptCb) as (p: string, s: Buffer, n: number) => Promise<Buffer>;

export type Session = { userId: string; name?: string; twoStep: boolean };
export function makeAuth(cfg: Config, db: Db) {
  const key = new TextEncoder().encode(cfg.localSecret);
  const jwks = cfg.supabaseUrl ? createRemoteJWKSet(new URL(cfg.supabaseUrl + '/auth/v1/.well-known/jwks.json')) : null;
  const issue = (id: string, name?: string) => new SignJWT({ name }).setProtectedHeader({ alg: 'HS256' }).setSubject(id).setAudience('authenticated').setExpirationTime('12h').sign(key);
  return {
    async verify(token: string): Promise<Session> {
      const { payload: p } = jwks
        ? await jwtVerify(token, jwks, { issuer: cfg.supabaseUrl + '/auth/v1', audience: 'authenticated', algorithms: ['ES256', 'RS256'] })
        : await jwtVerify(token, key, { audience: 'authenticated', algorithms: ['HS256'] });
      if (!p.sub) throw new Error('no subject');
      return { userId: p.sub, name: (p.name ?? (p.user_metadata as any)?.full_name) as string | undefined, twoStep: p.aal === 'aal2' };
    },
    // Development stand-in for Supabase Auth. Never registered in production.
    async localSignUp(email: string, password: string, name: string) {
      const id = randomUUID(), salt = randomBytes(16), hash = await scrypt(password, salt, 64);
      const made = await db.asOwner(q => q('insert into auth.users(id,email,password_hash) values ($1,$2,$3) on conflict do nothing returning id', [id, email.toLowerCase(), salt.toString('hex') + ':' + hash.toString('hex')]));
      return made.length ? issue(id, name) : null;
    },
    async localSignIn(email: string, password: string) {
      const [u] = await db.asOwner(q => q('select id, password_hash from auth.users where lower(email) = $1', [email.toLowerCase()]));
      const [salt, hash] = (u?.password_hash ?? '00:' + '0'.repeat(128)).split(':');
      const same = timingSafeEqual(await scrypt(password, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex'));
      return u && same ? issue(u.id) : null;
    },
  };
}
