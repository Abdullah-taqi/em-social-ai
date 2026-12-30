import { useState } from 'react'; import { Link } from 'react-router-dom';
import { Loading, Tag, useApi } from './ui.tsx'; import { w } from './words.ts'; import { Card, dayKey } from './Content.tsx';
// Plain calendar dates ("2027-01-05") are moved with UTC arithmetic so no device time zone can shift them.
const add = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monday = (d: string) => add(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const label = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...o }).format(new Date(d + 'T00:00:00Z'));
export function Calendar({ id }: { id: string }) {
  const { data: b } = useApi(`/businesses/${id}`), [view, setView] = useState<'week' | 'month'>('week'), [at, setAt] = useState<string>(), t = w.calendar;
  const tz: string | undefined = b?.timezone, today = tz ? dayKey(new Date().toISOString(), tz) : undefined, anchor = at ?? today;
  const first = anchor ? (view === 'week' ? monday(anchor) : monday(anchor.slice(0, 8) + '01')) : '', days = view === 'week' ? 7 : 42;
  const { data, error, reload } = useApi<any[]>(first ? `/businesses/${id}/calendar?start=${first}&days=${days}` : `/businesses/${id}`);
  if (!tz || !today || !anchor || !Array.isArray(data)) return <Loading error={error} retry={reload} />;
  const by: Record<string, any[]> = {}; for (const c of data) (by[dayKey(c.scheduled_at, tz)] ??= []).push(c);
  const month = (d: string, n: number) => { const x = new Date(d.slice(0, 8) + '01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10); };
  const step = (n: number) => setAt(view === 'week' ? add(anchor, 7 * n) : month(anchor, n));
  const range = view === 'week' ? `${label(first, { day: 'numeric', month: 'short' })} – ${label(add(first, 6), { day: 'numeric', month: 'short', year: 'numeric' })}` : label(anchor, { month: 'long', year: 'numeric' });
  return <><div className="flex flex-wrap items-center justify-between gap-3"><h1>{t.title}</h1><div className="flex gap-2" role="tablist">{(['week', 'month'] as const).map(k => <button key={k} role="tab" aria-selected={view === k} className={`btn ${view === k ? 'btn-main' : ''}`} onClick={() => setView(k)}>{t[k]}</button>)}</div></div>
    <div className="flex flex-wrap items-center gap-3"><button className="btn" onClick={() => step(-1)}>← {t.prev}</button><button className="btn" onClick={() => setAt(today)}>{t.today}</button><button className="btn" onClick={() => step(1)}>{t.next} →</button><p className="font-semibold">{range}</p></div>
    {!data.length && view === 'week' && <div className="card max-w-xl"><h2>{t.empty}</h2><p className="mt-2 text-quiet">{t.line}</p></div>}
    {view === 'week' ? <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 7 }, (_, i) => add(first, i)).map(d => <section key={d} className={`card grid content-start gap-3 ${d === today ? 'border-brand' : ''}`}><h2 className="text-base">{label(d, { weekday: 'long', day: 'numeric', month: 'short' })}{d === today && <> <Tag tone="good">{t.today}</Tag></>}</h2>
        {by[d]?.length ? by[d].map(c => <Card key={c.id} c={c} tz={tz} to={`/b/${id}/content/${c.id}`} />) : <p className="text-quiet">{t.none}</p>}</section>)}</div>
    : <div className="grid grid-cols-7 gap-1 text-center" role="grid">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <b key={i} className="py-1 text-sm text-quiet" role="columnheader">{x}</b>)}
        {Array.from({ length: 42 }, (_, i) => add(first, i)).map(d => { const n = by[d]?.length ?? 0, inMonth = d.slice(0, 7) === anchor.slice(0, 7);
          return <button key={d} role="gridcell" aria-label={`${label(d, { day: 'numeric', month: 'long' })}, ${n} ${n === 1 ? 'post' : 'posts'}`} onClick={() => { setAt(d); setView('week'); }} className={`min-h-14 rounded-lg border p-1 ${d === today ? 'border-brand' : 'border-line'} ${inMonth ? 'bg-white' : 'bg-transparent text-quiet'}`}><span className="block text-sm">{Number(d.slice(8))}</span>{n > 0 && <span className="mt-0.5 inline-block rounded-full bg-brand px-2 text-sm font-semibold text-white">{n}</span>}</button>; })}</div>}</>;
}
