import { Link } from 'react-router-dom';
import { Icon, Loading, Tag, useApi } from './ui.tsx'; import { w } from './words.ts'; import { Upcoming } from './Festivals.tsx';
/** Today (UX-9): one clear thing to do next. While setting up, a guided step with one button. After that, what needs the owner, and a few big ways to make something. */
export function Home({ id }: { id: string }) {
  const { data: b, error, reload } = useApi(`/businesses/${id}`), t = w.today; if (!b) return <Loading error={error} retry={reload} />;
  const held = b.status !== 'active', paused = b.publishing_paused || b.workspace_paused;
  const steps = [{ ok: !!b.description, to: `/b/${id}/business` }, { ok: !!b.brand_ready, to: `/b/${id}/business` }, { ok: b.connected > 0, to: `/b/${id}/settings` }, { ok: b.photos > 0, to: `/b/${id}/media` }, { ok: !!b.has_approved, to: `/b/${id}/content/new` }];
  const next = steps.findIndex(s => !s.ok), done = steps.length - steps.filter(s => !s.ok).length;
  let card: { title: string; line: string; to?: string; button?: string; tone: 'brand' | 'warn' | 'good' };
  if (held) card = { title: t.held, line: b.status_reason ?? '', tone: 'warn' };
  else if (next >= 0 && !b.waiting) card = { title: t.setupTitle(done + 1, steps.length), line: t.stepNames[next], to: steps[next].to, button: t.stepButtons[next], tone: 'brand' };
  else if (b.waiting > 0) card = { title: `${b.waiting} ${b.waiting === 1 ? t.waitingOne : t.waitingMany}`, line: paused ? t.pausedLine : t.waitingLine, to: `/b/${id}/content`, button: t.lookAt, tone: 'brand' };
  else card = { title: t.clear, line: t.clearLine, to: `/b/${id}/content/new`, button: w.nav.newPost, tone: 'good' };
  const tone = { brand: 'bg-brand text-white', warn: 'bg-warn-soft text-warn', good: 'bg-good-soft text-good' }[card.tone];
  return <>
    <section className={'rise relative overflow-hidden rounded-3xl p-6 shadow-lift sm:p-9 ' + tone}>
      <div className="relative grid gap-3"><p className="text-sm font-semibold opacity-80">{next >= 0 && !b.waiting ? t.next : `${t.hello}, ${b.name}`}</p><h1 className="max-w-2xl text-balance" style={{ color: 'inherit' }}>{card.title}</h1>{card.line && <p className="max-w-xl opacity-90">{card.line}</p>}
        {card.to && <Link className="btn mt-2 justify-self-start border-0 text-brand hover:bg-white" to={card.to}>{card.button}<Icon name="arrow" className="size-4" /></Link>}</div></section>
    {next >= 0 && <section className="card rise grid max-w-3xl gap-3"><div className="flex items-center justify-between gap-2"><h2>{t.steps}</h2><span className="text-sm font-semibold text-quiet">{done} / {steps.length}</span></div>
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><i style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ol className="divide-y divide-line">{steps.map((s, i) => { const inner = <><span className={'grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ' + (s.ok ? 'bg-good text-white' : i === next ? 'bg-brand text-white' : 'border-2 border-[#cdd4e0] text-quiet')}>{s.ok ? <Icon name="check" className="size-4" /> : i + 1}</span>
        <span className={'min-w-0 flex-1 ' + (s.ok ? 'text-quiet' : 'font-semibold')}>{t.stepNames[i]}</span>{s.ok ? <Tag tone="good">{t.done}</Tag> : <Icon name="chevron" className="size-5 text-quiet" />}</>;
        return <li key={i}>{s.ok ? <div className="flex min-h-14 items-center gap-3">{inner}</div> : <Link to={s.to} className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-brand-soft">{inner}</Link>}</li>; })}</ol></section>}
    {paused && !held && <section className="card rise flex flex-wrap items-center justify-between gap-3 bg-warn-soft"><div><h2>{t.paused}</h2><p>{t.pausedLine}</p></div><Link className="btn btn-main" to={b.workspace_paused ? '/all' : `/b/${id}/settings`}>{t.resume}</Link></section>}
    <section aria-label={t.make} className="grid gap-4 md:grid-cols-3">{[{ to: `/b/${id}/content/design`, icon: 'star', h: t.festival, p: t.festivalLine }, { to: `/b/${id}/content/new?write=1`, icon: 'content', h: t.write, p: t.writeLine }, { to: `/b/${id}/media`, icon: 'media', h: t.photos, p: t.photosLine }].map(x =>
      <Link key={x.h} to={x.to} className="card card-link grid content-start gap-2 p-5"><span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand"><Icon name={x.icon} className="size-5" /></span><h2>{x.h}</h2><p className="text-quiet">{x.p}</p></Link>)}</section>
    <Upcoming id={id} />
    <section className="card grid gap-2"><div className="flex items-center gap-2"><h2>{t.autopilot}</h2><Tag>{t.soon}</Tag></div><p className="text-quiet">{t.autopilotLine}</p></section></>;
}
