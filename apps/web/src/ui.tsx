import { useCallback, useEffect, useId, useState, type ReactNode, type InputHTMLAttributes } from 'react';
import { api, peek } from './api.ts'; import { w } from './words.ts';
/** Shows what was seen last time at once, and quietly fetches the latest. */
export function useApi<T = any>(path: string) {
  const [s, set] = useState<{ data?: T; error?: string; path?: string }>({});
  const load = useCallback(() => { let live = true; api<T>(path).then(data => live && set({ data, path }), e => live && set({ error: e.message, path })); return () => { live = false; }; }, [path]);
  useEffect(() => { const c = peek(path); if (c && Date.now() - c.at < 2000) return; return load(); }, [load, path]);
  const hit = peek<T>(path), cur = s.path === path ? s : hit ? { data: hit.data, error: undefined } : {};
  return { data: cur.data, error: cur.error, reload: load };
}
export const Skeleton = ({ className = '' }: { className?: string }) => <div aria-hidden className={'skeleton ' + className} />;
export function Loading({ error, retry }: { error?: string; retry?: () => void }) {
  return error ? <div className="card max-w-lg space-y-3" role="alert"><p>{error}</p>{retry && <button className="btn" onClick={retry}>{w.common.retry}</button>}</div>
    : <div role="status" className="grid gap-4"><span className="sr-only">{w.common.loading}</span><Skeleton className="h-9 w-56" /><div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div><Skeleton className="h-40 max-w-3xl" /></div>;
}
export function Field({ label, hint, bad, children, ...p }: { label: string; hint?: string; bad?: boolean; children?: (id: string) => ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>) {
  const id = useId();
  return <div className="space-y-1.5"><label htmlFor={id} className="block font-semibold">{label}</label>{children ? children(id) : <input id={id} aria-invalid={bad || undefined} aria-describedby={hint ? id + 'h' : undefined} className={bad ? 'border-bad!' : ''} {...p} />}{hint && <p id={id + 'h'} className="text-sm text-quiet">{hint}</p>}</div>;
}
const tones = { good: 'bg-good-soft text-good', warn: 'bg-warn-soft text-warn', bad: 'bg-bad-soft text-bad', plain: 'bg-[#edf0f5] text-ink' };
export const Tag = ({ tone = 'plain', children }: { tone?: keyof typeof tones; children: ReactNode }) => <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-semibold ${tones[tone]}`}><i aria-hidden className="size-1.5 rounded-full bg-current opacity-70" />{children}</span>;
/** Runs one action at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<{ message: string; fields?: string[]; code?: string }>();
  const run = async (f: () => Promise<unknown>) => { if (busy) return false; setBusy(true); setError(undefined); try { await f(); return true; } catch (e: any) { setError({ message: e.message, fields: e.fields, code: e.code }); return false; } finally { setBusy(false); } };
  return { busy, error, run, bad: (f: string) => error?.fields?.includes(f) };
}
export const Problem = ({ error }: { error?: { message: string } }) => error ? <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-bad">{error.message}</p> : null;
export const day = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

// ---------- Icons and logo ----------
const ICONS: Record<string, string> = {
  download: 'M12 4v11m0 0-4-4m4 4 4-4M5 20h14',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  star: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.400 9.300l6-.7z',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', content: 'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', media: 'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3L20 16', business: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M10 20v-5h4v5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6', all: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', admin: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  bell: 'M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2 2 0 0 0 4 0',
  more: 'M5 12h.01M12 12h.01M19 12h.01', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', arrow: 'M5 12h14M13 6l6 6-6 6', clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  send: 'M21 3 3 10.5l7 2.5 2.5 7zM21 3 10 13', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', logout: 'M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9',
  alert: 'M12 4l9 16H3zM12 10v4M12 17h.01', pencil: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', trend: 'M3 17l6-6 4 4 8-8M15 7h6v6', chevron: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6', updown: 'M8 9l4-4 4 4M8 15l4 4 4-4', left: 'M15 6l-6 6 6 6', panel: 'M4 5h16v14H4zM9 5v14', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M7 14h10', pause: 'M8 5v14M16 5v14', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6',
};
export const Icon = ({ name, className = 'size-5' }: { name: keyof typeof ICONS | string; className?: string }) => <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" className={className}><path d={ICONS[name] ?? ''} /></svg>;
/** The mark is drawn in code so it is crisp at any size and needs no extra download. See brand/ for the files. */
export const Mark = ({ className = 'size-9', tile = '#4F46E5', ink = '#fff', dot = '#C4B5FD' }: { className?: string; tile?: string; ink?: string; dot?: string }) => <svg aria-hidden viewBox="0 0 64 64" className={className}><rect width="64" height="64" rx="16" fill={tile} /><g fill="none" stroke={ink} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"><path d="M14 19h15M14 32h11M14 45h15M14 19v26" /><path d="M36 45V22l8 12 8-12v23" /></g><circle cx="52" cy="14" r="4.5" fill={dot} /></svg>;
export const Logo = ({ light = false, className = '' }: { light?: boolean; className?: string }) => <span className={'inline-flex items-center gap-2.5 font-head text-[1.3rem] leading-none tracking-tight whitespace-nowrap ' + className}>
  <Mark className="size-9 shrink-0" tile={light ? '#fff' : '#4F46E5'} ink={light ? '#4F46E5' : '#fff'} dot={light ? '#7C3AED' : '#C4B5FD'} /><span className={light ? 'text-white' : 'text-ink'}><span className="font-medium">EM </span><span className="font-extrabold">Social</span> <span className={'font-medium ' + (light ? 'text-[#c4b5fd]' : 'text-[#7c3aed]')}>AI</span></span></span>;
