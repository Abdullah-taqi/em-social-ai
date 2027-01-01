import { useState, type FormEvent } from 'react'; import { api } from './api.ts'; import { day, Field, Loading, Problem, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
// What the AI should know about the business (BRD-1 to BRD-4). Plain words; nothing here changes permissions or settings.
const split = (v: FormDataEntryValue | null) => String(v ?? '').split(/[,\n]/).map(x => x.trim()).filter(Boolean);
export function Brand({ id }: { id: string }) {
  const t = w.brand, { data, error, reload } = useApi(`/businesses/${id}/brand`), a = useAction(), b = useAction(), [saved, setSaved] = useState(''), [text, setText] = useState<string>();
  if (!data) return <Loading error={error} retry={reload} />;
  const p = data.profile, join = (x: string[]) => (x ?? []).join(', ');
  const saveProfile = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), one = (k: string) => String(f.get(k) ?? '').trim() || null; setSaved('');
    a.run(() => api(`/businesses/${id}/brand`, 'PUT', { tone: one('tone'), visual_style: one('visual_style'), caption_style: one('caption_style'), languages: split(f.get('languages')), words_to_use: split(f.get('use')), words_to_avoid: split(f.get('avoid')), restricted_topics: split(f.get('topics')) })).then(ok => { if (ok) { setSaved('profile'); reload(); } }); };
  const current = text ?? data.instructions;
  return <>
    <form className="card grid gap-5 p-5 sm:p-7" onSubmit={saveProfile} onChange={() => setSaved('')}><div><h2>{t.title}</h2><p className="text-quiet">{t.line}</p></div>
      <div className="grid gap-5 md:grid-cols-2"><Field label={t.tone} hint={t.toneHint} name="tone" defaultValue={p.tone ?? ''} maxLength={300} /><Field label={t.look} hint={t.lookHint} name="visual_style" defaultValue={p.visual_style ?? ''} maxLength={300} /></div>
      <Field label={t.captions} hint={t.captionsHint} name="caption_style" defaultValue={p.caption_style ?? ''} maxLength={300} />
      <div className="grid gap-5 md:grid-cols-2"><Field label={t.languages} hint={t.listHint} name="languages" defaultValue={join(p.languages)} /><Field label={t.use} hint={t.listHint} name="use" defaultValue={join(p.words_to_use)} /></div>
      <div className="grid gap-5 md:grid-cols-2"><Field label={t.avoid} hint={t.listHint} name="avoid" defaultValue={join(p.words_to_avoid)} /><Field label={t.topics} hint={t.topicsHint} name="topics" defaultValue={join(p.restricted_topics)} /></div>
      <Problem error={a.error} /><div className="flex items-center gap-4"><button className="btn btn-main" disabled={a.busy}>{t.save}</button>{saved === 'profile' && <span role="status" className="font-semibold text-good">{w.business.saved}</span>}</div></form>
    <section className="card grid gap-4 p-5 sm:p-7"><div><h2>{t.instrTitle}</h2><p className="text-quiet">{t.instrLine}</p></div>
      <Field label={t.instrLabel}>{i => <textarea id={i} rows={7} maxLength={5000} value={current} placeholder={t.instrExample} onChange={e => { setText(e.target.value); setSaved(''); }} />}</Field>
      <Problem error={b.error} /><div className="flex items-center gap-4"><button className="btn btn-main" disabled={b.busy || !current.trim() || current === data.instructions} onClick={() => b.run(() => api(`/businesses/${id}/instructions`, 'POST', { body: current })).then(ok => { if (ok) { setSaved('instr'); setText(undefined); reload(); } })}>{t.instrSave}</button>{saved === 'instr' && <span role="status" className="font-semibold text-good">{w.business.saved}</span>}</div>
      {data.versions.length > 1 && <details><summary className="cursor-pointer font-semibold">{t.older}</summary><ul className="mt-2 divide-y divide-line">{data.versions.slice(1).map((v: any) => <li key={v.version} className="flex flex-wrap items-center justify-between gap-3 py-2"><span className="min-w-0 break-words">{day(v.created_at)}: <span className="text-quiet">{v.preview}</span></span>
        <button className="btn" disabled={b.busy} onClick={() => b.run(() => api(`/businesses/${id}/instructions/${v.version}/restore`, 'POST')).then(ok => { if (ok) { setText(undefined); reload(); } })}>{t.restore}</button></li>)}</ul></details>}</section>
    <section className="card p-5 sm:p-7"><h2>{t.learned}</h2><p className="mt-2">{p.ai_summary || t.learnedEmpty}</p>{p.learned_summary && <p className="mt-2">{p.learned_summary}</p>}<p className="mt-2 text-sm text-quiet">{t.learnedNote}</p></section></>;
}
