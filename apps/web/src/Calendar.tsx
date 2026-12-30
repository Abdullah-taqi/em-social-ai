import { useEffect, useState } from 'react'; import { Link } from 'react-router-dom';
import { Icon, Loading, Tag, useApi } from './ui.tsx'; import { w } from './words.ts'; import { Card, dayKey } from './Content.tsx';
// Plain calendar dates ("2027-01-05") are moved with UTC arithmetic so no device time zone can shift them.
const add = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monday = (d: string) => add(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const label = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'));
const clock = (iso: string, tz: string) => new Intl.DateTimeFormat('en-IN', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
const DOT: Record<string, string> = { published: 'bg-good', approved: 'bg-good', pending_approval: 'bg-warn', scheduled: 'bg-brand', publishing: 'bg-brand', failed: 'bg-bad', rejected: 'bg-bad', needs_review: 'bg-bad' };
const dot = (s: string) => DOT[s] ?? 'bg-quiet';
const text = (c: any) => (c.hook || c.caption || w.content.noText) as string;
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function Calendar({ id }: { id: string }) {
  const { data: b } = useApi(`/businesses/${id}`), [view, setView] = useState<'week' | 'month'>('month'), [at, setAt] = useState<string>(), [pick, setPick] = useState<string>(), t = w.calendar;
  const tz: string | undefined = b?.timezone, today = tz ? dayKey(new Date().toISOString(), tz) : undefined, anchor = at ?? today;
  const first = anchor ? (view === 'week' ? monday(anchor) : monday(anchor.slice(0, 8) + '01')) : '';
  const monthStart = anchor ? anchor.slice(0, 8) + '01' : '', lead = monthStart ? (new Date(monthStart + 'T00:00:00Z').getUTCDay() + 6) % 7 : 0, dim = anchor ? new Date(Date.UTC(+anchor.slice(0, 4), +anchor.slice(5, 7), 0)).getUTCDate() : 30, weeks = Math.ceil((lead + dim) / 7), days = view === 'week' ? 7 : 42;
  const { data, error, reload } = useApi<any[]>(first ? `/businesses/${id}/calendar?start=${first}&days=${days}` : `/businesses/${id}`);
  const ready = !!tz && !!today && !!anchor && Array.isArray(data);
  const month = (d: string, n: number) => { const x = new Date(d.slice(0, 8) + '01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10); };
  const step = (n: number) => { if (!anchor) return; setAt(view === 'week' ? add(anchor, 7 * n) : month(anchor, n)); setPick(undefined); };
  useEffect(() => { const on = (e: KeyboardEvent) => { const el = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else if (e.key.toLowerCase() === 't') { setAt(today); setPick(undefined); } }; addEventListener('keydown', on); return () => removeEventListener('keydown', on); });
  if (!ready) return <Loading error={error} retry={reload} />;
  const by: Record<string, any[]> = {}; for (const c of data) (by[dayKey(c.scheduled_at, tz)] ??= []).push(c);
  const range = view === 'week' ? `${label(first, { day: 'numeric', month: 'short' })} – ${label(add(first, 6), { day: 'numeric', month: 'short', year: 'numeric' })}` : label(anchor, { month: 'long', year: 'numeric' });
  const sel = pick ?? (anchor.slice(0, 7) === today.slice(0, 7) ? today : monthStart), selPosts = by[sel] ?? [];
  const nav = <div className="flex flex-wrap items-center gap-2">
    <div className="flex items-center rounded-xl border border-line bg-white shadow-[0_1px_1px_rgb(17_24_39/.04)]"><button className="grid size-11 place-items-center rounded-l-xl text-quiet transition-colors hover:bg-brand-soft hover:text-brand" onClick={() => step(-1)} aria-label={t.prev} title="←"><Icon name="left" /></button><button className="grid size-11 place-items-center rounded-r-xl border-l border-line text-quiet transition-colors hover:bg-brand-soft hover:text-brand" onClick={() => step(1)} aria-label={t.next} title="→"><Icon name="chevron" /></button></div>
    <button className="btn" onClick={() => { setAt(today); setPick(undefined); }} title="T">{t.today}</button>
    <div className="ml-auto flex rounded-xl border border-line bg-white p-1" role="tablist">{(['week', 'month'] as const).map(k => <button key={k} role="tab" aria-selected={view === k} className={`min-h-9 rounded-lg px-4 font-semibold transition-colors ${view === k ? 'bg-brand text-white shadow-sm' : 'text-quiet hover:text-brand'}`} onClick={() => setView(k)}>{t[k]}</button>)}</div></div>;
  return <><div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1"><div><h1>{t.title}</h1><p className="mt-1 font-head text-xl font-bold text-brand">{range}</p></div><p className="hidden text-sm text-quiet md:block"><kbd>←</kbd> <kbd>→</kbd> <kbd>T</kbd></p></div>{nav}
    {!data.length && <div className="card flex items-center gap-3 border-dashed"><Icon name="calendar" className="size-6 shrink-0 text-brand" /><div><h2 className="text-base">{t.empty}</h2><p className="text-quiet">{t.line}</p></div></div>}
    {view === 'month' ? <>
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card" role="grid" aria-label={range}>
        <div className="grid grid-cols-7 border-b border-line bg-[#f3f4fa]" role="row">{WEEK.map(x => <b key={x} role="columnheader" className="py-2.5 text-center text-xs font-bold tracking-wide text-quiet uppercase"><span className="sm:hidden">{x[0]}</span><span className="hidden sm:inline">{x}</span></b>)}</div>
        <div className="grid grid-cols-7">{Array.from({ length: weeks * 7 }, (_, i) => add(first, i)).map((d, i) => { const list = by[d] ?? [], inMonth = d.slice(0, 7) === anchor.slice(0, 7), isToday = d === today, on = d === sel;
          return <div key={d} role="gridcell" tabIndex={0} aria-selected={on} aria-label={`${label(d, { day: 'numeric', month: 'long' })}, ${list.length} ${list.length === 1 ? 'post' : 'posts'}`} onClick={() => setPick(d)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPick(d); } }}
            className={`group min-h-16 cursor-pointer border-line p-1.5 transition-colors sm:min-h-24 sm:p-2 ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${inMonth ? 'bg-white hover:bg-brand-soft/60' : 'bg-[#fafbfd] text-quiet/70 hover:bg-[#f3f4fa]'} ${on ? 'bg-brand-soft/70! ring-2 ring-brand ring-inset' : ''}`}>
            <span className={`grid size-7 place-items-center rounded-full text-sm font-semibold ${isToday ? 'bg-brand text-white' : ''}`}>{Number(d.slice(8))}</span>
            <div className="mt-1 hidden gap-1 sm:grid">{list.slice(0, 3).map(c => <Link key={c.id} to={`/b/${id}/content/${c.id}`} onClick={e => e.stopPropagation()} className="flex items-center gap-1.5 truncate rounded-md bg-white/90 px-1.5 py-1 text-xs font-semibold text-ink ring-1 ring-line transition-colors hover:ring-brand"><i className={`size-2 shrink-0 rounded-full ${dot(c.status)}`} /><span className="shrink-0 text-quiet">{clock(c.scheduled_at, tz)}</span><span className="hidden truncate 2xl:inline">{text(c)}</span></Link>)}
              {list.length > 3 && <span className="px-1.5 text-xs font-semibold text-brand">+{list.length - 3}<span className="hidden lg:inline"> {t.more}</span></span>}</div>
            <div className="mt-1 flex flex-wrap justify-center gap-0.5 sm:hidden">{list.slice(0, 4).map(c => <i key={c.id} className={`size-1.5 rounded-full ${dot(c.status)}`} />)}</div></div>; })}</div></div>
      <section className="grid gap-3"><h2>{label(sel, { weekday: 'long', day: 'numeric', month: 'long' })}{sel === today && <> <Tag tone="good">{t.today}</Tag></>}</h2>
        {selPosts.length ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{selPosts.map(c => <Card key={c.id} c={c} tz={tz} to={`/b/${id}/content/${c.id}`} />)}</div> : <p className="card text-quiet">{t.none}</p>}</section></>
    : <div className="grid gap-3 lg:grid-cols-7">{Array.from({ length: 7 }, (_, i) => add(first, i)).map(d => { const list = by[d] ?? [], isToday = d === today;
        return <section key={d} className={`grid content-start gap-2 rounded-2xl border bg-white p-3 shadow-card lg:min-h-72 ${isToday ? 'border-brand ring-1 ring-brand' : 'border-line'}`}>
          <header className="flex items-center gap-2.5 lg:block"><span className={`grid size-9 place-items-center rounded-full font-head text-lg font-extrabold ${isToday ? 'bg-brand text-white' : 'bg-[#f3f4fa]'}`}>{Number(d.slice(8))}</span><span className="text-sm font-bold tracking-wide text-quiet uppercase lg:mt-1 lg:block">{label(d, { weekday: 'short' })}{isToday && <> · {t.today}</>}</span></header>
          {list.length ? list.map(c => <Link key={c.id} to={`/b/${id}/content/${c.id}`} className="grid gap-1 rounded-xl border border-line p-2.5 transition-colors hover:border-brand hover:bg-brand-soft/50"><span className="flex items-center gap-1.5 text-xs font-bold text-quiet"><i className={`size-2 rounded-full ${dot(c.status)}`} />{clock(c.scheduled_at, tz)}<span className="ml-auto">{w.status[c.status] ?? c.status}</span></span><span className="line-clamp-3 break-words text-sm">{text(c)}</span></Link>) : <p className="text-sm text-quiet">{t.none}</p>}</section>; })}</div>}</>;
}
