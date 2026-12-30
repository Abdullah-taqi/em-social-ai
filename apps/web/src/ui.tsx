import { useCallback, useEffect, useId, useState, type ReactNode, type InputHTMLAttributes } from 'react';
import { api } from './api.ts'; import { w } from './words.ts';
export function useApi<T = any>(path: string) {
  const [s, set] = useState<{ data?: T; error?: string; path?: string }>({});
  const load = useCallback(() => { let live = true; api<T>(path).then(data => live && set({ data, path }), e => live && set({ error: e.message, path })); return () => { live = false; }; }, [path]);
  useEffect(load, [load]);
  return { data: s.path === path ? s.data : undefined, error: s.path === path ? s.error : undefined, reload: load };
}
export function Loading({ error, retry }: { error?: string; retry?: () => void }) {
  return error ? <div className="card max-w-lg space-y-3" role="alert"><p>{error}</p>{retry && <button className="btn" onClick={retry}>{w.common.retry}</button>}</div> : <p className="text-quiet" role="status">{w.common.loading}…</p>;
}
export function Field({ label, hint, bad, children, ...p }: { label: string; hint?: string; bad?: boolean; children?: (id: string) => ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>) {
  const id = useId();
  return <div className="space-y-1.5"><label htmlFor={id} className="block font-semibold">{label}</label>{children ? children(id) : <input id={id} aria-invalid={bad || undefined} aria-describedby={hint ? id + 'h' : undefined} className={bad ? 'border-bad!' : ''} {...p} />}{hint && <p id={id + 'h'} className="text-sm text-quiet">{hint}</p>}</div>;
}
const tones = { good: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', plain: 'bg-[#edf0f5] text-ink' };
export const Tag = ({ tone = 'plain', children }: { tone?: keyof typeof tones; children: ReactNode }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-semibold ${tones[tone]}`}>{children}</span>;
/** Runs one action at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<{ message: string; fields?: string[] }>();
  const run = async (f: () => Promise<unknown>) => { if (busy) return false; setBusy(true); setError(undefined); try { await f(); return true; } catch (e: any) { setError({ message: e.message, fields: e.fields }); return false; } finally { setBusy(false); } };
  return { busy, error, run, bad: (f: string) => error?.fields?.includes(f) };
}
export const Problem = ({ error }: { error?: { message: string } }) => error ? <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-bad">{error.message}</p> : null;
export const day = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
