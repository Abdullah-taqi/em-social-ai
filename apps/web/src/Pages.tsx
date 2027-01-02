import { useState, type FormEvent } from 'react'; import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, auth } from './api.ts'; import { day, Field, Icon, Loading, Problem, Tag, useAction, useApi } from './ui.tsx'; import { w } from './words.ts'; import { Brand } from './Brand.tsx'; import { Learned } from './Learned.tsx'; import { BrandKit } from './BrandKit.tsx'; import { WeeklyPlan } from './WeeklyPlan.tsx';
type P = { id: string; refresh: () => void };
export function Business({ id, refresh }: P) {
  const { data: b, error, reload } = useApi(`/businesses/${id}`), a = useAction(), [saved, setSaved] = useState(false), t = w.business; if (!b) return <Loading error={error} retry={reload} />;
  const zones = [...new Set([b.timezone, 'Asia/Kolkata', ...Intl.supportedValuesOf('timeZone')])];
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), v: any = Object.fromEntries(f); v.objectives = f.getAll('objectives'); setSaved(false); a.run(() => api(`/businesses/${id}`, 'PATCH', v)).then(ok => { if (ok) { setSaved(true); refresh(); } }); };
  return <><div><h1>{t.title}</h1></div><form className="card grid gap-5 p-5 sm:p-7" onSubmit={submit} onChange={() => setSaved(false)}>
    <div className="-mb-2 border-t border-line pt-5 first:border-0 first:pt-0"><h2>{t.secBasics}</h2><p className="text-quiet">{t.secBasicsLine}</p></div>
    <div className="grid gap-5 md:grid-cols-2"><Field label={t.name} name="name" defaultValue={b.name} required maxLength={120} /><Field label={t.website} name="website" type="url" placeholder="https://" defaultValue={b.website ?? ''} bad={a.bad('website')} /></div>
    <Field label={t.tagline} hint={t.taglineHint} name="tagline" maxLength={70} defaultValue={b.tagline ?? ''} />
    <div className="-mb-2 border-t border-line pt-5 first:border-0 first:pt-0"><h2>{t.secLook}</h2><p className="text-quiet">{t.secLookLine}</p></div>
    <ThemeColour initial={b.theme_colours?.length ? b.theme_colours : b.theme_colour ? [b.theme_colour] : []} />
    <div className="-mb-2 border-t border-line pt-5 first:border-0 first:pt-0"><h2>{t.secReach}</h2><p className="text-quiet">{t.secReachLine}</p></div>
    <div className="grid gap-5 md:grid-cols-2"><Field label={w.kit.phone} hint={w.kit.contactHint} name="contact_phone" type="tel" maxLength={20} defaultValue={b.contact_phone ?? ''} bad={a.bad('contact_phone')} /><Field label={w.kit.email} name="contact_email" type="email" maxLength={120} defaultValue={b.contact_email ?? ''} bad={a.bad('contact_email')} /></div>
    <div className="-mb-2 border-t border-line pt-5 first:border-0 first:pt-0"><h2>{t.secAbout}</h2><p className="text-quiet">{t.secAboutLine}</p></div>
    <Field label={t.products} name="products_summary" defaultValue={b.products_summary} required maxLength={500} />
    <Field label={t.description}>{i => <textarea id={i} name="description" rows={5} maxLength={2000} defaultValue={b.description ?? ''} />}</Field>
    <div className="grid gap-5 md:grid-cols-3"><Field label={t.region} name="region" defaultValue={b.region} required /><Field label={t.country} name="country" defaultValue={b.country} required />
      <Field label={t.timezone}>{i => <select id={i} name="timezone" defaultValue={b.timezone}>{zones.map(z => <option key={z}>{z}</option>)}</select>}</Field></div>
    <fieldset><legend className="mb-1 font-semibold">{t.goals}</legend><div className="grid sm:grid-cols-2 xl:grid-cols-3">{Object.entries(w.goals).map(([k, v]) => <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-brand" name="objectives" value={k} defaultChecked={b.objectives.includes(k)} />{v}</label>)}</div></fieldset>
    <Problem error={a.error} /><div className="flex items-center gap-4"><button className="btn btn-main" disabled={a.busy}>{t.save}</button>{saved && <span role="status" className="font-semibold text-good">{t.saved}</span>}</div></form>
    <BrandKit id={id} b={b} refresh={reload} />
    <Brand id={id} />
    <Learned id={id} />
    {b.is_owner && <Access id={id} />}</>;
}
function Access({ id }: { id: string }) {
  const { data, error, reload } = useApi<any[]>(`/businesses/${id}/access`), a = useAction(), [link, setLink] = useState(''), [copied, setCopied] = useState(false), t = w.access;
  return <section className="card grid gap-4 p-5 sm:p-7"><div><h2>{t.title}</h2><p className="mt-1 text-quiet">{t.line}</p></div>{!data ? <Loading error={error} retry={reload} /> : !data.length ? <p>{t.nobody}</p> : <ul className="divide-y divide-line">{data.map(m => <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span className="break-all">{m.email}</span><Tag tone={m.kind === 'member' ? 'good' : 'warn'}>{m.kind === 'member' ? t.member : t.invited}</Tag>
      {m.kind === 'member' && <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={m.can_view_billing} onChange={e => { const allowed = e.target.checked; a.run(() => api(`/businesses/${id}/access/${m.id}/billing`, 'POST', { allowed })).then(reload); }} />{t.billing}</label>}
      <button className="btn btn-bad" onClick={() => a.run(() => api(`/businesses/${id}/access/${m.id}`, 'DELETE')).then(reload)}>{t.remove}</button></li>)}</ul>}
    <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); const f = e.currentTarget, email = new FormData(f).get('email'); setCopied(false); a.run(async () => { setLink((await api(`/businesses/${id}/invitations`, 'POST', { email })).link); f.reset(); }).then(reload); }}><div className="min-w-52 flex-1"><Field label={t.email} name="email" type="email" required /></div><button className="btn" disabled={a.busy}>{t.invite}</button></form><Problem error={a.error} />
    {link && <div className="grid gap-2 rounded-xl bg-brand-soft p-4" role="status"><p>{t.link}</p><p className="break-all text-sm">{link}</p><button className="btn justify-self-start" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>{copied ? t.copied : t.copy}</button></div>}</section>;
}
function PlanAsk({ id }: { id: string }) {
  const t = w.planAsk, a = useAction(), plans = useApi('/plans'), mine = useApi(`/businesses/${id}/plan-requests`), [sent, setSent] = useState(false);
  const open = sent || mine.data?.some((x: any) => x.status === 'open');
  return <section className="card grid content-start gap-3"><h2>{t.title}</h2><p className="text-quiet">{t.line}</p>
    {open ? <p role="status">{sent ? t.sent : t.open}</p> : <form className="grid gap-3" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); a.run(() => api(`/businesses/${id}/plan-request`, 'POST', { kind: f.get('kind'), plan_id: f.get('plan') || undefined, message: f.get('message') || undefined })).then(ok => ok && setSent(true)); }}>
      <Field label={t.kind}>{i => <select id={i} name="kind">{(['renew', 'upgrade', 'downgrade', 'extra_account', 'other'] as const).map(k => <option key={k} value={k}>{t[k]}</option>)}</select>}</Field>
      <Field label={t.which}>{i => <select id={i} name="plan"><option value="">{t.any}</option>{plans.data?.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>
      <Field label={t.message} name="message" maxLength={500} /><Problem error={a.error} /><button className="btn btn-main justify-self-start" disabled={a.busy}>{t.send}</button></form>}</section>;
}
export function Settings({ id, refresh }: P) {
  const { data: b, error, reload } = useApi(`/businesses/${id}`), a = useAction(), t = w.settings; if (!b) return <Loading error={error} retry={reload} />;
  const locked = b.publishing_paused_by_owner && !b.is_owner;
  return <><h1>{t.title}</h1><div className="grid max-w-4xl items-start gap-5 md:grid-cols-2"><section className="card grid content-start gap-3 md:col-span-2"><h2>{t.posting}</h2><p>{locked ? t.byAgency : b.workspace_paused ? w.home.pausedAll : b.publishing_paused ? w.home.pausedLine : t.on}</p><Problem error={a.error} />{!locked && <button className="btn justify-self-start" disabled={a.busy} onClick={() => a.run(() => api(`/businesses/${id}/pause`, 'POST', { paused: !b.publishing_paused })).then(() => { reload(); refresh(); })}>{b.publishing_paused ? t.resume : t.pause}</button>}</section>
    {b.is_owner && <div className="md:col-span-2"><WeeklyPlan id={id} /></div>}
    <Instagram id={id} can={!locked} />
    {b.plan && <section className="card"><h2>{t.plan}</h2><p className="mt-2">{b.plan.name}</p><p className="text-quiet">{w.admin.billing.states[b.plan.status] ?? b.plan.status}, {w.admin.billing.until} {day(b.plan.expires_at)}</p></section>}
    {b.is_owner && <PlanAsk id={id} />}
    <section className="card"><h2 className="mb-3">{t.account}</h2><button className="btn" onClick={() => auth.signOut()}>{w.auth.out}</button></section></div></>;
}
export function All({ workspace, refresh }: { workspace: any; refresh: () => void }) {
  const { data, error, reload } = useApi<any[]>('/businesses'), a = useAction(), go = useNavigate(), t = w.all; if (!data) return <Loading error={error} retry={reload} />;
  return <><div className="flex flex-wrap items-center justify-between gap-3"><h1>{t.title}</h1><div className="flex flex-wrap gap-3"><Link className="btn btn-main" to="/new">{w.create.another}</Link><button className={'btn ' + (workspace.publishing_paused ? '' : 'btn-bad')} disabled={a.busy} onClick={() => a.run(() => api(`/workspaces/${workspace.id}/pause`, 'POST', { paused: !workspace.publishing_paused })).then(refresh)}>{workspace.publishing_paused ? t.resumeAll : t.pauseAll}</button></div></div><Problem error={a.error} />
    {workspace.publishing_paused && <p className="rounded-lg bg-warn-soft px-4 py-3 font-semibold text-warn">{w.home.pausedAll}. {w.home.pausedLine}</p>}
    <div className="grid gap-5 md:grid-cols-2">{data.map(b => <article key={b.id} className="card grid gap-3"><h2 className="break-words">{b.name}</h2><div className="flex flex-wrap gap-2">{b.status !== 'active' && <Tag tone="bad">{t.hold}</Tag>}{b.publishing_paused && <Tag tone="warn">{t.paused}</Tag>}<Tag tone={b.reconnect ? 'bad' : b.connected ? 'good' : 'plain'}>{b.reconnect ? t.reconnect : b.connected ? t.connected : t.notConnected}</Tag></div><p>{b.waiting} {t.waiting}, {b.scheduled} {t.scheduled}{b.attention > 0 && `, ${b.attention} ${t.attention}`}</p><p className="text-quiet">{b.plan?.name}{b.plan && b.plan.status !== 'active' && `, ${(w.admin.billing.states[b.plan.status] ?? '').toLowerCase()}`}</p><button className="btn justify-self-start" onClick={() => go(`/b/${b.id}/home`)}>{t.open}</button></article>)}</div></>;
}

