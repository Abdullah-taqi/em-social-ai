import { useEffect, useRef, useState } from 'react'; import { Link } from 'react-router-dom';
import { api } from './api.ts'; import { Loading, useApi } from './ui.tsx'; import { w } from './words.ts';
// Previews are made one or two at a time so a page of sixteen does not flood the server. Each is made only when it comes into view, and kept for the visit.
const cache = new Map<string, string>(); let active = 0; const waiting: (() => void)[] = [];
const turn = (fn: () => Promise<void>) => new Promise<void>(done => { const go = () => { active++; fn().finally(() => { active--; waiting.shift()?.(); done(); }); }; active < 2 ? go() : waiting.push(go); });
function Card({ id, f, photo, look, date }: { id: string; f: any; photo?: string; look: string; date?: string }) {
  const key = `${id}|${f.id}|${photo}|${look}`, [img, setImg] = useState(cache.get(key) ?? ''), [bad, setBad] = useState(false), ref = useRef<HTMLAnchorElement>(null), t = w.designs;
  useEffect(() => { if (img || !photo || !ref.current) return; let gone = false;
    const o = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; o.disconnect(); turn(async () => { if (gone) return; try { const r = await api(`/businesses/${id}/designs/preview`, 'POST', { festival: f.id, look, format: 'feed', media_id: photo }); cache.set(key, r.image); if (!gone) setImg(r.image); } catch { if (!gone) setBad(true); } }); }, { rootMargin: '200px' });
    o.observe(ref.current); return () => { gone = true; o.disconnect(); }; }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <li><Link ref={ref} to={`/b/${id}/content/design?festival=${f.id}`} className="card card-link grid gap-2 p-3"><div className="relative aspect-[4/5] overflow-hidden rounded-lg" style={{ background: f.swatch }}>
      {img ? <img src={img} alt="" className="size-full object-cover" /> : <div className="grid size-full place-items-center p-3 text-center font-semibold text-white">{bad || !photo ? f.greeting : <span className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-sm text-brand"><span className="spin" aria-hidden />{t.loading}</span>}</div>}</div>
    <div><div className="font-semibold">{f.label}</div>{date && <div className="text-sm text-quiet">{t.next}: {new Date(date + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</div>}</div><span className="btn btn-main min-h-10 justify-self-start">{t.make}</span></Link></li>;
}
/** All festival designs in one place (DSN-9): no need to start a new post first. */
export function Designs({ id }: { id: string }) {
  const { data: opt, error, reload } = useApi<any>(`/businesses/${id}/designs/options`), { data: media } = useApi<any>(`/businesses/${id}/media`), { data: up } = useApi<any>(`/businesses/${id}/festivals/upcoming?days=400`), t = w.designs;
  if (!opt || !media) return <Loading error={error} retry={reload} />;
  const photo = (media.items ?? []).find((m: any) => m.media_type === 'image' && !/^(Post|Story|Reel) design:/.test(m.original_name ?? ''))?.id as string | undefined, when = new Map<string, string>((up?.items ?? []).map((x: any) => [x.id, x.date]));
  const order = [...opt.festivals].sort((a: any, b: any) => (when.get(a.id) ?? '9').localeCompare(when.get(b.id) ?? '9'));
  return <><div><h2>{t.title}</h2><p className="text-quiet">{t.line}</p></div>
    {!photo && <p className="rounded-lg bg-brand-soft px-4 py-3">{t.noPhotos} <Link className="link" to={`/b/${id}/media`}>{t.addPhotos}</Link></p>}
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{order.map((f: any) => <Card key={f.id} id={id} f={f} photo={photo} look={opt.suggested_look ?? 'classic'} date={when.get(f.id)} />)}</ul></>;
}
