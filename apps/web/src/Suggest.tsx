import { useState } from 'react'; import { Link, useNavigate } from 'react-router-dom';
import { api } from './api.ts'; import { Thumb } from './Media.tsx'; import { Field, Loading, Problem, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
const KIND: Record<string, string> = { image: 'feed', story: 'story', reel: 'reel' };   // the picture size that goes with each post type
/** Suggest a post (DSN-12): describe it, and we write the words, make the picture, and open it for checking. Nothing is posted here. */
export function Suggest({ id }: { id: string }) {
  const t = w.suggest, a = useAction(), go = useNavigate(), { data: media, error, reload } = useApi<any>(`/businesses/${id}/media`), { data: st } = useApi<any>(`/businesses/${id}/ai/status`), { data: opt } = useApi<any>(`/businesses/${id}/designs/options`);
  const [idea, setIdea] = useState(''), [kind, setKind] = useState('image'), [pick, setPick] = useState(''), [headline, setHeadline] = useState(''), [caption, setCaption] = useState(''), [step, setStep] = useState(-1), [ai, setAi] = useState(true);
  if (!media || !st || !opt) return <Loading error={error} retry={reload} />;
  const photos = (media.items ?? []).filter((m: any) => m.media_type === 'image' && !/^(Post|Story|Reel) design:/.test(m.original_name ?? '')), useAi = ai && st.ready && st.enabled, chosen = pick || photos[0]?.id || '';
  const make = () => a.run(async () => {
    if (!chosen) throw new Error(t.needPhoto); if (!useAi && caption.trim().length < 3) throw new Error(t.needWords);
    let hook = '', words = caption.trim(), cta = '', tags = ''; setStep(0);
    if (useAi) { const r = await api(`/businesses/${id}/ai/write`, 'POST', { idea: idea.trim(), format: kind, request: crypto.randomUUID() }); hook = r.hook; words = r.caption; cta = r.cta; tags = r.hashtags.split(' ').filter(Boolean).map((h: string) => '#' + h).join(' '); }
    setStep(1); const text = headline.trim() || (hook.length <= 30 ? hook : '');
    const d = await api(`/businesses/${id}/designs`, 'POST', { festival: 'custom', headline: text, look: opt.suggested_look ?? 'classic', format: KIND[kind], media_id: chosen });
    setStep(2); const c = await api(`/businesses/${id}/content`, 'POST', { format: kind, hook, caption: words, cta, hashtags: tags, when: null, submit: false });
    const v = (await api(`/content/${c.id}/media`, 'PUT', { expected: 1, assets: [d.id] })).version; void v; await api(`/content/${c.id}/submit`, 'POST'); go(`/b/${id}/content/${c.id}`);
  }).finally(() => setStep(-1));
  return <><Link className="link" to={`/b/${id}/content/new`}>← {w.design.back}</Link><div><h1>{t.title}</h1><p className="mt-1 max-w-xl text-quiet">{t.line}</p></div>
    {!photos.length ? <section className="card grid max-w-xl gap-3"><p>{t.noPhotos}</p><div><Link className="btn btn-main" to={`/b/${id}/media`}>{t.addPhotos}</Link></div></section> :
    <form className="card grid max-w-2xl gap-5 p-5 sm:p-7" onSubmit={e => { e.preventDefault(); make(); }}>
      <Field label={t.idea} hint={t.ideaHint}>{i => <textarea id={i} rows={3} maxLength={1000} value={idea} onChange={e => setIdea(e.target.value)} required={useAi} />}</Field>
      <div><h2>{t.type}</h2><div className="mt-2 flex flex-wrap gap-2">{Object.entries(t.types).map(([k, v]) => <button key={k} type="button" aria-pressed={kind === k} className={'btn ' + (kind === k ? 'btn-main' : '')} onClick={() => setKind(k)}>{v}</button>)}</div></div>
      <div><h2>{t.photo}</h2><ul className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">{photos.slice(0, 24).map((m: any) => <li key={m.id}><button type="button" aria-label={m.original_name || t.photo} aria-pressed={chosen === m.id} onClick={() => setPick(m.id)} className={'block aspect-square w-full overflow-hidden rounded-lg border-2 ' + (chosen === m.id ? 'border-brand' : 'border-transparent')}><Thumb m={m} className="size-full" /></button></li>)}</ul></div>
      <Field label={t.headline} hint={t.headlineHint} name="headline" maxLength={30} value={headline} onChange={(e: any) => setHeadline(e.target.value)} />
      {st.ready && st.enabled ? <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" checked={ai} onChange={e => setAi(e.target.checked)} /><span>{t.aiOn}</span></label> : null}
      {!useAi && <Field label={t.caption} hint={!st.ready || !st.enabled ? t.captionHint : undefined}>{i => <textarea id={i} rows={5} maxLength={2200} value={caption} onChange={e => setCaption(e.target.value)} />}</Field>}
      <Problem error={a.error} /><div className="grid gap-3"><button className="btn btn-main justify-self-start" disabled={a.busy}>{a.busy && <span className="spin mr-2" aria-hidden />}{a.busy ? t.steps[Math.max(0, step)] : t.make}</button>
        {a.busy && <p role="status" className="flex items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 font-semibold text-brand"><span className="spin" aria-hidden />{t.steps[Math.max(0, step)]}</p>}<p className="text-quiet">{t.next}</p></div></form>}</>;
}
