import { Link } from 'react-router-dom';
import { Icon, Loading, Tag, useApi } from './ui.tsx'; import { w } from './words.ts';
type Step = { label: string; ok: boolean; to?: string };
export function Home({ id }: { id: string }) {
  const { data: b, error, reload } = useApi(`/businesses/${id}`), t = w.home; if (!b) return <Loading error={error} retry={reload} />;
  const held = b.status !== 'active', paused = b.publishing_paused || b.workspace_paused, waiting = b.waiting > 0 && !paused;
  const steps: Step[] = [{ label: w.create.go.replace('Create my', 'Create your'), ok: true }, { label: t.details, ok: !!b.description, to: `/b/${id}/business` }, { label: 'Tell your AI how your posts should sound', ok: !!b.brand_ready, to: `/b/${id}/business` }, { label: 'Connect Instagram', ok: b.connected > 0, to: `/b/${id}/settings` },
    { label: 'Add photos and videos', ok: b.photos > 0, to: `/b/${id}/media` }, { label: 'Approve your first week', ok: !!b.has_approved, to: `/b/${id}/content` }];
  const done = steps.filter(s => s.ok).length, finished = done === steps.length;
  const head = held ? t.held : b.workspace_paused ? t.pausedAll : paused ? t.paused : waiting ? `${b.waiting} ${b.waiting === 1 ? t.waitingOne : t.waitingMany}` : !b.description ? t.details : `${b.name} ${t.ready}`;
  const line = held ? b.status_reason : paused ? t.pausedLine : waiting ? t.waitingLine : !b.description ? t.detailsLine : t.connectLine;
  const cta = held ? null : paused ? { to: b.workspace_paused ? '/all' : `/b/${id}/settings`, label: w.settings.resume } : waiting ? { to: `/b/${id}/content`, label: t.reviewPosts } : { to: `/b/${id}/${b.description ? 'content/new' : 'business'}`, label: b.description ? t.write : w.business.title };
  const stats = [{ k: t.waiting, v: b.waiting, icon: 'content', to: `/b/${id}/content`, hot: b.waiting > 0 }, { k: t.scheduled, v: b.scheduled, icon: 'clock', to: `/b/${id}/calendar` }, { k: t.posted, v: b.published, icon: 'send', to: `/b/${id}/content` }, { k: t.files, v: b.photos, icon: 'media', to: `/b/${id}/media` }];
  return <>
    <section className="rise relative overflow-hidden rounded-3xl bg-brand p-6 text-white shadow-lift sm:p-9">
      <span aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-white/10" /><span aria-hidden className="pointer-events-none absolute -bottom-20 right-24 size-40 rounded-full bg-violet/40" />
      <div className="relative grid gap-3"><p className="text-sm font-semibold text-white/80">{t.hello}</p><h1 className="max-w-2xl text-balance text-white">{head}</h1><p className="max-w-xl text-white/90">{line}</p>
        {cta && <Link className="btn mt-2 justify-self-start border-0 text-brand hover:bg-white" to={cta.to}>{cta.label}<Icon name="arrow" className="size-4" /></Link>}</div></section>
    <section aria-label={t.stats} className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map((x, i) => <Link key={x.k} to={x.to} style={{ '--i': i + 1 } as any} className="card card-link rise grid gap-3 p-4"><span className={'grid size-9 place-items-center rounded-xl ' + (x.hot ? 'bg-brand text-white' : 'bg-brand-soft text-brand')}><Icon name={x.icon} className="size-5" /></span>
      <span><span className="block font-head text-3xl font-extrabold leading-none">{x.v ?? 0}</span><span className="mt-1 block text-sm font-semibold text-quiet">{x.k}</span></span></Link>)}</section>
    <section className="card rise grid max-w-3xl gap-4" style={{ '--i': 5 } as any}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2>{finished ? t.allDone : t.steps}</h2><span className="text-sm font-semibold text-quiet">{done} / {steps.length} {t.progress}</span></div>
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}><i style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ol className="divide-y divide-line">{steps.map((s, i) => { const inner = <><span className={'grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ' + (s.ok ? 'bg-good text-white' : 'border-2 border-[#cdd4e0] text-quiet')}>{s.ok ? <Icon name="check" className="size-4" /> : i + 1}</span>
          <span className={'min-w-0 flex-1 ' + (s.ok ? 'text-quiet' : 'font-semibold')}>{s.label}</span>{s.ok ? <Tag tone="good">{t.done}</Tag> : s.to ? <Icon name="chevron" className="size-5 text-quiet" /> : <Tag>{t.soon}</Tag>}</>;
        return <li key={s.label}>{s.to && !s.ok ? <Link to={s.to} className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 transition-colors hover:bg-brand-soft">{inner}</Link> : <div className="flex min-h-14 items-center gap-3">{inner}</div>}</li>; })}</ol></section>
    <section className="flex flex-wrap gap-3"><Link className="btn btn-main" to={`/b/${id}/content/new`}><Icon name="pencil" className="size-4" />{t.write}</Link><Link className="btn" to={`/b/${id}/media`}><Icon name="media" className="size-4" />{t.addFiles}</Link><Link className="btn" to={`/b/${id}/calendar`}><Icon name="calendar" className="size-4" />{t.calendar}</Link></section></>;
}
