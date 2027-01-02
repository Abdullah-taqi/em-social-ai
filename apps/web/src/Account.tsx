import { useState, type FormEvent, type ReactNode } from 'react';
import { brand } from '@em/core'; import { api, auth } from './api.ts'; import { Field, Icon, Logo, Problem, useAction } from './ui.tsx'; import { w } from './words.ts';
const vals = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };
export const Frame = ({ children }: { children: ReactNode }) => <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
  <section className="hero relative isolate flex flex-col justify-between gap-8 overflow-hidden px-6 py-7 text-white lg:p-14" style={{ boxShadow: 'none' }}>
    <span aria-hidden className="pointer-events-none absolute -top-24 -right-16 -z-10 size-72 rounded-full bg-white/10 lg:size-[26rem]" /><span aria-hidden className="pointer-events-none absolute -bottom-28 left-10 -z-10 size-64 rounded-full bg-violet/45 lg:size-96" style={{ animation: 'float 9s ease-in-out infinite' }} />
    <Logo light /><div className="grid gap-5"><h1 className="max-w-lg text-balance font-head text-3xl leading-[1.1] font-extrabold tracking-tight text-white lg:text-5xl">{brand.tagline}</h1><p className="text-lg font-semibold text-white/80">{brand.secondaryTagline}</p>
      <ul className="hidden gap-3 lg:grid">{w.brandPanel.map((x, i) => <li key={x} className="rise flex items-start gap-3 text-white/90" style={{ '--i': i + 2 } as any}><span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-white/20"><Icon name="check" className="size-3.5" /></span>{x}</li>)}</ul></div>
    <div aria-hidden className="hidden max-w-sm rounded-2xl border border-white/20 bg-white/12 p-4 shadow-2xl backdrop-blur-sm lg:block" style={{ animation: 'float 9s ease-in-out infinite' }}><div className="flex items-center gap-2 text-sm font-semibold text-white/85"><span className="size-2 rounded-full bg-[#ffd27a]" />Waiting for you<span className="ml-auto text-white/60">Fri, 7:00 pm</span></div><p className="mt-2 font-head font-bold text-white">Made to be given</p><p className="mt-1 text-sm text-white/75">A brass desk set that says thank you better than any card.</p><div className="mt-3 flex gap-2"><span className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-brand">Approve</span><span className="rounded-lg border border-white/30 px-3 py-1.5 text-sm font-semibold text-white">Review</span></div></div>
    <p className="hidden text-sm text-white/70 lg:block">{brand.name}</p></section>
  <main className="page-in mx-auto grid w-full max-w-md content-center gap-6 px-5 py-10">{children}</main></div>;
export function SignIn({ note }: { note?: string }) {
  const [view, setView] = useState<'in' | 'up' | 'reset'>(note ? 'up' : 'in'), [msg, setMsg] = useState(''), a = useAction(), t = w.auth;
  const go = (v: typeof view) => { setView(v); setMsg(''); };
  const submit = (e: FormEvent<HTMLFormElement>) => { const v = vals(e); a.run(async () => { if (view === 'in') await auth.signIn(v.email, v.password); else if (view === 'up') { if (await auth.signUp(v.email, v.password, v.name) === 'confirm') setMsg(t.confirm); } else { await auth.reset(v.email); setMsg(t.sent); } }); };
  return <Frame><div><h1>{{ in: t.in, up: t.up, reset: t.reset }[view]}</h1>{note && <p className="mt-2 text-quiet">{note}</p>}{view === 'up' && !note && <p className="mt-2 text-quiet">{t.upLine}</p>}</div>
    {msg ? <p role="status" className="rounded-lg bg-good-soft px-3 py-2 text-good">{msg}</p> : <form onSubmit={submit} className="grid gap-4" key={view}>
      {view === 'up' && <Field label={t.name} name="name" autoComplete="name" required maxLength={120} />}
      <Field label={t.email} name="email" type="email" autoComplete="email" required bad={a.bad('email')} />
      {view !== 'reset' && <Field label={t.password} name="password" type="password" minLength={8} required autoComplete={view === 'up' ? 'new-password' : 'current-password'} hint={view === 'up' ? t.hint : undefined} bad={a.bad('password')} />}
      <Problem error={a.error} /><button className="btn btn-main" disabled={a.busy}>{{ in: t.in, up: t.up, reset: t.send }[view]}</button></form>}
    {!auth.isLocal() && view !== 'reset' && <><div className="flex items-center gap-3 text-sm text-quiet"><hr className="flex-1 border-line" />or<hr className="flex-1 border-line" /></div><button className="btn" onClick={() => a.run(auth.google)}><svg aria-hidden viewBox="0 0 24 24" className="size-5"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-4.9 3.4-8.4z"/><path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.6 14.7a7.2 7.2 0 0 1 0-4.6v-3H1.8a12 12 0 0 0 0 10.7z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.2.6 4.4 1.7l3.3-3.3A12 12 0 0 0 1.8 7.1l3.8 3A7.200 7.200 0 0 1 12 4.8z"/></svg>{t.google}</button></>}
    <div className="flex flex-wrap gap-x-6"><button className="link" onClick={() => go(view === 'in' ? 'up' : 'in')}>{view === 'in' ? t.needOne : t.haveOne}</button>{view === 'in' && !auth.isLocal() && <button className="link" onClick={() => go('reset')}>{t.forgot}</button>}</div>
    {auth.isLocal() && <p className="text-sm text-quiet">{t.local}</p>}</Frame>;
}
export function NewPassword() { const a = useAction(); return <Frame><h1>{w.auth.newPass}</h1><form className="grid gap-4" onSubmit={e => { const v = vals(e); a.run(() => auth.newPassword(v.password)); }}><Field label={w.auth.password} name="password" type="password" minLength={8} required hint={w.auth.hint} autoComplete="new-password" /><Problem error={a.error} /><button className="btn btn-main" disabled={a.busy}>{w.auth.save}</button></form></Frame>; }
export function CreateBusiness({ done, canSample = false }: { done: (id: string) => void; canSample?: boolean }) {
  const a = useAction(), t = w.create;
  return <div className="max-w-lg"><h1>{t.title}</h1><p className="mt-2 text-quiet">{t.line}</p><form className="card mt-6 grid gap-5" onSubmit={e => { const v = vals(e); a.run(async () => done((await api('/businesses', 'POST', { ...v, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })).id)); }}>
    <Field label={t.name} name="name" required maxLength={120} bad={a.bad('name')} /><Field label={t.products} hint={t.productsEg} name="products" required maxLength={500} bad={a.bad('products')} />
    <div className="grid gap-5 sm:grid-cols-2"><Field label={t.region} name="region" required maxLength={120} /><Field label={t.country} name="country" required maxLength={80} defaultValue="India" /></div>
    <Field label={t.goal}>{id => <select id={id} name="goal" required defaultValue="enquiries">{Object.entries(w.goals).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
    <Problem error={a.error} /><button className="btn btn-main" disabled={a.busy}>{t.go}</button></form>
    {canSample && <div className="card mt-6 grid gap-2"><h2>{w.sample.try}</h2><p className="text-quiet">{w.sample.tryLine}</p><button className="btn justify-self-start" disabled={a.busy} onClick={() => a.run(async () => done((await api('/sample', 'POST')).id))}>{a.busy ? w.sample.making : w.sample.try}</button></div>}</div>;
}
/** Opened from a Super Admin invitation link. Works only for the invited email, once (ADM-11, ADM-12). */
export function AdminInvite({ signedIn, done }: { signedIn: boolean; done: () => void }) {
  const a = useAction(), token = location.hash.slice(1), t = w.admin; if (!signedIn) return <SignIn note={t.acceptFirst} />;
  return <Frame><h1>{t.acceptTitle}</h1><p>{t.acceptLine}</p><Problem error={a.error} /><button className="btn btn-main" disabled={a.busy} onClick={() => a.run(async () => { await api('/admin/accept-invite', 'POST', { token }); history.replaceState(null, '', '/admin-invite'); done(); })}>{t.accept}</button></Frame>;
}
export function Invite({ signedIn, done }: { signedIn: boolean; done: (id: string) => void }) {
  const a = useAction(), token = location.hash.slice(1); if (!signedIn) return <SignIn note={w.invite.first} />;
  return <Frame><h1>{w.invite.title}</h1><p>{w.invite.line}</p><Problem error={a.error} /><button className="btn btn-main" disabled={a.busy} onClick={() => a.run(async () => done((await api('/invitations/accept', 'POST', { token })).id))}>{w.invite.accept}</button><button className="link" onClick={() => auth.signOut()}>{w.auth.out}</button></Frame>;
}
