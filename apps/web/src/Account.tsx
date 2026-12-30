import { useState, type FormEvent, type ReactNode } from 'react';
import { brand } from '@em/core'; import { api, auth } from './api.ts'; import { Field, Problem, useAction } from './ui.tsx'; import { w } from './words.ts';
const vals = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };
export const Frame = ({ children }: { children: ReactNode }) => <div className="min-h-dvh lg:grid lg:grid-cols-2">
  <div className="flex flex-col justify-between gap-6 bg-brand px-6 py-8 text-white lg:p-14"><p className="font-head text-2xl font-bold">{brand.name}</p><p className="font-head text-3xl font-bold leading-tight lg:text-5xl">{brand.tagline}</p>{brand.signature && <p className="hidden lg:block">{brand.signature}</p>}</div>
  <main className="mx-auto grid w-full max-w-md content-center gap-6 px-5 py-10">{children}</main></div>;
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
    {!auth.isLocal() && view !== 'reset' && <button className="btn" onClick={() => a.run(auth.google)}>{t.google}</button>}
    <div className="flex flex-wrap gap-x-6"><button className="link" onClick={() => go(view === 'in' ? 'up' : 'in')}>{view === 'in' ? t.needOne : t.haveOne}</button>{view === 'in' && !auth.isLocal() && <button className="link" onClick={() => go('reset')}>{t.forgot}</button>}</div>
    {auth.isLocal() && <p className="text-sm text-quiet">{t.local}</p>}</Frame>;
}
export function NewPassword() { const a = useAction(); return <Frame><h1>{w.auth.newPass}</h1><form className="grid gap-4" onSubmit={e => { const v = vals(e); a.run(() => auth.newPassword(v.password)); }}><Field label={w.auth.password} name="password" type="password" minLength={8} required hint={w.auth.hint} autoComplete="new-password" /><Problem error={a.error} /><button className="btn btn-main" disabled={a.busy}>{w.auth.save}</button></form></Frame>; }
export function CreateBusiness({ done }: { done: (id: string) => void }) {
  const a = useAction(), t = w.create;
  return <div className="max-w-lg"><h1>{t.title}</h1><p className="mt-2 text-quiet">{t.line}</p><form className="card mt-6 grid gap-5" onSubmit={e => { const v = vals(e); a.run(async () => done((await api('/businesses', 'POST', { ...v, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })).id)); }}>
    <Field label={t.name} name="name" required maxLength={120} bad={a.bad('name')} /><Field label={t.products} hint={t.productsEg} name="products" required maxLength={500} bad={a.bad('products')} />
    <div className="grid gap-5 sm:grid-cols-2"><Field label={t.region} name="region" required maxLength={120} /><Field label={t.country} name="country" required maxLength={80} defaultValue="India" /></div>
    <Field label={t.goal}>{id => <select id={id} name="goal" required defaultValue="enquiries">{Object.entries(w.goals).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
    <Problem error={a.error} /><button className="btn btn-main" disabled={a.busy}>{t.go}</button></form></div>;
}
export function Invite({ signedIn, done }: { signedIn: boolean; done: (id: string) => void }) {
  const a = useAction(), token = location.hash.slice(1); if (!signedIn) return <SignIn note={w.invite.first} />;
  return <Frame><h1>{w.invite.title}</h1><p>{w.invite.line}</p><Problem error={a.error} /><button className="btn btn-main" disabled={a.busy} onClick={() => a.run(async () => done((await api('/invitations/accept', 'POST', { token })).id))}>{w.invite.accept}</button><button className="link" onClick={() => auth.signOut()}>{w.auth.out}</button></Frame>;
}
