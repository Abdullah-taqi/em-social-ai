import { useEffect, useRef, useState } from 'react'; import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from './api.ts'; import { Thumb } from './Media.tsx'; import { Loading, Problem, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
const KIND: Record<string, string> = { feed: 'image', story: 'story', reel: 'reel' };   // the post type that goes with each size
/** Festival design (NAT-2): a photo from Media inside a festive frame. The business name and tagline are read from the business, never typed here. */
export function Design({ id }: { id: string }) {
  const t = w.design, go = useNavigate(), a = useAction(), { data: media, error, reload } = useApi(`/businesses/${id}/media`), { data: opt } = useApi(`/businesses/${id}/designs/options`);
  const [pick, setPick] = useState(''), [params] = useSearchParams(), [fest, setFest] = useState(params.get('festival') ?? 'diwali'), [look, setLook] = useState('classic'), [format, setFormat] = useState('feed'), [img, setImg] = useState(''), [wait, setWait] = useState(false), [perr, setPerr] = useState(''), seq = useRef(0);
  const photos = (media?.items ?? []).filter((m: any) => m.media_type === 'image' && !/^(Post|Story|Reel) design:/.test(m.original_name ?? ''));
  useEffect(() => { if (opt?.suggested_look) setLook(opt.suggested_look); }, [opt?.suggested_look]);   // start from the look this business has liked
  useEffect(() => { if (!pick && photos[0]) setPick(photos[0].id); }, [photos.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pick) return; const n = ++seq.current; setWait(true); setPerr('');
    const h = setTimeout(() => api(`/businesses/${id}/designs/preview`, 'POST', { festival: fest, look, format, media_id: pick }).then(r => { if (n === seq.current) { setImg(r.image); setWait(false); } }, e => { if (n === seq.current) { setPerr(e.message); setWait(false); } }), 350);
    return () => clearTimeout(h); }, [id, pick, fest, look, format]);
  if (!media || !opt) return <Loading error={error} retry={reload} />;
  const save = (then: 'post' | 'media') => a.run(async () => { const r = await api(`/businesses/${id}/designs`, 'POST', { festival: fest, look, format, media_id: pick }); reload(); go(then === 'post' ? `/b/${id}/content/new?photo=${r.id}&kind=${KIND[format]}` : `/b/${id}/media`); });
  const Pill = ({ on, children, ...p }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" aria-pressed={on} className={'btn ' + (on ? 'btn-main' : '')} {...p}>{children}</button>;
  return <><Link className="link" to={`/b/${id}/content/new`}>← {t.back}</Link><h1>{t.title}</h1><p className="max-w-xl text-quiet">{t.line}</p>
    {!photos.length ? <section className="card max-w-xl grid gap-3"><p>{t.noPhotos}</p><div><Link className="btn btn-main" to={`/b/${id}/media`}>{t.toMedia}</Link></div></section> :
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]"><section className="card grid gap-5">
      <div><h2>{t.photo}</h2><ul className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">{photos.slice(0, 24).map((m: any) => <li key={m.id}><button type="button" aria-label={m.original_name || t.photo} aria-pressed={pick === m.id} onClick={() => setPick(m.id)} className={'block aspect-square w-full overflow-hidden rounded-lg border-2 ' + (pick === m.id ? 'border-brand' : 'border-transparent')}><Thumb m={m} className="size-full" /></button></li>)}</ul></div>
      <div><h2>{t.festival}</h2><div className="mt-2 flex flex-wrap gap-2">{opt.festivals.map((f: any) => <Pill key={f.id} on={fest === f.id} onClick={() => setFest(f.id)}><span className="mr-2 inline-block size-4 rounded-full border border-line align-middle" style={{ background: f.swatch }} />{f.label}</Pill>)}</div><p className="mt-2 text-quiet">{t.greetingIs(opt.festivals.find((f: any) => f.id === fest)?.greeting ?? '')}</p></div>
      <div><h2>{t.colour}</h2><div className="mt-2 flex flex-wrap gap-2">{Object.entries(t.looks).map(([k, v]) => <Pill key={k} on={look === k} onClick={() => setLook(k)}><span className="mr-2 inline-block size-4 rounded-full border border-line align-middle" style={{ background: opt.looks[k] }} />{v as string}{opt.liked_looks?.includes(k) && <span className="ml-2 text-sm text-good">{t.likedLook}</span>}{opt.avoid_looks?.includes(k) && <span className="ml-2 text-sm text-bad">{t.skippedLook}</span>}</Pill>)}</div><p className="mt-2 text-quiet">{opt.theme_colour ? t.usesColour : t.noColour} <Link className="link" to={`/b/${id}/business`}>{t.change}</Link></p></div>
      <div><h2>{t.size}</h2><div className="mt-2 flex flex-wrap gap-2">{Object.entries(opt.sizes).map(([k, v]: [string, any]) => <Pill key={k} on={format === k} onClick={() => setFormat(k)}>{v.label}</Pill>)}</div><p className="mt-2 text-quiet">{(opt.sizes as any)[format].size}. {format === 'reel' ? t.reelNote : t.stillNote}</p></div>
      <p className="rounded-lg bg-brand-soft px-3 py-2">{t.fromBusiness(opt.name, opt.tagline)}</p>
      <Problem error={a.error} />
      <div className="flex flex-wrap gap-3"><button className="btn btn-main" disabled={a.busy || !pick || wait} onClick={() => save('post')}>{t.use}</button><button className="btn" disabled={a.busy || !pick || wait} onClick={() => save('media')}>{t.saveOnly}</button></div></section>
    <aside className="card order-first grid gap-2 lg:sticky lg:top-4 lg:order-none" aria-live="polite"><h2>{t.preview}</h2>{perr ? <p className="text-bad">{perr}</p> : img ? <img src={img} alt={t.previewAlt} className={'w-full rounded-lg ' + (wait ? 'opacity-50' : '')} /> : <p className="text-quiet">{t.making}</p>}<p className="text-quiet">{t.note}</p></aside></div>}</>;
}
