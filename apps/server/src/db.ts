import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import type { Config } from './config.ts';

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
export type Db = {
  asUser<T>(userId: string, fn: (q: Q) => Promise<T>): Promise<T>;     // row security applies
  asService<T>(fn: (q: Q) => Promise<T>): Promise<T>;                  // admin area and worker only
  asOwner<T>(fn: (q: Q) => Promise<T>): Promise<T>;                    // migrations and local sign-in only
  close(): Promise<void>;
};
type Tx = <T>(fn: (q: Q) => Promise<T>) => Promise<T>;
const root = new URL('../../../supabase/', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');

export async function openDb(cfg: Config): Promise<Db> {
  let tx: Tx, script: (sql: string) => Promise<unknown>, close: () => Promise<void>;
  if (cfg.databaseUrl) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: cfg.databaseUrl, max: 10 });
    tx = async fn => {
      const c = await pool.connect(); let broken: Error | undefined;
      try { await c.query('begin'); const r = await fn(async (s, p) => (await c.query(s, p as any[])).rows); await c.query('commit'); return r; }
      catch (e) { await c.query('rollback').catch((x: Error) => { broken = x; }); throw e; }
      finally { c.release(broken); }
    };
    script = s => pool.query(s); close = () => pool.end();
  } else {                                     // no database installed: PostgreSQL inside Node, for development
    const { PGlite } = await import('@electric-sql/pglite');
    if (cfg.dataDir) mkdirSync(cfg.dataDir, { recursive: true });
    const lite = await PGlite.create(cfg.dataDir || undefined);
    tx = fn => lite.transaction(t => fn(async (s, p) => (await t.query(s, p as any[])).rows as any)) as any;
    script = s => lite.exec(s); close = () => lite.close();
  }
  await migrate(cfg, tx, script);
  return {
    asOwner: tx, close,
    asService: fn => tx(async q => { await q('set local role service_role'); return fn(q); }),
    asUser: (id, fn) => tx(async q => {
      await q(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`, [id, JSON.stringify({ sub: id, role: 'authenticated' })]);
      await q('set local role authenticated'); return fn(q);
    }),
  };
}
async function migrate(cfg: Config, tx: Tx, script: (s: string) => Promise<unknown>) {
  await script('create schema if not exists app_meta; create table if not exists app_meta.migrations(name text primary key, applied_at timestamptz default now())');
  const done = new Set((await tx(q => q<{ name: string }>('select name from app_meta.migrations'))).map(r => r.name));
  const files: [string, string][] = readdirSync(new URL('migrations/', root)).filter(f => f.endsWith('.sql')).sort().map(f => [f, read('migrations/' + f)]);
  if (cfg.mode === 'local') files.unshift(['local-sign-in', read('tests/00_local_supabase_shim.sql') + ';alter table auth.users add column password_hash text; create unique index on auth.users(lower(email));']);
  for (const [name, sql] of files) if (!done.has(name))
    await script(`begin;\n${sql}\n;insert into app_meta.migrations(name) values ('${name}');\ncommit;`).catch(async e => { await script('rollback').catch(() => {}); throw new Error(`Migration ${name}: ${e.message}`); });
}
