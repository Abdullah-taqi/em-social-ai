import type { SupabaseClient } from '@supabase/supabase-js';
import { w } from './words.ts';
export class ApiError extends Error { status: number; fields?: string[]; code?: string; constructor(s: number, m: string, f?: string[], code?: string) { super(m); this.status = s; this.fields = f; this.code = code; } }
let sb: SupabaseClient | null = null, mode: 'local' | 'supabase' = 'local', ready: Promise<void> = Promise.resolve();
// What the last page view showed, kept on this device so the app opens at once while the latest is fetched. Cleared on sign-out.
const ME = 'em-social-me', cache = new Map<string, { data: unknown; at: number }>();
export const savedMe = () => { try { return JSON.parse(localStorage.getItem(ME) ?? 'null'); } catch { return null; } };
export const saveMe = (m: unknown) => { try { localStorage.setItem(ME, JSON.stringify(m)); } catch { /* storage full or blocked: the app still works */ } };
export const peek = <T = any>(path: string) => cache.get(path) as { data: T; at: number } | undefined;
/** Starts fetching a page's data before it is opened, so the click feels instant. */
export const prefetch = (path: string) => { const c = cache.get(path); if (!c || Date.now() - c.at > 15_000) api(path).catch(() => {}); };
const KEY = 'em-social-dev-session', listeners = new Set<() => void>();
export const onAuth = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const changed = () => listeners.forEach(f => f());
async function raw(path: string, method = 'GET', body?: unknown, token?: string | null) {
  let r: Response;
  try { r = await fetch('/api' + path, { method, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { authorization: 'Bearer ' + token }) }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError(0, w.common.offline); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new ApiError(r.status, j.message ?? w.common.offline, j.fields, j.code); return j;
}
export const getToken = async () => { await ready; return getTokenNow(); };
const getTokenNow = async () => sb ? (await sb.auth.getSession()).data.session?.access_token ?? null : localStorage.getItem(KEY);
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  try { const d = await raw(path, method, body, await getToken()); if (method === 'GET') cache.set(path, { data: d, at: Date.now() }); else cache.clear(); return d; }   // any change makes everything seen so far stale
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
export function init() { return ready = start(); }
async function start() {
  // The server puts the settings inside the page, so there is no extra trip to ask for them
  let c: any; try { c = JSON.parse(document.getElementById('cfg')?.textContent ?? ''); } catch { c = null; } c ??= await raw('/config'); mode = c.mode;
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
  // Two-step sign-in for administrators (ADM-1, ADM-11). The codes come from an authenticator app; Supabase checks them.
  async twoStepFactor(): Promise<string | null> { const r = await sb!.auth.mfa.listFactors(); fail(r.error); return r.data!.totp.find(x => x.status === 'verified')?.id ?? null; },
  async twoStepStart() { const l = await sb!.auth.mfa.listFactors(); fail(l.error); for (const x of l.data!.all.filter(f => f.status === 'unverified')) await sb!.auth.mfa.unenroll({ factorId: x.id });
    const r = await sb!.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'EM Social AI' }); fail(r.error); return { factorId: r.data!.id, qr: r.data!.totp.qr_code, secret: r.data!.totp.secret }; },
  async twoStepVerify(factorId: string, code: string) { fail((await sb!.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, '') })).error); fail((await sb!.auth.refreshSession()).error); changed(); },
  async signOut() { cache.clear(); localStorage.removeItem(ME); await ready; if (sb) await sb.auth.signOut({ scope: 'local' }); localStorage.removeItem(KEY); changed(); },
};
