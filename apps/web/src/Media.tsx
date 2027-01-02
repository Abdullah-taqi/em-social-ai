import { useState } from 'react'; import { Link } from 'react-router-dom';
import { Icon } from './ui.tsx'; import { api, upload } from './api.ts'; import { Loading, Problem, Tag, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
const size = (b: number) => b >= 1048576 ? `${(b / 1048576).toFixed(b >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
const secs = (ms: number) => `${Math.round(ms / 1000)} s`;
export function Thumb({ m, className = '' }: { m: { media_type: string; url: string | null }; className?: string }) {
  if (!m.url) return <div className={'grid place-items-center bg-brand-soft text-quiet ' + className}>{m.media_type === 'video' ? w.media.video : w.media.photo}</div>;
  return m.media_type === 'video' ? <video src={m.url + '#t=0.1'} preload="metadata" muted playsInline className={'bg-black object-cover ' + className} /> : <img src={m.url} alt="" loading="lazy" className={'object-cover ' + className} />;
}
export function Media({ id }: { id: string }) {
  const { data, error, reload } = useApi(`/businesses/${id}/media`), a = useAction(), [rights, setRights] = useState(false), [status, setStatus] = useState<string[]>([]), [busy, setBusy] = useState(''), [ask, setAsk] = useState(''), t = w.media;
  if (!data) return <Loading error={error} retry={reload} />;
  const send = async (files: File[]) => {
    if (!rights) { setStatus([t.needRights]); return; }
    const out: string[] = [];
    for (const [i, f] of files.entries()) {
      setBusy(`${t.adding} ${i + 1} ${t.of} ${files.length}`);
      try { const r = await upload(`/businesses/${id}/media?rights=1&name=${encodeURIComponent(f.name)}`, f); out.push(`${f.name}: ${r.duplicate ? t.dupe : t.added}`); }
      catch (e: any) { out.push(`${f.name}: ${e.message}`); }
      setStatus([...out]);
    }
    setBusy(''); reload();
  };
  const pct = Math.min(100, Math.round((data.used_bytes / data.limit_bytes) * 100));
  return <><div className="flex flex-wrap items-end justify-between gap-4"><div><h1>{t.title}</h1><p className="mt-1 text-quiet">{data.items.length} {data.items.length === 1 ? t.photo.toLowerCase() : t.photo.toLowerCase() + 's'} · {t.storage}: {size(data.used_bytes)} / {size(data.limit_bytes)}</p></div><div className="bar w-44" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t.storage}><i style={{ width: `${Math.max(pct, 2)}%` }} /></div></div>
    <section className="card grid gap-4 border-dashed border-[#c9c6f7] bg-[#fbfbff]"><div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center"><span className="hidden size-14 place-items-center rounded-2xl bg-brand-soft text-brand sm:grid"><Icon name="media" className="size-7" /></span><div className="grid gap-1"><p className="font-semibold">{t.line}</p><p className="text-sm text-quiet">{t.tips}</p></div></div>
      <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1 size-5 accent-brand" checked={rights} onChange={e => setRights(e.target.checked)} /><span>{t.rights}</span></label>
      <div><label className={'btn btn-main inline-flex cursor-pointer ' + (busy ? 'opacity-60' : '')}>{busy ? <span className="spin" aria-hidden /> : <Icon name="plus" className="size-5" />}{busy || t.choose}<input type="file" multiple hidden disabled={!!busy} accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime" onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) send(fs); }} /></label></div>
      {status.length > 0 && <ul role="status" className="grid gap-1 rounded-lg bg-brand-soft px-4 py-3">{status.map((s, i) => <li key={i} className="break-words">{s}</li>)}</ul>}</section>
    <Problem error={a.error} />
    {!data.items.length ? <p className="text-quiet">{t.empty}</p> : <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{data.items.map((m: any) => <li key={m.id} className="card card-link group grid content-start gap-2.5 overflow-hidden p-2.5 sm:p-3">
      <div className="relative"><Thumb m={m} className="aspect-square w-full rounded-xl" /><span className="absolute top-2 left-2 flex flex-wrap gap-1.5"><Tag>{m.media_type === 'video' ? `${t.video} ${m.duration_ms ? secs(m.duration_ms) : ''}` : t.photo}</Tag>{m.used > 0 && <Tag tone="good">{t.used}</Tag>}</span></div>
      <p className="truncate px-0.5 text-sm text-quiet" title={m.original_name ?? ''}>{m.original_name ?? ''} · {size(m.bytes)}</p>
      <form className="grid gap-2" onSubmit={e => { e.preventDefault(); const note = String(new FormData(e.currentTarget).get('note') ?? ''); a.run(() => api(`/media/${m.id}`, 'PATCH', { note })).then(ok => ok && reload()); }}>
        <input name="note" aria-label={t.note} placeholder={t.note} defaultValue={m.user_note ?? ''} maxLength={300} /><button className="btn">{t.saveNote}</button></form>
      {ask === m.id ? <div className="grid gap-2"><p>{t.sure}</p><button className="btn btn-bad" disabled={a.busy} onClick={() => a.run(() => api(`/media/${m.id}`, 'DELETE')).then(ok => { setAsk(''); if (ok) reload(); })}>{t.yes}</button><button className="btn" onClick={() => setAsk('')}>{t.no}</button></div> : <button className="btn btn-bad border-transparent bg-transparent shadow-none" onClick={() => setAsk(m.id)}>{t.delete}</button>}</li>)}</ul>}</>;
}

/** On a post: shows what is attached and lets the person choose from the library. Choosing sends the post for approval again. */
export function Attach({ id, c, reload, editable }: { id: string; c: any; reload: () => void; editable: boolean }) {
  const t = w.media.attach, a = useAction(), [open, setOpen] = useState(false), [pick, setPick] = useState<string[]>(c.media.map((m: any) => m.id)), lib = useApi(`/businesses/${id}/media?designs=1`);
  const fits = (m: any) => c.format === 'reel' ? m.media_type === 'video' : c.format === 'story' ? true : m.media_type === 'image', max = c.format === 'carousel' ? 10 : 1;
  const toggle = (mid: string) => setPick(p => p.includes(mid) ? p.filter(x => x !== mid) : max === 1 ? [mid] : p.length < max ? [...p, mid] : p);
  return <section className="card grid max-w-2xl gap-3"><h2>{t.title}</h2>
    {c.media.length ? <ul className="flex flex-wrap gap-2">{c.media.map((m: any) => <li key={m.id} className="grid gap-1"><Thumb m={m} className="size-24 rounded-lg" />{m.url && <a className="link text-sm" href={m.url} download>{t.download}</a>}</li>)}</ul> : <p className="text-quiet">{t.none}</p>}
    {editable && !open && <button className="btn justify-self-start" onClick={() => { setPick(c.media.map((m: any) => m.id)); setOpen(true); }}>{c.media.length ? t.change : t.choose}</button>}
    {open && <>{!lib.data ? <Loading error={lib.error} retry={lib.reload} /> : <>
      <p className="font-semibold">{t.hint[c.format]}</p>{c.status !== 'draft' && <p className="text-quiet">{t.changes}</p>}
      {!lib.data.items.filter(fits).length ? <p>{t.empty}</p> : <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">{lib.data.items.filter(fits).map((m: any) => { const n = pick.indexOf(m.id); return <li key={m.id}><button type="button" aria-pressed={n >= 0} aria-label={`${m.media_type} ${m.original_name ?? ''}`} onClick={() => toggle(m.id)} className={'relative block w-full overflow-hidden rounded-lg border-2 ' + (n >= 0 ? 'border-brand' : 'border-transparent')}><Thumb m={m} className="aspect-square w-full" />{n >= 0 && <span className="absolute top-1 left-1 grid size-7 place-items-center rounded-full bg-brand font-bold text-white">{n + 1}</span>}</button></li>; })}</ul>}
      <Link className="link" to={`/b/${id}/media`}>{t.add}</Link><Problem error={a.error} />
      <div className="flex gap-3"><button className="btn btn-main" disabled={a.busy} onClick={() => a.run(() => api(`/content/${c.id}/media`, 'PUT', { expected: c.current_version, assets: pick })).then(ok => { if (ok) { setOpen(false); reload(); } })}>{t.save}</button><button className="btn" onClick={() => setOpen(false)}>{t.cancel}</button></div></>}</>}</section>;
}
