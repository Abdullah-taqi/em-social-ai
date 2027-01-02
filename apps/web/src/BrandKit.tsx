import { useEffect, useState } from 'react';
import { api, getToken } from './api.ts'; import { Problem, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
const KEYS = ['logo', 'name', 'tagline', 'phone', 'email', 'website'] as const;
/** Logo and what appears on every design (DSN-11). Each item is its own on/off choice, and each has a fixed place on the design. */
export function BrandKit({ id, b, refresh }: { id: string; b: any; refresh: () => void }) {
  const t = w.kit, a = useAction(), { data: lg, reload } = useApi<{ image: string | null }>(`/businesses/${id}/logo`), [rights, setRights] = useState(false), [up, setUp] = useState(false), [err, setErr] = useState('');
  const [show, setShow] = useState<Record<string, boolean>>({ logo: true, name: true, tagline: true, phone: true, email: true, website: true, ...(b.design_show ?? {}) });
  useEffect(() => { setShow(s => ({ ...s, ...(b.design_show ?? {}) })); }, [b.design_show]);
  const have: Record<string, string | null> = { logo: lg?.image ? 'y' : null, name: b.name, tagline: b.tagline, phone: b.contact_phone, email: b.contact_email, website: b.website };
  const toggle = (k: string) => { const next = { ...show, [k]: !show[k] }; setShow(next); a.run(async () => { await api(`/businesses/${id}`, 'PATCH', { design_show: next }); refresh(); }); };
  const send = async (f?: File) => { if (!f) return; setErr(''); setUp(true);
    try { const r = await fetch(`/api/businesses/${id}/logo?rights=1`, { method: 'POST', headers: { authorization: 'Bearer ' + (await getToken()), 'content-type': f.type || 'application/octet-stream' }, body: f }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'We could not add this logo. Please try again.'); reload(); refresh(); }
    catch (e: any) { setErr(e.message); } finally { setUp(false); } };
  return <section className="card grid gap-5 p-5 sm:p-7"><div><h2>{t.title}</h2><p className="text-quiet">{t.line}</p></div>
    <div className="flex flex-wrap items-center gap-4"><div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white">{lg?.image ? <img src={lg.image} alt={t.logo} className="max-h-full max-w-full object-contain" /> : <span className="px-2 text-center text-sm text-quiet">{t.noLogo}</span>}</div>
      <div className="grid gap-2"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5" checked={rights} onChange={e => setRights(e.target.checked)} /><span>{t.rights}</span></label>
        <div className="flex flex-wrap gap-2"><label className={'btn btn-main ' + (!rights || up ? 'pointer-events-none opacity-50' : 'cursor-pointer')}>{up ? t.uploading : lg?.image ? t.replace : t.upload}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!rights || up} onChange={e => { send(e.target.files?.[0]); e.target.value = ''; }} /></label>
          {lg?.image && <button className="btn" disabled={a.busy} onClick={() => a.run(async () => { await api(`/businesses/${id}/logo`, 'DELETE'); reload(); refresh(); })}>{t.remove}</button>}</div><p className="text-sm text-quiet">{t.hint}</p></div></div>
    {err && <p role="alert" className="font-semibold text-bad">{err}</p>}<Problem error={a.error} />
    <fieldset><legend className="font-semibold">{t.show}</legend><ul className="mt-2 divide-y divide-line">{KEYS.map(k => <li key={k} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2"><div className="min-w-0"><div className="font-medium">{t.items[k]}</div><div className="break-words text-sm text-quiet">{k === 'logo' ? (have.logo ? '' : t.needLogo) : have[k] ?? `${t.missing}. ${t.addIn}`}{k !== 'logo' && have[k] ? String(have[k]).replace(/^https?:\/\//, '') : ''}</div></div>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" role="switch" className="size-6" checked={!!show[k]} disabled={!have[k]} onChange={() => toggle(k)} /><span className="sr-only">{t.items[k]}</span><span aria-hidden className="w-8 text-sm font-semibold">{show[k] && have[k] ? 'On' : 'Off'}</span></label></li>)}</ul></fieldset></section>;
}
