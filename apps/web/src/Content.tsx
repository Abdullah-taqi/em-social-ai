import { useEffect, useState, type FormEvent } from 'react'; import { Link, useNavigate, useSearchParams } from 'react-router-dom'; import { Design } from './Design.tsx';
import { api } from './api.ts'; import { Attach } from './Media.tsx'; import { Field, Loading, Problem, Tag, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
const TONE: Record<string, 'good' | 'warn' | 'bad' | 'plain'> = { approved: 'good', scheduled: 'good', published: 'good', pending_approval: 'warn', needs_review: 'warn', failed: 'bad', rejected: 'bad' };
const fmt = (iso: string | null, tz: string) => iso ? new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: tz }).format(new Date(iso)) : w.content.noTime;
/** "YYYY-MM-DDTHH:mm" in the business's own time zone, for a date-time box. */
const local = (iso: string | null, tz: string) => { if (!iso) return ''; const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso)).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
export const dayKey = (iso: string, tz: string) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(iso));
const Status = ({ s }: { s: string }) => <Tag tone={TONE[s] ?? 'plain'}>{w.status[s] ?? s}</Tag>;
export const Card = ({ c, tz, to, extra }: { c: any; tz: string; to: string; extra?: React.ReactNode }) => <article className="card grid gap-2">
  <div className="flex flex-wrap items-center gap-2"><Status s={c.status} /><span className="text-quiet">{w.kind[c.format]}</span><span className="text-quiet">{fmt(c.scheduled_at, tz)}</span></div>
  <p className="line-clamp-3 break-words">{c.hook || c.caption ? <><b>{c.hook}</b>{c.hook && c.caption ? ' ' : ''}{c.caption}</> : <span className="text-quiet">{w.content.noText}</span>}</p>
  <div className="flex flex-wrap items-center gap-3">{extra}<Link className="btn" to={to}>{w.content.review}</Link></div></article>;
const useTz = (id: string) => { const { data } = useApi(`/businesses/${id}`); return data?.timezone as string | undefined; };

