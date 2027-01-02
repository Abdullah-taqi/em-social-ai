import { useEffect, useRef, useState } from 'react'; import { Link, useNavigate } from 'react-router-dom';
import { api } from './api.ts'; import { Thumb } from './Media.tsx'; import { Loading, Problem, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
const COLOURS: Record<string, string> = { maroon: '#7d1626', midnight: '#1f3270', cream: '#f5dcab' };
/** Festival design (NAT-2): a photo from Media inside a festive frame. The business name and tagline are read from the business, never typed here. */
export function Design({ id }: { id: string }) {
  const t = w.design, go = useNavigate(), a = useAction(), { data: media, error, reload } = useApi(`/businesses/${id}/media`), { data: biz } = useApi(`/businesses/${id}`);
  const [pick, setPick] = useState(''), [greet, setGreet] = useState(t.greetings[0]), [palette, setPalette] = useState('maroon'), [format, setFormat] = useState('feed'), [img, setImg] = useState(''), [wait, setWait] = useState(false), [perr, setPerr] = useState(''), seq = useRef(0);
  const photos = (media?.items ?? []).filter((m: any) => m.media_type === 'image' && !/^(Post|Story) design:/.test(m.original_name ?? ''));
  useEffect(() => { if (!pick && photos[0]) setPick(photos[0].id); }, [photos.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pick) return; const n = ++seq.current; setWait(true); setPerr('');
    const h = setTimeout(() => api(`/businesses/${id}/designs/preview`, 'POST', { template: 'diwali', palette, format, headline: greet, media_id: pick }).then(r => { if (n === seq.current) { setImg(r.image); setWait(false); } }, e => { if (n === seq.current) { setPerr(e.message); setWait(false); } }), 350);
    return () => clearTimeout(h); }, [id, pick, greet, palette, format]);
  if (!media || !biz) return <Loading error={error} retry={reload} />;
  const save = (then: 'post' | 'media') => a.run(async () => { const r = await api(`/businesses/${id}/designs`, 'POST', { template: 'diwali', palette, format, headline: greet, media_id: pick }); reload(); go(then === 'post' ? `/b/${id}/content/new?photo=${r.id}` : `/b/${id}/media`); });
  const Pill = ({ on, children, ...p }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" aria-pressed={on} className={'btn ' + (on ? 'btn-main' : '')} {...p}>{children}</button>;
  return <><Link className="link" to={`/b/${id}/content/new`}>← {t.back}</Link><h1>{t.title}</h1><p className="max-w-xl text-quiet">{t.line}</p>
    {!photos.length ? <section className="card max-w-xl grid gap-3"><p>{t.noPhotos}</p><div><Link className="btn btn-main" to={`/b/${id}/media`}>{t.toMedia}</Link></div></section> :
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]"><section className="card grid gap-5">
      <div><h2>{t.photo}</h2><ul className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">{photos.slice(0, 24).map((m: any) => <li key={m.id}><button type="button" aria-label={m.original_name || t.photo} aria-pressed={pick === m.id} onClick={() => setPick(m.id)} className={'block aspect-square w-full overflow-hidden rounded-lg border-2 ' + (pick === m.id ? 'border-brand' : 'border-transparent')}><Thumb m={m} className="size-full" /></button></li>)}</ul></div>
      <div><h2>{t.greeting}</h2><div className="mt-2 flex flex-wrap gap-2">{t.greetings.map((g: string) => <Pill key={g} on={greet === g} onClick={() => setGreet(g)}>{g}</Pill>)}</div></div>
      <div><h2>{t.colour}</h2><div className="mt-2 flex flex-wrap gap-2">{Object.entries(t.colours).map(([k, v]) => <Pill key={k} on={palette === k} onClick={() => setPalette(k)}><span className="mr-2 inline-block size-4 rounded-full border border-line align-middle" style={{ background: COLOURS[k] }} />{v as string}</Pill>)}</div></div>
      <div><h2>{t.size}</h2><div className="mt-2 flex flex-wrap gap-2"><Pill on={format === 'feed'} onClick={() => setFormat('feed')}>{t.feed}</Pill><Pill on={format === 'story'} onClick={() => setFormat('story')}>{t.story}</Pill></div></div>
      <p className="rounded-lg bg-brand-soft px-3 py-2">{t.fromBusiness(biz.name, biz.tagline)} <Link className="link" to={`/b/${id}/business`}>{t.change}</Link></p>
      <Problem error={a.error} />
      <div className="flex flex-wrap gap-3"><button className="btn btn-main" disabled={a.busy || !pick || wait} onClick={() => save('post')}>{t.use}</button><button className="btn" disabled={a.busy || !pick || wait} onClick={() => save('media')}>{t.saveOnly}</button></div></section>
    <aside className="card order-first grid gap-2 lg:sticky lg:top-4 lg:order-none" aria-live="polite"><h2>{t.preview}</h2>{perr ? <p className="text-bad">{perr}</p> : img ? <img src={img} alt={t.previewAlt} className={'w-full rounded-lg ' + (wait ? 'opacity-50' : '')} /> : <p className="text-quiet">{t.making}</p>}<p className="text-quiet">{t.note}</p></aside></div>}</>;
}
