import { useEffect, useState } from 'react'; import { api, auth } from './api.ts'; import { Field, Loading, Problem, Tag, useAction, useApi } from './ui.tsx'; import { w } from './words.ts'; import Billing from './Billing.tsx';
// Internal area for the platform owner.
function Overview() {
  const { data: d, error, reload } = useApi('/admin'), a = useAction(), [ask, setAsk] = useState<{ kind: string; id: string; name: string; status: string }>(); if (!d) return <Loading error={error} retry={reload} />;
  const totals = [['Users', d.totals.users], ['Active businesses', d.totals.businesses], ['Instagram accounts', d.totals.accounts], ['Posts created', d.totals.content], ['AI cost', '$' + d.totals.ai_cost_usd.toFixed(2)], ['Posts with problems', d.totals.failed_posts]];
  const sw = [['publishing_paused', 'Pause all posting', 'Stops automatic posting for every customer.'], ['paid_ai_paused', 'Stop all paid AI', 'No new AI cost. Approved posts still go out.'], ['maintenance_mode', 'Maintenance mode', 'Stops posting and AI work.']];
  const act = (kind: string, x: any, name: string) => !d.permissions.includes('manage_customers') ? null : <button className="btn" onClick={() => setAsk({ kind, id: x.id, name, status: x.status === 'active' ? 'suspended' : 'active' })}>{x.status === 'active' ? 'Suspend' : 'Restore'}</button>;
  return <><Problem error={a.error} /><dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl bg-ink p-6 text-white md:grid-cols-6">{totals.map(([k, v]) => <div key={k}><dt className="text-sm text-[#c5cbd6]">{k}</dt><dd className="font-head text-2xl font-bold">{v}</dd></div>)}</dl>
    {ask && <form className="card grid max-w-xl gap-4 border-brand" onSubmit={e => { e.preventDefault(); const reason = new FormData(e.currentTarget).get('reason'); a.run(() => api(`/admin/${ask.kind}/${ask.id}/status`, 'POST', { status: ask.status, reason })).then(ok => { if (ok) { setAsk(undefined); reload(); } }); }}><h2>{ask.status === 'active' ? 'Restore' : 'Suspend'} {ask.name}?</h2><p className="text-quiet">Nothing is deleted. {ask.kind === 'businesses' && 'Its admins can see the reason.'}</p><Field label="Reason" name="reason" required minLength={3} autoFocus /><div className="flex gap-3"><button className="btn btn-main" disabled={a.busy}>Confirm</button><button type="button" className="btn" onClick={() => setAsk(undefined)}>Cancel</button></div></form>}
    <section className="card"><h2>Platform switches</h2><div className="mt-2 divide-y divide-line">{sw.map(([k, t, l]) => <label key={k} className="flex min-h-14 items-center gap-4 py-2"><input type="checkbox" className="size-5 accent-brand" checked={d.settings[k]} disabled={a.busy || !d.permissions.includes('manage_platform')} onChange={e => { const v = e.target.checked; a.run(() => api('/admin/settings', 'POST', { ...d.settings, [k]: v })).then(reload); }} /><span><b>{t}</b><br /><span className="text-quiet">{l}</span></span></label>)}</div></section>
    <AiLimits d={d} reload={reload} />
    <div className="grid gap-5 xl:grid-cols-2"><section className="card"><h2>Businesses</h2><ul className="mt-2 divide-y divide-line">{d.businesses.map((b: any) => <li key={b.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 break-words"><b>{b.name}</b><br /><span className="text-quiet">{b.plan} {b.status !== 'active' && <Tag tone="bad">{b.status_reason}</Tag>}</span></span>{act('businesses', b, b.name)}</li>)}</ul></section>
    <section className="card"><h2>Users</h2><ul className="mt-2 divide-y divide-line">{d.users.map((u: any) => <li key={u.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 break-all">{u.email} {u.status !== 'active' && <Tag tone="bad">Suspended</Tag>}</span>{act('users', u, u.email)}</li>)}</ul></section></div>
    <section className="card"><h2>Recent activity</h2><ul className="mt-2 divide-y divide-line">{d.log.map((l: any) => <li key={l.id} className="flex flex-wrap justify-between gap-x-4 py-2"><span>{l.action.replace(/[._]/g, ' ')} <span className="text-quiet">{l.detail.reason}</span></span><span className="text-quiet">{l.actor}, {new Date(l.created_at).toLocaleString('en-IN')}</span></li>)}</ul></section></>;
}

/** AI writing limits for every business, per month (COST-6). Placeholders until real costs are measured. */
function AiLimits({ d, reload }: { d: any; reload: () => void }) {
  const a = useAction(), can = d.permissions.includes('manage_platform'), inr = Math.round(d.settings.ai_cap_micros / 1e6 * 93.6);
  return <form className="card grid max-w-xl gap-4" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); a.run(() => api('/admin/ai-limits', 'POST', { ai_text_per_month: Number(f.get('n')), ai_cap_inr: Number(f.get('cap')) })).then(ok => ok && reload()); }}>
    <h2>AI writing limits</h2><p className="text-quiet">Per business, per month. At the limit, AI writing pauses and approved posts still go out. Rupees are worked out at about 93.6 to the dollar.</p>
    <Field label="AI writes per business per month" name="n" type="number" min={0} max={100000} required defaultValue={d.settings.ai_text_per_month} disabled={!can} />
    <Field label="Most AI cost per business per month (Rs)" name="cap" type="number" min={0} max={100000} required defaultValue={inr} disabled={!can} />
    <Problem error={a.error} />{can && <div><button className="btn btn-main" disabled={a.busy}>Save limits</button></div>}</form>;
}

const when = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
/** Two-step sign-in: set it up the first time, then ask for the code (ADM-1, ADM-11). Real codes are checked by Supabase. */
function TwoStep({ done, again = false }: { done: () => void; again?: boolean }) {
  const t = w.admin, a = useAction(), [factor, setFactor] = useState<string | null | undefined>(), [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string }>();
  useEffect(() => { auth.twoStepFactor().then(setFactor, () => setFactor(null)); }, []);
  if (factor === undefined) return <Loading />;
  const verify = (id: string) => (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const code = String(new FormData(e.currentTarget).get('code')); a.run(() => auth.twoStepVerify(id, code)).then(ok => ok && done()); };
  const codeBox = (id: string) => <form className="grid gap-4" onSubmit={verify(id)}><Field label={t.twoCode} inputMode="numeric" autoComplete="one-time-code" name="code" required minLength={6} maxLength={7} pattern="[0-9 ]*" autoFocus /><Problem error={a.error} /><button className="btn btn-main justify-self-start" disabled={a.busy}>{t.twoGo}</button></form>;
  return <section className="card grid max-w-xl gap-4"><h2>{factor ? t.twoTitle : t.twoSet}</h2>
    {factor ? <><p>{again ? t.twoAgain : t.twoAsk}</p>{codeBox(factor)}</>
      : !setup ? <><p>{t.twoSetLine}</p><Problem error={a.error} /><button className="btn btn-main justify-self-start" disabled={a.busy} onClick={() => a.run(async () => setSetup(await auth.twoStepStart()))}>{t.twoStart}</button></>
        : <><p>{t.twoSetLine}</p><img src={setup.qr} alt="" className="size-48 rounded-xl border border-line bg-white p-2" /><p className="text-sm text-quiet">{t.twoSecret} <b className="break-all select-all">{setup.secret}</b></p>{codeBox(setup.factorId)}</>}</section>;
}
const Perms = ({ value, onChange, disabled }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) => <fieldset className="grid gap-1" disabled={disabled}><legend className="mb-1 font-semibold">Permissions</legend>
  {Object.entries(w.admin.perms).map(([k, l]) => <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-brand" checked={value.includes(k)} onChange={e => onChange(e.target.checked ? [...value, k] : value.filter(x => x !== k))} />{l}</label>)}<p className="text-sm text-quiet">{w.admin.permHint}</p></fieldset>;
function Administrators() {
  const t = w.admin, { data: d, error, reload } = useApi('/admin/admins'), a = useAction(), [invite, setInvite] = useState<string[]>(['manage_customers']), [link, setLink] = useState<{ link: string; email: string }>(), [copied, setCopied] = useState(false),
    [ask, setAsk] = useState<{ kind: 'status' | 'permissions' | 'invite_revoke'; id: string; name: string; status?: string; permissions?: string[] }>();
  if (!d) return <Loading error={error} retry={reload} />;
  const stale = a.error?.code === 'two_step_stale', run = (f: () => Promise<unknown>, after: () => void) => a.run(f).then(ok => ok && after());
  const tone = (s: string) => s === 'active' ? 'good' : s === 'suspended' ? 'warn' : 'bad';
  const sure = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), body: any = { reason: f.get('reason'), confirm: 'CONFIRM' }; if (!ask) return;
    const go = ask.kind === 'status' ? () => api(`/admin/admins/${ask.id}/status`, 'POST', { ...body, status: ask.status }) : ask.kind === 'permissions' ? () => api(`/admin/admins/${ask.id}/permissions`, 'POST', { ...body, permissions: ask.permissions }) : () => api(`/admin/invitations/${ask.id}/revoke`, 'POST', body);
    run(go, () => { setAsk(undefined); reload(); }); };
  return <>{stale && <TwoStep again done={() => a.run(async () => undefined)} />}<Problem error={stale ? undefined : a.error} />
    {!d.canManage && <p className="rounded-lg bg-brand-soft px-4 py-3">{t.needManage}</p>}
    <section className="card"><h2>{t.tabs.admins}</h2><p className="mt-1 text-quiet">{t.lastNote}</p><ul className="mt-2 divide-y divide-line">{d.admins.map((x: any) => <li key={x.id} className="grid gap-2 py-3 md:grid-cols-[1fr_auto] md:items-center">
      <span className="min-w-0 break-words"><b className="break-all">{x.email}</b> {x.id === d.me && <Tag>{t.you}</Tag>} <Tag tone={tone(x.status)}>{t.status[x.status]}</Tag><br /><span className="text-quiet">{x.permissions.map((p: string) => t.perms[p]).join(' · ')}</span>{x.status_reason && <span className="block text-sm text-quiet">{x.status_reason}</span>}</span>
      {d.canManage && x.id !== d.me && x.status !== 'revoked' && <span className="flex flex-wrap gap-2"><button className="btn" onClick={() => setAsk({ kind: 'permissions', id: x.id, name: x.email, permissions: x.permissions })}>{t.change}</button>
        {x.status === 'active' ? <button className="btn" onClick={() => setAsk({ kind: 'status', id: x.id, name: x.email, status: 'suspended' })}>{t.suspend}</button> : <button className="btn" onClick={() => setAsk({ kind: 'status', id: x.id, name: x.email, status: 'active' })}>{t.restore}</button>}
        <button className="btn btn-bad" onClick={() => setAsk({ kind: 'status', id: x.id, name: x.email, status: 'revoked' })}>{t.remove}</button></span>}</li>)}</ul></section>
    {ask && <form className="card grid max-w-xl gap-4 border-brand" onSubmit={sure}><h2>{ask.kind === 'permissions' ? t.change : ask.kind === 'invite_revoke' ? t.revoke : ask.status === 'active' ? t.restore : ask.status === 'suspended' ? t.suspend : t.remove}: <span className="break-all">{ask.name}</span></h2>
      {ask.kind === 'permissions' && <Perms value={ask.permissions!} onChange={v => setAsk({ ...ask, permissions: v })} />}<Field label={t.reason}>{i => <input id={i} name="reason" required minLength={3} maxLength={500} />}</Field>
      <div className="flex gap-3"><button className="btn btn-main" disabled={a.busy || (ask.kind === 'permissions' && !ask.permissions!.length)}>{t.sure}</button><button type="button" className="btn" onClick={() => setAsk(undefined)}>{t.cancel}</button></div></form>}
    <section className="card"><h2>{t.pending}</h2>{d.invitations.length ? <ul className="mt-2 divide-y divide-line">{d.invitations.map((i: any) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span className="min-w-0 break-words"><b className="break-all">{i.email}</b><br /><span className="text-quiet">{i.permissions.map((p: string) => t.perms[p]).join(' · ')} · {t.expires} {when(i.expires_at)}</span></span>
      {d.canManage && <button className="btn" onClick={() => setAsk({ kind: 'invite_revoke', id: i.id, name: i.email })}>{t.revoke}</button>}</li>)}</ul> : <p className="mt-1 text-quiet">{t.none}</p>}</section>
    {d.canManage && <form className="card grid max-w-xl gap-4" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget), email = String(f.get('email')); run(async () => { const r: { link: string } = await api('/admin/admins/invite', 'POST', { email, permissions: invite, reason: f.get('reason'), confirm: 'CONFIRM' }); setLink({ email, link: r.link }); }, () => { reload(); (e.target as HTMLFormElement).reset?.(); }); }}>
      <h2>{t.inviteTitle}</h2><Field label={t.email} name="email" type="email" required maxLength={200} /><Perms value={invite} onChange={setInvite} /><Field label={t.reason}>{i => <input id={i} name="reason" required minLength={3} maxLength={500} />}</Field>
      <label className="flex items-start gap-3"><input type="checkbox" required className="mt-0.5 size-5 accent-brand" />{t.confirm}</label><button className="btn btn-main justify-self-start" disabled={a.busy || !invite.length}>{t.send}</button></form>}
    {link && <section className="card grid max-w-xl gap-3 border-brand" role="status"><h2>{t.linkTitle}</h2><p className="rounded-lg bg-[#edf0f5] p-3 font-mono text-sm break-all select-all">{link.link}</p><p>{t.linkWarn} <b className="break-all">{link.email}</b>. {t.linkHow}</p>
      <div className="flex gap-3"><button className="btn btn-main" onClick={() => navigator.clipboard?.writeText(link.link).then(() => setCopied(true))}>{copied ? t.linkCopied : t.linkCopy}</button><button className="btn" onClick={() => setLink(undefined)}>{t.cancel}</button></div></section>}</>;
}
function Log() {
  const t = w.admin, [q, setQ] = useState(''), [term, setTerm] = useState(''), [lines, setLines] = useState<any[]>([]), [more, setMore] = useState(false), a = useAction();
  const load = (before?: number, reset = false) => a.run(async () => { const r = await api(`/admin/audit?q=${encodeURIComponent(term)}${before ? `&before=${before}` : ''}`); setLines(l => reset ? r.lines : [...l, ...r.lines]); setMore(r.lines.length === 100); });
  useEffect(() => { load(undefined, true); }, [term]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <><p className="text-quiet">{t.logNote}</p><form className="flex max-w-xl gap-3" onSubmit={e => { e.preventDefault(); setTerm(q.trim()); }}><input className="min-w-0 flex-1" aria-label={t.search} placeholder={t.search} value={q} onChange={e => setQ(e.target.value)} /><button className="btn">{t.search}</button></form><Problem error={a.error} />
    <section className="card"><h2>{t.logTitle}</h2><ul className="mt-2 divide-y divide-line">{lines.map(l => <li key={l.id} className="grid gap-x-4 py-2 md:grid-cols-[1fr_auto]"><span className="min-w-0 break-words"><b>{l.action.replace(/[._]/g, ' ')}</b> <span className="text-quiet break-all">{l.target}</span>{l.detail?.reason && <span className="block text-quiet">{l.detail.reason}</span>}</span><span className="text-quiet">{t.actor} {l.actor ?? l.actor_role} · {when(l.created_at)}</span></li>)}</ul>
      {more && <button className="btn mt-3" disabled={a.busy} onClick={() => load(lines[lines.length - 1].id)}>{t.more}</button>}</section></>;
}
/** The protected Super Admin area. Every request is checked on the server again; hiding this screen is not the protection. */
export default function Admin({ me, refresh }: { me: any; refresh: () => void }) {
  const t = w.admin, [tab, setTab] = useState<'overview' | 'billing' | 'admins' | 'log'>('overview');
  if (!me.adminReady) return <><h1>Admin</h1><TwoStep done={refresh} /></>;
  return <><h1>Admin</h1><div className="flex flex-wrap gap-2" role="tablist">{(['overview', 'billing', 'admins', 'log'] as const).map(k => <button key={k} role="tab" aria-selected={tab === k} className={`btn ${tab === k ? 'btn-main' : ''}`} onClick={() => setTab(k)}>{t.tabs[k]}</button>)}</div>
    {tab === 'overview' ? <Overview /> : tab === 'billing' ? <Billing again={done => <TwoStep again done={done} />} /> : tab === 'admins' ? <Administrators /> : <Log />}</>;
}