export function Instagram({ id, can, from = 'settings' }: { id: string; can: boolean; from?: 'settings' | 'setup' }) {
  const { data, error, reload } = useApi(`/businesses/${id}/instagram`), a = useAction(), [ask, setAsk] = useState(''), [sp, setSp] = useSearchParams(), t = w.ig, res = sp.get('instagram') as keyof typeof t.result | null;
  const go = () => a.run(async () => { window.location.href = (await api(`/businesses/${id}/instagram/connect`, 'POST', { from })).url; });
  return <section className="card grid content-start gap-3 md:col-span-2"><h2>{t.title}</h2>
    {res && t.result[res] && <p role="status" className={'rounded-lg px-3 py-2 font-semibold ' + (res === 'connected' ? 'bg-good-soft text-good' : 'bg-warn-soft text-warn')}>{t.result[res]} <button className="link ml-2" onClick={() => { sp.delete('instagram'); setSp(sp, { replace: true }); }}>OK</button></p>}
    {!data ? <Loading error={error} retry={reload} /> : <>
      {!data.accounts.length ? <p>{t.none}</p> : <ul className="divide-y divide-line">{data.accounts.map((x: any) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span className="break-all font-semibold">@{x.username}</span><Tag tone={x.status === 'connected' && x.connection_status === 'active' ? 'good' : 'bad'}>{x.status === 'connected' && x.connection_status === 'active' ? t.connected : t.needsReconnect}</Tag>
        {can && (ask === x.id ? <span className="flex flex-wrap items-center gap-2"><span>{t.sure}</span><button className="btn btn-bad" disabled={a.busy} onClick={() => a.run(() => api(`/instagram/accounts/${x.id}/disconnect`, 'POST')).then(() => { setAsk(''); reload(); })}>{t.yes}</button><button className="btn" onClick={() => setAsk('')}>{t.no}</button></span> : <span className="flex gap-2">{!(x.status === 'connected' && x.connection_status === 'active') && <button className="btn btn-main" disabled={a.busy || !data.available} onClick={go}>{t.reconnect}</button>}<button className="btn" onClick={() => setAsk(x.id)}>{t.disconnect}</button></span>)}</li>)}</ul>}
      {!data.available ? <p className="text-quiet">{t.off}</p> : <p className="text-quiet">{t.line}</p>}<Problem error={a.error} />
      {can && data.available && <button className="btn btn-main justify-self-start" disabled={a.busy} onClick={go}>{a.busy ? t.going : data.accounts.length ? t.another : t.connect}</button>}</>}</section>;
}

