import { Link } from 'react-router-dom';
import { useApi } from './ui.tsx'; import { w } from './words.ts';
/** Festivals in the next 60 days, from the real calendar. One tap opens the design screen with that festival chosen (FCL-1). */
export function Upcoming({ id }: { id: string }) {
  const { data } = useApi<any>(`/businesses/${id}/festivals/upcoming?days=60`), t = w.upcoming; if (!data?.items?.length) return null;
  const when = (d: string, n: number) => n === 0 ? t.today : n === 1 ? t.tomorrow : t.inDays(n), nice = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return <section className="card grid gap-3" aria-label={t.title}><div><h2>{t.title}</h2><p className="text-quiet">{t.line}</p></div>
    <ul className="grid gap-2 sm:grid-cols-2">{data.items.map((f: any) => <li key={f.id + f.date} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3"><div className="flex items-center gap-3"><span className="inline-block size-8 shrink-0 rounded-full border border-line" style={{ background: f.swatch }} aria-hidden /><div><div className="font-medium">{f.label}</div><div className="text-quiet">{nice(f.date)} · {when(f.date, f.in_days)}{f.how === 'moon' ? ' · ' + t.checkMoon : ''}</div></div></div><Link className="btn" to={`/b/${id}/content/design?festival=${f.id}`}>{t.make}</Link></li>)}</ul>
    <p className="text-quiet">{t.note}</p></section>;
}
