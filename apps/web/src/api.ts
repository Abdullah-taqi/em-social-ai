import type { SupabaseClient } from '@supabase/supabase-js';
import { w } from './words.ts';
export class ApiError extends Error { status: number; fields?: string[]; constructor(s: number, m: string, f?: string[]) { super(m); this.status = s; this.fields = f; } }
let sb: SupabaseClient | null = null, mode: 'local' | 'supabase' = 'local';
const KEY = 'em-social-dev-session', listeners = new Set<() => void>();
export const onAuth = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const changed = () => listeners.forEach(f => f());
async function raw(path: string, method = 'GET', body?: unknown, token?: string | null) {
  let r: Response;
  try { r = await fetch('/api' + path, { method, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { authorization: 'Bearer ' + token }) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError(0, w.common.offline); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new ApiError(r.status, j.message ?? w.common.offline, j.fields); return j;
}
export const getToken = async () => sb ? (await sb.auth.getSession()).data.session?.access_token ?? null : localStorage.getItem(KEY);
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  try { return await raw(path, method, body, await getToken()); }
  catch (e) { if (e instanceof ApiError && e.status === 401) { await auth.signOut(); } throw e; }
}
/** Sends one file as it is (not wrapped in JSON). */
export async function upload<T = any>(path: string, file: File): Promise<T> {
  const token = await getToken(); let r: Response;
  try { r = await fetch('/api' + path, { method: 'POST', headers: { 'content-type': 'application/octet-stream', ...(token && { authorization: 'Bearer ' + token }) }, body: file }); }
  catch { throw new ApiError(0, w.common.offline); }
  const j = await r.json().catch(() => ({})); if (r.status === 401) await auth.signOut(); if (!r.ok) throw new ApiError(r.status, j.message ?? w.common.offline, j.fields); return j;
}
export let recovering = false;
export async function init() {
  const c = await raw('/config'); mode = c.mode;
  if (mode === 'supabase') { const { createClient } = await import('@supabase/supabase-js'); sb = createClient(c.supabaseUrl, c.supabaseAnonKey, { auth: { flowType: 'pkce' } });
    sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') recovering = true; if (['SIGNED_IN', 'SIGNED_OUT', 'PASSWORD_RECOVERY'].includes(ev)) setTimeout(changed); }); }
}
const fail = (e: { message: string } | null) => { if (e) throw new ApiError(400, e.message); };
export const auth = {
  isLocal: () => mode === 'local',
  async signIn(email: string, password: string) { if (sb) fail((await sb.auth.signInWithPassword({ email, password })).error); else { localStorage.setItem(KEY, (await raw('/local/signin', 'POST', { email, password })).token); changed(); } },
  async signUp(email: string, password: string, name: string): Promise<'in' | 'confirm'> {
    if (sb) { const r = await sb.auth.signUp({ email, password, options: { data: { full_name: name }, emailRedirectTo: location.href } }); fail(r.error); return r.data.session ? 'in' : 'confirm'; }
    localStorage.setItem(KEY, (await raw('/local/signup', 'POST', { email, password, name })).token); changed(); return 'in'; },
  async google() { fail((await sb!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href } })).error); },
  async reset(email: string) { fail((await sb!.auth.resetPasswordForEmail(email, { redirectTo: location.origin })).error); },
  async newPassword(password: string) { fail((await sb!.auth.updateUser({ password })).error); recovering = false; changed(); },
  async signOut() { if (sb) await sb.auth.signOut({ scope: 'local' }); localStorage.removeItem(KEY); changed(); },
};