export function Content({ id, sub }: { id: string; sub?: string }) {
  return sub === 'design' ? <Design id={id} /> : sub === 'new' ? <Write id={id} /> : sub ? <Review id={id} cid={sub} /> : <List id={id} />;
}
/** Festivals in the next 60 days, from the real calendar. One tap opens the design screen with that festival chosen (FCL-1). */
function Upcoming({ id }: { id: string }) {
  const { data } = useApi<any>(`/businesses/${id}/festivals/upcoming?days=60`), t = w.upcoming; if (!data?.items?.length) return null;
  const when = (d: string, n: number) => n === 0 ? t.today : n === 1 ? t.tomorrow : t.inDays(n), nice = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return <section className="card grid gap-3" aria-label={t.title}><div><h2>{t.title}</h2><p className="text-quiet">{t.line}</p></div>
    <ul className="grid gap-2 sm:grid-cols-2">{data.items.map((f: any) => <li key={f.id + f.date} className="flex items-center justify-between gap-3 rounded-lg border border-line p-3"><div className="flex items-center gap-3"><span className="inline-block size-8 shrink-0 rounded-full border border-line" style={{ background: f.swatch }} aria-hidden /><div><div className="font-medium">{f.label}</div><div className="text-quiet">{nice(f.date)} · {when(f.date, f.in_days)}{f.how === 'moon' ? ' · ' + t.checkMoon : ''}</div></div></div><Link className="btn" to={`/b/${id}/content/design?festival=${f.id}`}>{t.make}</Link></li>)}</ul>
    <p className="text-quiet">{t.note}</p></section>;
}
function List({ id }: { id: string }) {
  const [filter, setFilter] = useState<'waiting' | 'all'>('waiting'), [picked, setPicked] = useState<string[]>([]), [note, setNote] = useState(''), a = useAction(), tz = useTz(id);
  const { data, error, reload } = useApi<any[]>(`/businesses/${id}/content?filter=${filter}`), t = w.content; if (!data || !tz) return <Loading error={error} retry={reload} />;
  const approve = () => a.run(async () => { const r = await api('/content/approve', 'POST', { items: data.filter(c => picked.includes(c.id)).map(c => ({ id: c.id, version: c.current_version })) });
    setNote(`${r.approved.length} ${t.approvedN}${r.skipped ? `, ${r.skipped} ${t.changedN}` : ''}`); setPicked([]); reload(); });
  return <><div className="flex flex-wrap items-center justify-between gap-3"><h1>{t.title}</h1><Link className="btn btn-main" to={`/b/${id}/content/new`}>{t.write}</Link></div>
    <Upcoming id={id} />
    <div className="flex gap-2" role="tablist">{(['waiting', 'all'] as const).map(k => <button key={k} role="tab" aria-selected={filter === k} className={`btn ${filter === k ? 'btn-main' : ''}`} onClick={() => { setFilter(k); setPicked([]); setNote(''); }}>{k === 'waiting' ? t.waitingTab : t.allTab}</button>)}</div>
    {data.some(c => c.status === 'pending_approval' && !c.social_account_id) && <p className="rounded-lg bg-brand-soft px-4 py-3">{t.approveNote}</p>}
    {note && <p role="status" className="rounded-lg bg-brand-soft px-4 py-3 font-semibold">{note}</p>}<Problem error={a.error} />
    {filter === 'waiting' && data.length > 1 && <button className="btn justify-self-start" onClick={() => setPicked(picked.length === data.length ? [] : data.map(c => c.id))}>{picked.length === data.length ? w.content.pickNone : w.content.pickAll}</button>}
    {!data.length ? <div className="card max-w-xl"><h2>{filter === 'waiting' ? t.empty : t.emptyAll}</h2><p className="mt-2 text-quiet">{t.line}</p></div> : <div className="grid gap-4 md:grid-cols-2">{data.map(c => <Card key={c.id} c={c} tz={tz} to={`/b/${id}/content/${c.id}`}
      extra={c.status === 'pending_approval' && <><button className="btn btn-main" disabled={a.busy} onClick={() => a.run(async () => { await api('/content/approve', 'POST', { items: [{ id: c.id, version: c.current_version }] }); setNote(`1 ${t.approvedN}`); reload(); })}>{t.approve}</button><label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={picked.includes(c.id)} onChange={e => setPicked(p => e.target.checked ? [...p, c.id] : p.filter(x => x !== c.id))} />{w.content.pick}</label></>} />)}</div>}
    {picked.length > 0 && <div className="fixed inset-x-0 bottom-16 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-line bg-white p-3 shadow-lg md:bottom-6"><span className="font-semibold">{picked.length} {t.selected}</span><button className="btn btn-main" disabled={a.busy} onClick={approve}>{t.approveSelected}</button></div>}</>;
}
function PostNow({ c, reload }: { c: any; reload: () => void }) {
  const t = w.postNow, a = useAction(), [ask, setAsk] = useState<'' | 'now' | 'sched'>(''), [acct, setAcct] = useState<string>(c.social_account_id ?? c.accounts?.[0]?.id ?? ''), publishing = c.status === 'publishing', waiting = c.status === 'scheduled',
    [when, setWhen] = useState(() => c.scheduled_at && new Date(c.scheduled_at) > new Date() ? local(c.scheduled_at, c.timezone) : '');
  useEffect(() => { if (!publishing && !waiting) return; const i = setInterval(reload, publishing ? 5000 : 30000); return () => clearInterval(i); }, [publishing, waiting, reload]);
  if (c.status === 'published') return <section className="card max-w-2xl bg-good-soft"><h2>{t.done}</h2><p>{t.check}</p></section>;
  if (publishing) return <section className="card max-w-2xl" role="status"><h2>{t.title}</h2><p>{t.busy}</p></section>;
  if (waiting) return <section className="card grid max-w-2xl gap-3 bg-good-soft" role="status"><h2>{t.schedDone}</h2><p>{t.schedOn} <b>@{c.accounts.find((x: any) => x.id === c.social_account_id)?.username}</b> {fmt(c.scheduled_at, c.timezone)}. {t.waitNote}</p><Problem error={a.error} />
    <button className="btn justify-self-start" disabled={a.busy} onClick={() => a.run(() => api(`/content/${c.id}/unschedule`, 'POST')).then(ok => ok && reload())}>{t.cancel}</button></section>;
  if (c.status !== 'approved') return null;
  const name = c.accounts.find((x: any) => x.id === acct)?.username, go = (path: string, body: object) => a.run(() => api(`/content/${c.id}/${path}`, 'POST', { expected: c.current_version, account: acct, ...body })).then(ok => { setAsk(''); if (ok) reload(); }),
    soon = !when, past = !!when && new Date(when).getTime() < Date.now() + 3 * 60000, nowMin = new Date(Date.now() + 3 * 60000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return <section className="card grid max-w-2xl gap-3"><h2>{t.title}</h2><p role="status" className="rounded-lg bg-warn-soft px-3 py-2 text-warn">{t.notYet}</p>
    {!c.accounts.length ? <p>{t.needConnect}</p> : !c.media.length ? <p>{t.needMedia}</p> : !ask ? <>{c.accounts.length > 1 && <label className="grid gap-1">{t.to}<select value={acct} onChange={e => setAcct(e.target.value)}>{c.accounts.map((x: any) => <option key={x.id} value={x.id}>@{x.username}</option>)}</select></label>}
      <label className="grid gap-1">{t.when} <span className="text-sm text-quiet">({w.post.yourTime})</span><input type="datetime-local" min={nowMin} value={when} onChange={e => setWhen(e.target.value)} /></label>{past && <p role="alert" className="text-bad">{t.past}</p>}<Problem error={a.error} />
      <div className="flex flex-wrap gap-3"><button className="btn btn-main" disabled={soon || past} title={soon ? t.pickTime : past ? t.past : undefined} onClick={() => setAsk('sched')}>{t.schedGo}</button><button className="btn" onClick={() => setAsk('now')}>{t.now}</button></div></>
      : <><p className="font-semibold">{ask === 'now' ? <>{t.confirm} @{name}.</> : <>{t.schedConfirm} @{name} {when.replace('T', ` ${t.at} `)}.</>}</p><p>{ask === 'now' ? t.warn : t.schedWarn}</p><Problem error={a.error} />
        <div className="flex flex-wrap gap-3"><button className="btn btn-main" disabled={a.busy} onClick={() => ask === 'now' ? go('post-now', { confirm: 'POST' }) : go('schedule', { when, confirm: 'SCHEDULE' })}>{ask === 'now' ? t.yes : t.schedYes}</button><button className="btn" disabled={a.busy} onClick={() => setAsk('')}>{t.no}</button></div></>}</section>;
}
function Review({ id, cid }: { id: string; cid: string }) {
  const { data: c, error, reload } = useApi(`/content/${cid}`), a = useAction(), go = useNavigate(), [mode, setMode] = useState<'view' | 'edit' | 'move' | 'reject'>('view'), t = w.post; if (!c) return <Loading error={error} retry={reload} />;
  const back = `/b/${id}/content`, done = () => { setMode('view'); reload(); }, live = !['publishing', 'published'].includes(c.status);
  const post = (path: string, body?: object) => a.run(() => api(path, 'POST', body)).then(ok => ok && done());
  const form = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };
  return <><Link className="link" to={back}>← {t.back}</Link><h1>{t.title}</h1>
    <article className="card grid max-w-2xl gap-3"><div className="flex flex-wrap items-center gap-2"><Status s={c.status} /><span className="text-quiet">{w.kind[c.format]}</span></div>{c.attention_reason && ['needs_review', 'failed'].includes(c.status) && <p role="status" className="rounded-lg bg-warn-soft px-3 py-2 font-semibold text-warn">{w.attention[c.attention_reason] ?? w.attention.meta_rejected}</p>}
      <p><b>{t.when}:</b> {fmt(c.scheduled_at, c.timezone)} <span className="text-sm text-quiet">({t.yourTime})</span></p>
      {c.hook && <p className="text-lg font-bold break-words">{c.hook}</p>}{c.caption && <p className="break-words whitespace-pre-wrap">{c.caption}</p>}{c.cta && <p className="break-words"><b>{t.cta}</b> {c.cta}</p>}
      {c.hashtags.length > 0 && <p className="break-words text-brand">{c.hashtags.map((h: string) => '#' + h).join(' ')}</p>}{!c.hook && !c.caption && <p className="text-quiet">{t.empty}</p>}
      {c.status === 'approved' && !c.social_account_id && <p className="rounded-lg bg-brand-soft px-3 py-2">{t.approved}</p>}</article>
    <Attach id={id} c={c} reload={reload} editable={live && mode === 'view'} />
    {mode === 'view' && <PostNow c={c} reload={reload} />}
    <Problem error={a.error} />
    {mode === 'view' && ['draft', 'pending_approval'].includes(c.status) && !c.social_account_id && <p className="max-w-2xl rounded-lg bg-brand-soft px-4 py-3">{t.approveNote}</p>}
    {mode === 'view' && <div className="flex max-w-2xl flex-wrap gap-3">
      {c.status === 'draft' && <button className="btn btn-main" disabled={a.busy} onClick={() => post(`/content/${cid}/submit`)}>{t.send}</button>}
      {c.status === 'pending_approval' && <button className="btn btn-main" disabled={a.busy} onClick={() => a.run(() => api('/content/approve', 'POST', { items: [{ id: cid, version: c.current_version }] })).then(ok => ok && done())}>{t.approve}</button>}
      {live && <button className="btn" onClick={() => setMode('edit')}>{t.edit}</button>}{live && <button className="btn" onClick={() => setMode('move')}>{t.move}</button>}
      {live && c.status !== 'rejected' && <button className="btn btn-bad" onClick={() => setMode('reject')}>{t.reject}</button>}
      {['draft', 'rejected'].includes(c.status) && <button className="btn btn-bad" disabled={a.busy} onClick={() => a.run(() => api(`/content/${cid}`, 'DELETE')).then(ok => ok && go(back))}>{t.delete}</button>}</div>}
    {mode === 'edit' && <form className="card grid max-w-2xl gap-4" onSubmit={e => { const f = form(e); a.run(() => api(`/content/${cid}`, 'PUT', { ...f, hashtags: f.hashtags ?? '', expected: c.current_version })).then(ok => ok && done()); }}>
      <Words c={c} /><p className="text-quiet">{t.editNote}</p><div className="flex gap-3"><button className="btn btn-main" disabled={a.busy}>{t.saveEdit}</button><button type="button" className="btn" onClick={() => setMode('view')}>{t.cancel}</button></div></form>}
    {mode === 'move' && <form className="card grid max-w-2xl gap-4" onSubmit={e => { const f = form(e); a.run(() => api(`/content/${cid}/reschedule`, 'POST', { when: f.when })).then(ok => ok && done()); }}>
      <Field label={t.when} hint={t.yourTime}>{i => <input id={i} name="when" type="datetime-local" required defaultValue={local(c.scheduled_at, c.timezone)} />}</Field>
      <div className="flex gap-3"><button className="btn btn-main" disabled={a.busy}>{t.saveMove}</button><button type="button" className="btn" onClick={() => setMode('view')}>{t.cancel}</button></div></form>}
    {mode === 'reject' && <form className="card grid max-w-2xl gap-4" onSubmit={e => { const f = form(e); a.run(() => api(`/content/${cid}/reject`, 'POST', { reason: f.reason || null, note: f.note ?? '' })).then(ok => ok && done()); }}>
      <Field label={t.rejectWhy}>{i => <select id={i} name="reason" defaultValue="other">{Object.entries(w.reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
      <Field label={t.rejectNote}>{i => <textarea id={i} name="note" rows={3} maxLength={500} />}</Field>
      <div className="flex gap-3"><button className="btn btn-bad" disabled={a.busy}>{t.rejectGo}</button><button type="button" className="btn" onClick={() => setMode('view')}>{t.cancel}</button></div></form>}
    {c.history.length > 0 && <section className="card max-w-2xl"><h2>{t.history}</h2><ul className="mt-2 divide-y divide-line">{c.history.map((h: any, i: number) => <li key={i} className="py-2"><b>{w.actions[h.action] ?? h.action}</b> <span className="text-quiet">{fmt(h.created_at, c.timezone)}</span>{h.reason && <span> · {w.reasons[h.reason]}</span>}{h.note && <p className="break-words text-quiet">{h.note}</p>}</li>)}</ul></section>}</>;
}
const Words = ({ c }: { c?: any }) => { const t = w.post; return <>
  <Field label={t.hook}>{i => <input id={i} name="hook" maxLength={200} defaultValue={c?.hook ?? ''} />}</Field>
  <Field label={t.caption}>{i => <textarea id={i} name="caption" rows={7} maxLength={2200} defaultValue={c?.caption ?? ''} />}</Field>
  <Field label={t.cta}>{i => <input id={i} name="cta" maxLength={200} defaultValue={c?.cta ?? ''} />}</Field>
  <Field label={t.hashtags} hint={t.hashtagsHint}>{i => <input id={i} name="hashtags" maxLength={1000} defaultValue={(c?.hashtags ?? []).map((h: string) => '#' + h).join(' ')} />}</Field></>; };
function AiBox({ id }: { id: string }) {
  const t = w.ai, a = useAction(), { data: st, reload } = useApi(`/businesses/${id}/ai/status`), [idea, setIdea] = useState(''), [req, setReq] = useState(() => crypto.randomUUID()), [done, setDone] = useState(false);
  if (!st) return null;
  const go = (e: React.MouseEvent<HTMLButtonElement>) => { const form = e.currentTarget.closest('form')!, get = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
    setDone(false); a.run(async () => { const r = await api(`/businesses/${id}/ai/write`, 'POST', { idea, format: get('format').value, request: req });
      get('hook').value = r.hook; get('caption').value = r.caption; get('cta').value = r.cta; get('hashtags').value = r.hashtags.split(' ').filter(Boolean).map((h: string) => '#' + h).join(' '); setReq(crypto.randomUUID()); setDone(true); }).then(() => reload()); };
  return <section className="grid gap-3 rounded-xl bg-brand-soft p-4"><h2>{t.title}</h2>
    {!st.ready ? <p>{t.notReady}</p> : !st.enabled ? <p>{t.off}</p> : <><p>{t.line}</p>
      <Field label={t.idea} hint={t.ideaHint}>{i => <textarea id={i} rows={3} maxLength={1000} value={idea} onChange={e => setIdea(e.target.value)} />}</Field>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className="btn btn-main" disabled={a.busy || idea.trim().length < 3} onClick={go}>{a.busy ? t.busy : t.go}</button><span className="text-quiet">{t.left(st.used, st.limit)}</span></div>
      {done && <p className="rounded-lg bg-white px-3 py-2">{t.done}</p>}<Problem error={a.error} /></>}</section>;
}
function Write({ id }: { id: string }) {
  const a = useAction(), go = useNavigate(), t = w.post, [params] = useSearchParams(), photo = /^[0-9a-f-]{36}$/.test(params.get('photo') ?? '') ? params.get('photo')! : '';   // a festival design made just before
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>, how = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value'), send = how === 'send' || how === 'approve';
    a.run(async () => { const r = await api(`/businesses/${id}/content`, 'POST', { format: f.format, hook: f.hook, caption: f.caption, cta: f.cta, hashtags: f.hashtags, when: f.when || null, submit: send && !photo }); let v = 1;
      if (photo) { v = (await api(`/content/${r.id}/media`, 'PUT', { expected: 1, assets: [photo] })).version; if (send) await api(`/content/${r.id}/submit`, 'POST'); }   // the picture is added first, so approval covers the final version
      if (how === 'approve') await api('/content/approve', 'POST', { items: [{ id: r.id, version: v }] }); go(`/b/${id}/content/${r.id}`); }); };
  return <><Link className="link" to={`/b/${id}/content`}>← {t.back}</Link><h1>{t.newTitle}</h1><p className="max-w-xl text-quiet">{t.newLine}</p>
    <form className="card grid max-w-2xl gap-4" onSubmit={submit}>
      <Field label={t.kind}>{i => <select id={i} name="format" defaultValue={['image', 'story', 'reel'].includes(params.get('kind') ?? '') ? params.get('kind')! : undefined}>{Object.entries(w.kind).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
      {photo ? <p className="rounded-lg bg-brand-soft px-3 py-2">{w.design.attached}</p> : <Link className="btn w-fit" to={`/b/${id}/content/design`}>{w.design.open}</Link>}<AiBox id={id} /><Words /><Field label={t.when} hint={t.yourTime}>{i => <input id={i} name="when" type="datetime-local" />}</Field><Problem error={a.error} />
      <div className="flex flex-wrap gap-3"><button className="btn btn-main" name="submit" value="approve" disabled={a.busy}>{w.content.approveSend}</button><button className="btn" name="submit" value="send" disabled={a.busy}>{t.send}</button><button className="btn" name="submit" value="draft" disabled={a.busy}>{t.draft}</button></div></form></>;
}
