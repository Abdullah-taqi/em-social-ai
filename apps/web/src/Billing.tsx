import { useState } from 'react'; import { api } from './api.ts'; import { Field, Loading, Problem, Tag, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
// Plans and manual billing for the Super Admin (PLN-1, PLN-2, PLN-11 to PLN-15). Money is collected by hand and recorded here.
const rs = (paise: number | null | undefined) => paise == null ? '' : '₹' + (paise / 100).toLocaleString('en-IN');
const rupees = (v: FormDataEntryValue | null) => v === null || v === '' ? null : Math.round(Number(v) * 100);
const dt = (iso?: string | null) => iso ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso)) : '';
const tone = (s?: string) => s === 'active' || s === 'trial' ? 'good' : s === 'renewal_due' || s === 'paused' || s === 'awaiting_payment' ? 'warn' : 'bad';

export default function Billing({ again }: { again: (done: () => void) => React.ReactNode }) {
  const t = w.admin.billing, { data: d, error, reload } = useApi('/admin/billing'), a = useAction(), [assign, setAssign] = useState<any>(), [edit, setEdit] = useState<any>(), [mode, setMode] = useState('paid'), [stop, setStop] = useState<{ kind: string; id: string; status: string; name: string }>();
  if (!d) return <Loading error={error} retry={reload} />;
  const stale = a.error?.code === 'two_step_stale';
  const done = () => { setAssign(undefined); setEdit(undefined); setStop(undefined); reload(); };
  const plan = (id: string) => d.plans.find((p: any) => p.id === id);
  const saveAssign = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), m = String(f.get('mode')), body: any = {
      reason: f.get('reason'), confirm: 'CONFIRM', plan_id: f.get('plan'), period: f.get('period'), mode: m, extra_slots: Number(f.get('extra') || 0), discount: rupees(f.get('discount')) ?? 0, notes: f.get('notes') || undefined };
    if (rupees(f.get('agreed')) !== null) body.agreed = rupees(f.get('agreed')); if (f.get('accounts')) body.accounts = Number(f.get('accounts'));
    if (f.get('starts')) body.starts_at = new Date(String(f.get('starts'))).toISOString(); if (f.get('ends')) body.expires_at = new Date(String(f.get('ends'))).toISOString();
    if (m === 'paid') body.payment = { amount: rupees(f.get('amount')), method: f.get('method'), reference: f.get('reference') || undefined, paid_on: f.get('paid_on') };
    a.run(() => api(`/admin/workspaces/${assign.id}/plan`, 'POST', body)).then(ok => ok && done()); };
  const savePlan = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget), n = (k: string) => f.get(k) === '' ? null : Number(f.get(k));
    a.run(() => api(`/admin/plans/${edit.id}`, 'POST', { reason: f.get('reason'), confirm: 'CONFIRM', name: f.get('name'), description: f.get('description'), price: rupees(f.get('price')) ?? 0, annual_price: rupees(f.get('annual')), extra_monthly: rupees(f.get('xm')), extra_annual: rupees(f.get('xa')),
      max_extra_slots: n('max'), accounts: Number(f.get('accounts')), active: f.get('active') === 'on', public: f.get('public') === 'on' })).then(ok => ok && done()); };
  const change = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); if (!stop) return; const reason = new FormData(e.currentTarget).get('reason');
    a.run(() => api(stop.kind === 'payment' ? `/admin/payments/${stop.id}/status` : `/admin/workspaces/${stop.id}/subscription`, 'POST', { reason, confirm: 'CONFIRM', status: stop.status })).then(ok => ok && done()); };
  const reasonBox = <Field label={w.admin.reason} name="reason" required minLength={3} maxLength={500} />;
  const sel = assign && plan(assign.plan_id);
  return <>{stale && again(() => a.run(async () => undefined))}<Problem error={stale ? undefined : a.error} />
    {assign && <form className="card grid max-w-2xl gap-4 border-brand" onSubmit={saveAssign}><h2>{t.assignTitle} {assign.name}</h2>
      <Field label={t.plan}>{id => <select id={id} name="plan" defaultValue={assign.plan_id ?? d.plans.find((p: any) => p.active)?.id} onChange={e => setAssign({ ...assign, plan_id: e.target.value })}>{d.plans.filter((p: any) => p.active).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}</Field>
      <Field label={t.period}>{id => <select id={id} name="period"><option value="monthly">{t.monthly}</option><option value="annual">{t.annual}</option></select>}</Field>
      <Field label={t.kind}>{id => <select id={id} name="mode" value={mode} onChange={e => setMode(e.target.value)}><option value="paid">{t.paid}</option><option value="trial">{t.trial}</option><option value="complimentary">{t.free}</option></select>}</Field>
      <Field label={t.accounts} hint={t.accountsHint} name="accounts" type="number" min={0} max={1000} placeholder={sel?.accounts ?? ''} />
      <Field label={t.extra} hint={sel?.max_extra_slots != null ? `${t.upTo} ${sel.max_extra_slots}` : t.noExtra} name="extra" type="number" min={0} max={sel?.max_extra_slots ?? 100} defaultValue={0} />
      {mode === 'paid' && <><Field label={t.agreed} hint={t.agreedHint} name="agreed" type="number" min={0} step="0.01" /><Field label={t.discount} name="discount" type="number" min={0} step="0.01" />
        <fieldset className="grid gap-4 rounded-xl border border-line p-4"><legend className="px-1 font-semibold">{t.paymentTitle}</legend>
          <Field label={t.amount} name="amount" type="number" min={1} step="0.01" required />
          <Field label={t.method}>{id => <select id={id} name="method">{Object.entries(t.methods).map(([k, l]) => <option key={k} value={k}>{l as string}</option>)}</select>}</Field>
          <Field label={t.reference} name="reference" maxLength={120} /><Field label={t.paidOn} name="paid_on" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></fieldset></>}
      <Field label={t.starts} hint={t.startsHint} name="starts" type="datetime-local" /><Field label={t.ends} hint={t.endsHint} name="ends" type="datetime-local" />
      <Field label={t.notes} name="notes" maxLength={500} />{reasonBox}<p className="text-quiet">{t.activateNote}</p>
      <div className="flex gap-3"><button className="btn btn-main" disabled={a.busy}>{t.assignGo}</button><button type="button" className="btn" onClick={() => setAssign(undefined)}>{w.admin.cancel}</button></div></form>}
    {edit && <form className="card grid max-w-2xl gap-4 border-brand" onSubmit={savePlan}><h2>{t.editTitle} {edit.name}</h2>
      <Field label={t.name} name="name" defaultValue={edit.name} required maxLength={60} /><Field label={t.description} name="description" defaultValue={edit.description} maxLength={300} />
      <Field label={t.monthlyPrice} name="price" type="number" min={0} step="0.01" defaultValue={edit.price / 100} required /><Field label={t.annualPrice} name="annual" type="number" min={0} step="0.01" defaultValue={edit.annual_price == null ? '' : edit.annual_price / 100} />
      <Field label={t.extraMonthly} name="xm" type="number" min={0} step="0.01" defaultValue={edit.extra_monthly == null ? '' : edit.extra_monthly / 100} /><Field label={t.extraAnnual} name="xa" type="number" min={0} step="0.01" defaultValue={edit.extra_annual == null ? '' : edit.extra_annual / 100} />
      <Field label={t.maxExtra} name="max" type="number" min={0} max={100} defaultValue={edit.max_extra_slots ?? ''} /><Field label={t.accounts} name="accounts" type="number" min={0} max={1000} defaultValue={edit.accounts ?? 0} required />
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="active" defaultChecked={edit.active} className="size-5 accent-brand" />{t.switchedOn}</label>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="public" defaultChecked={edit.public} className="size-5 accent-brand" />{t.shown}</label>
      <p className="text-quiet">{t.editNote}</p>{reasonBox}<div className="flex gap-3"><button className="btn btn-main" disabled={a.busy}>{w.admin.sure}</button><button type="button" className="btn" onClick={() => setEdit(undefined)}>{w.admin.cancel}</button></div></form>}
    {stop && <form className="card grid max-w-xl gap-4 border-brand" onSubmit={change}><h2>{stop.name}</h2><p className="text-quiet">{stop.kind === 'payment' ? t.payNote : t.subNote}</p>{reasonBox}<div className="flex gap-3"><button className="btn btn-main" disabled={a.busy}>{w.admin.sure}</button><button type="button" className="btn" onClick={() => setStop(undefined)}>{w.admin.cancel}</button></div></form>}
    <section className="card"><h2>{t.customers}</h2><ul className="mt-2 divide-y divide-line">{d.workspaces.map((x: any) => <li key={x.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center"><span className="min-w-0 break-words"><b>{x.name}</b> <span className="text-quiet">{x.owner}</span><br />
      {x.plan ? <><Tag tone={tone(x.state)}>{t.states[x.state] ?? x.state}</Tag> {x.plan}{x.complimentary && ` (${t.free.toLowerCase()})`}, {x.accounts_used} {t.of} {x.accounts_allowed} {t.accountsWord}, {t.until} {dt(x.expires_at)}{x.agreed > 0 && `, ${rs(x.agreed)}`}</> : <span className="text-quiet">{t.noPlan}</span>}</span>
      <span className="flex flex-wrap gap-2"><button className="btn" onClick={() => { setMode('paid'); setAssign({ id: x.id, name: x.name }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{x.plan ? t.renew : t.assign}</button>
        {x.plan && x.state !== 'paused' && <button className="btn" onClick={() => setStop({ kind: 'sub', id: x.id, status: 'paused', name: `${t.pause} ${x.name}` })}>{t.pause}</button>}
        {x.plan && x.state === 'paused' && <button className="btn" onClick={() => setStop({ kind: 'sub', id: x.id, status: 'active', name: `${t.resume} ${x.name}` })}>{t.resume}</button>}
        {x.plan && x.state !== 'cancelled' && <button className="btn" onClick={() => setStop({ kind: 'sub', id: x.id, status: 'cancelled', name: `${t.cancel} ${x.name}` })}>{t.cancel}</button>}</span></li>)}</ul></section>
    <section className="card"><h2>{t.plans}</h2><ul className="mt-2 divide-y divide-line">{d.plans.map((p: any) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span className="min-w-0 break-words"><b>{p.name}</b> {!p.active && <Tag tone="warn">{t.off}</Tag>}<br /><span className="text-quiet">{p.accounts ?? '-'} {t.accountsWord}, {rs(p.price)} {t.perMonth}{p.annual_price != null && `, ${rs(p.annual_price)} ${t.perYear}`}</span></span><button className="btn" onClick={() => setEdit(p)}>{t.edit}</button></li>)}</ul></section>
    <section className="card"><h2>{t.payments}</h2>{d.payments.length ? <ul className="mt-2 divide-y divide-line">{d.payments.map((p: any) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2"><span className="min-w-0 break-words"><b>{rs(p.amount)}</b> {p.workspace} <Tag tone={p.status === 'verified' ? 'good' : 'bad'}>{t.payStatus[p.status]}</Tag><br /><span className="text-quiet">{t.methods[p.method]} {p.reference}, {dt(p.paid_on)}, {p.recorded_by}</span></span>
      {p.status === 'verified' && <span className="flex gap-2"><button className="btn" onClick={() => setStop({ kind: 'payment', id: p.id, status: 'refunded', name: t.refund })}>{t.refund}</button><button className="btn" onClick={() => setStop({ kind: 'payment', id: p.id, status: 'rejected', name: t.reject })}>{t.reject}</button></span>}</li>)}</ul> : <p className="mt-2 text-quiet">{t.noPay}</p>}</section></>;
}
