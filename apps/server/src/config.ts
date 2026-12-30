export type Config = {
  mode: 'local' | 'supabase'; production: boolean; port: number; databaseUrl?: string; dataDir?: string;
  supabaseUrl?: string; supabaseAnonKey?: string; appUrl: string; localSecret: string;
  requireTwoStep?: boolean;   // admin area needs a two-step code; on in Supabase mode, off in plain local development
};
export function loadConfig(env = process.env): Config {
  const production = env.NODE_ENV === 'production';
  const mode = env.SUPABASE_URL ? 'supabase' : 'local';
  if (production && mode === 'local') throw new Error('Local sign-in is for development only. Set SUPABASE_URL in production.');
  if (mode === 'supabase' && !(env.SUPABASE_ANON_KEY && env.DATABASE_URL)) throw new Error('SUPABASE_ANON_KEY and DATABASE_URL are required with SUPABASE_URL.');
  return { mode, production, port: Number(env.PORT || 3000), databaseUrl: env.DATABASE_URL || undefined, dataDir: env.LOCAL_DATA_DIR ?? '.data/db',
    supabaseUrl: env.SUPABASE_URL?.replace(/\/$/, ''), supabaseAnonKey: env.SUPABASE_ANON_KEY,
    appUrl: (env.APP_URL || 'http://localhost:5173').replace(/\/$/, ''), localSecret: env.LOCAL_AUTH_SECRET || 'local-development-only' };
}
