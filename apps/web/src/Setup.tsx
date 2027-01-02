import { useState, type FormEvent } from 'react'; import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from './api.ts'; import { Field, Icon, Loading, Problem, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
import { Instagram, ThemeColour } from './Pages.tsx'; import { Media } from './Media.tsx'; import { WeeklyPlan } from './WeeklyPlan.tsx';
const split = (v: FormDataEntryValue | null) => String(v ?? '').split(/[,\n]/).map(x => x.trim()).filter(Boolean);
/** Guided first-time setup (ONB-11): one step at a time, one button each, skip and come back. Today (UX-15) always shows the next unfinished step. */
export function Setup({ id }: { id: string }) {
  const { data: b, error, reload } = useApi(`/businesses/${id}`), { data: brand, reload: reloadBrand } = useApi(`/businesses/${id}/brand`), [sp, setSp] = useSearchParams(), go = useNavigate(), a = useAction(), t = w.setup, n = t.names.length;
  if (!b || !brand) return <Loading error={error} retry={reload} />;
  const ok = [!!b.description, !!brand.profile.tone, !!b.plan_saved, b.connected > 0, b.photos > 0, !!b.has_approved];
  const first = ok.findIndex(x => !x), at = Math.min(Math.max(Number(sp.get('step') ?? (first < 0 ? 0 : first + 1)) - 1, 0), n - 1);
  const to = (i: number) => { if (i >= n) { go(`/b/${id}/home`); return; } setSp({ step: String(i + 1) }); reload(); reloadBrand(); scrollTo(0, 0); };
  const next = () => to(at + 1), p = brand.profile;
  const about = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); a.run(async () => { await api(`/businesses/${id}`, 'PATCH', { description: String(f.get('description') ?? ''), theme_colours: String(f.get('theme_colours') ?? '') }); next(); }); };
  const voice = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), one = (k: string) => String(f.get(k) ?? '').trim() || null;
    a.run(async () => { await api(`/businesses/${id}/brand`, 'PUT', { tone: one('tone'), visual_style: one('visual_style'), caption_style: p.caption_style ?? null, languages: p.languages ?? [], words_to_use: p.words_to_use ?? [], words_to_avoid: split(f.get('avoid')), restricted_topics: p.restricted_topics ?? [] }); next(); }); };
  const nav = (skip = true) => <div className="flex flex-wrap items-center gap-3">{at > 0 && <button type="button" className="btn" onClick={() => to(at - 1)}>{t.back}</button>}{skip && <button type="button" className="btn" onClick={next}>{t.skip}</button>}</div>;
  return <>
    <div><h1>{t.title}</h1><p className="mt-1 text-quiet">{t.line}</p></div>
    <div className="max-w-3xl"><p className="mb-2 font-semibold text-quiet">{t.step(at + 1, n)}: {t.names[at]}</p><div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={ok.filter(Boolean).length}><i style={{ width: `${(ok.filter(Boolean).length / n) * 100}%` }} /></div>
      <ol className="mt-3 flex flex-wrap gap-2">{t.names.map((name, i) => <li key={name}><button type="button" onClick={() => to(i)} aria-current={i === at ? 'step' : undefined} className={'btn min-h-10 rounded-full ' + (i === at ? 'btn-main' : ok[i] ? 'text-good' : '')}>{ok[i] ? <Icon name="check" className="size-4" /> : i + 1}<span className="sr-only xl:not-sr-only">{name}</span></button></li>)}</ol></div>
    <div className="grid max-w-3xl gap-5">
      {at === 0 && <form className="card grid gap-5 p-5 sm:p-7" onSubmit={about}><div><h2>{t.names[0]}</h2><p className="text-quiet">{t.aboutLine}</p></div>
        <Field label={t.description} hint={t.descriptionHint}>{i => <textarea id={i} name="description" rows={4} maxLength={2000} defaultValue={b.description ?? ''} required />}</Field><ThemeColour initial={b.theme_colours?.length ? b.theme_colours : b.theme_colour ? [b.theme_colour] : []} />
        <Problem error={a.error} /><div className="flex flex-wrap items-center gap-3"><button className="btn btn-main" disabled={a.busy}>{t.saveNext}</button>{nav()}</div></form>}
      {at === 1 && <form className="card grid gap-5 p-5 sm:p-7" onSubmit={voice}><div><h2>{t.names[1]}</h2><p className="text-quiet">{t.voiceLine}</p></div>
        <Field label={t.tone} hint={t.toneHint} name="tone" defaultValue={p.tone ?? ''} maxLength={300} required /><Field label={t.like} hint={t.likeHint} name="visual_style" defaultValue={p.visual_style ?? ''} maxLength={300} />
        <Field label={t.avoid} hint={t.avoidHint} name="avoid" defaultValue={(p.words_to_avoid ?? []).join(', ')} /><Problem error={a.error} /><div className="flex flex-wrap items-center gap-3"><button className="btn btn-main" disabled={a.busy}>{t.saveNext}</button>{nav()}</div></form>}
      {at === 2 && <><WeeklyPlan id={id} saveLabel={t.saveNext} onSaved={next} />{nav()}</>}
      {at === 3 && <><p className="text-quiet">{t.instaLine}</p><Instagram id={id} from="setup" can={b.is_owner || !b.publishing_paused_by_owner} /><p className="text-quiet">{t.instaSkip}</p>{nav()}</>}
      {at === 4 && <><p className="text-quiet">{t.photosLine}</p><Media id={id} /><div className="flex flex-wrap gap-3"><button className="btn btn-main" onClick={next}>{t.next}</button>{nav(false)}</div></>}
      {at === 5 && <section className="card grid gap-4 p-5 sm:p-7"><h2>{t.names[5]}</h2><p className="text-quiet">{t.firstLine}</p><div className="flex flex-wrap items-center gap-3"><Link className="btn btn-main" to={`/b/${id}/content/new`}>{t.firstButton}</Link><Link className="btn" to={`/b/${id}/home`}>{t.finish}</Link></div>{nav(false)}</section>}
    </div></>;
}