/** The phone menu: everything that is not in the bottom bar. */
export function More({ id, me, showAll }: { id: string; me: any; showAll: boolean }) {
  const t = w.more, rows: [string, string, string][] = [['business', w.nav.business, `/b/${id}/business`], ['settings', w.nav.settings, `/b/${id}/settings`], ...(showAll ? [['all', w.nav.all, '/all'] as [string, string, string]] : []), ...(me.isAdmin ? [['admin', w.nav.admin, '/admin'] as [string, string, string]] : [])];
  return <><div><h1>{t.title}</h1><p className="mt-1 text-quiet">{t.line}</p></div><ul className="card divide-y divide-line p-0 md:max-w-lg">{rows.map(([k, label, to]) => <li key={k}><Link to={to} className="flex min-h-14 items-center gap-3 px-4 transition-colors hover:bg-brand-soft"><span className="grid size-9 place-items-center rounded-xl bg-brand-soft text-brand"><Icon name={k} /></span><span className="flex-1 font-semibold">{label}</span><Icon name="chevron" className="size-5 text-quiet" /></Link></li>)}
    <li><button className="flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-bad-soft" onClick={() => auth.signOut()}><span className="grid size-9 place-items-center rounded-xl bg-bad-soft text-bad"><Icon name="logout" /></span><span className="flex-1 font-semibold text-bad">{w.auth.out}</span></button></li></ul></>;
}

/** Alerts: what did not go out and what needs the owner (UX-8, IG-7). Reasons use the same plain words as the post page. */
export function Alerts({ id }: { id: string }) {
  const t = w.alerts, { data, error, reload } = useApi('/notifications'), a = useAction(); if (!data) return <Loading error={error} retry={reload} />;
  const read = (x?: string) => a.run(() => api('/notifications/read', 'POST', x ? { id: x } : {})).then(() => { reload(); window.dispatchEvent(new Event('alerts-changed')); });
  return <><div className="flex flex-wrap items-center justify-between gap-3"><div><h1>{t.title}</h1><p className="mt-1 text-quiet">{t.line}</p></div>{data.unread > 0 && <button className="btn" disabled={a.busy} onClick={() => read()}>{t.markAll}</button>}</div><Problem error={a.error} />
    {data.items.length ? <ul className="card divide-y divide-line p-0 md:max-w-2xl">{data.items.map((n: any) => { const post = n.kind === 'post_problem', acct = n.kind === 'account_reconnect', org = n.organization_id ?? id;
      return <li key={n.id} className="grid gap-1 px-4 py-3"><p className="flex flex-wrap items-center gap-2 font-semibold">{!n.read_at && <Tag tone="warn">{t.new}</Tag>}{post ? t.post : acct ? t.account : t.unknown}</p>
        <p>{post ? (w.attention[n.body.reason] ?? t.unknown) : acct ? `${t.accountLine} @${n.body.account}. ${t.accountNote}` : ''}</p><p className="text-sm text-quiet">{new Date(n.created_at).toLocaleString('en-IN')}</p>
        <div className="flex flex-wrap gap-3 pt-1">{post && <Link className="btn" to={`/b/${org}/content/${n.body.item}`} onClick={() => read(n.id)}>{t.open}</Link>}{acct && <Link className="btn" to={`/b/${org}/settings`} onClick={() => read(n.id)}>{t.reconnect}</Link>}{!n.read_at && <button className="btn" disabled={a.busy} onClick={() => read(n.id)}>{w.admin.billing.handled}</button>}</div></li>; })}</ul> : <p className="card md:max-w-2xl">{t.none}</p>}</>;
}

/** Up to five saved colours per business. The first is the main colour; designs follow it, and the customer picks one per design (DSN-6, DSN-10). */
export function ThemeColour({ initial }: { initial: string[] }) {
  const [v, setV] = useState<string[]>(initial), t = w.business, k = w.kit, set = (i: number, c: string) => setV(v.map((x, n) => n === i ? c : x));
  return <div><span className="font-medium">{k.colours}</span><p className="text-quiet">{k.coloursHint}</p><input type="hidden" name="theme_colours" value={v.join(',')} />
    <ul className="mt-2 grid gap-2">{v.map((c, i) => <li key={i} className="flex flex-wrap items-center gap-3"><input type="color" aria-label={`${t.themePick} ${i + 1}`} value={c} onChange={e => set(i, e.target.value)} className="h-11 w-16 cursor-pointer rounded border border-line" /><span className="text-quiet">{c.toUpperCase()}</span>{i === 0 && <span className="font-semibold text-brand">{k.main}</span>}<button type="button" className="btn min-h-10" onClick={() => setV(v.filter((_, n) => n !== i))}>{k.removeColour}</button></li>)}</ul>
    {!v.length && <p className="mt-2 text-quiet">{t.themeNone}</p>}{v.length < 5 && <button type="button" className="btn mt-3" onClick={() => setV([...v, ['#8b5a2b', '#1d4e89', '#2f6b4f', '#8b2f3a', '#5b3a6b'][v.length]])}>{k.addColour}</button>}</div>;
}
