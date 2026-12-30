import { lazy, StrictMode, Suspense, useCallback, useEffect, useState } from 'react'; import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import '@fontsource-variable/inter'; import '@fontsource-variable/plus-jakarta-sans'; import './styles.css';
import { brand } from '@em/core'; import { api, auth, getToken, init, onAuth, recovering } from './api.ts'; import { CreateBusiness, Frame, Invite, NewPassword, SignIn } from './Account.tsx'; import { All, Business, Home, Settings } from './Pages.tsx'; import { Content } from './Content.tsx'; import { Calendar } from './Calendar.tsx'; import { Media } from './Media.tsx'; import { Loading } from './ui.tsx'; import { w } from './words.ts';
const Admin = lazy(() => import('./Admin.tsx'));
const ICON: Record<string, string> = { home: 'M3 11 12 4l9 7v9H3z', content: 'M4 4h16v16H4zM4 15l5-5 5 6 3-3 3 3', calendar: 'M4 6h16v14H4zM4 11h16M8 3v5M16 3v5', business: 'M4 10h16v10H4zM3 10l2-6h14l2 6', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M9 14v6', all: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', admin: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z' };
function App() {
  const [me, setMe] = useState<any>(), [signedIn, setSignedIn] = useState<boolean>(), [error, setError] = useState<string>(), go = useNavigate(), { pathname } = useLocation();
  const load = useCallback(async () => { setError(undefined); const t = await getToken(); if (!t) { setMe(undefined); setSignedIn(false); return; } try { setMe(await api('/me')); setSignedIn(true); } catch (e: any) { if (e.status !== 401) setError(e.message); } }, []);
  useEffect(() => { load(); return onAuth(load); }, [load]);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  if (error) return <Frame><Loading error={error} retry={load} /><button className="link" onClick={() => auth.signOut()}>{w.auth.out}</button></Frame>;
  if (signedIn === undefined) return <Frame><Loading /></Frame>;
  if (recovering) return <NewPassword />;
  const open = async (id: string) => { await load(); go(`/b/${id}/home`); };
  if (pathname === '/invite') return <Invite signedIn={signedIn} done={open} />;
  if (!signedIn || !me) return <SignIn />;
  const [, area, id, page = 'home', sub] = pathname.split('/'), list: any[] = me.businesses, cur = area === 'b' ? list.find(b => b.id === id) : undefined, owned = list.filter(b => b.is_owner);
  if (!list.length && area !== 'new' && area !== 'admin') return <Navigate to="/new" replace />;
  if (!['b', 'all', 'new', 'admin'].includes(area) || (area === 'b' && !cur) || (area === 'all' && !owned.length)) return <Navigate to={owned.length > 1 ? '/all' : `/b/${list[0]?.id}/home`} replace />;
  const base = cur ?? list[0], links: [string, string][] = [...(base ? ['home', 'content', 'calendar', 'media', 'business', 'settings'].map(k => [k, `/b/${base.id}/${k}`] as [string, string]) : []), ...(owned.length > 1 ? [['all', '/all'] as [string, string]] : []), ...(me.isAdmin ? [['admin', '/admin'] as [string, string]] : [])];
  const p = { id: cur?.id, refresh: load };
  return <div className="mx-auto max-w-[1320px] md:grid md:grid-cols-[236px_minmax(0,1fr)]">
    <header className="flex items-center gap-4 border-line bg-white px-4 py-3 max-md:border-b md:sticky md:top-0 md:h-dvh md:flex-col md:items-stretch md:gap-5 md:border-r md:bg-transparent md:py-6"><p className="font-head text-xl font-bold whitespace-nowrap">{brand.shortName}</p>
      {base && <select aria-label={w.common.chooseBusiness} className="min-w-0 max-md:flex-1" value={cur?.id ?? ''} onChange={e => go(e.target.value === '+' ? '/new' : `/b/${e.target.value}/${cur ? page : 'home'}`)}>{!cur && <option value="" disabled>{w.common.chooseBusiness}</option>}{list.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="+">{w.create.another}</option></select>}
      <nav className="z-10 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:flex max-md:border-t max-md:border-line max-md:bg-white max-md:px-1 max-md:pb-[max(6px,env(safe-area-inset-bottom))] md:grid md:gap-1">{links.map(([k, to]) => <NavLink key={k} to={to} className={({ isActive }) => `flex items-center rounded-lg font-semibold max-md:min-h-14 max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:gap-0.5 max-md:pt-1.5 max-md:text-center max-md:text-[13px] max-md:leading-tight max-md:font-medium md:min-h-11 md:gap-3 md:px-3 ${isActive ? 'text-brand md:bg-brand-soft' : 'text-quiet'}`}><svg viewBox="0 0 24 24" className="w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[k]} /></svg>{(w.nav as any)[k]}</NavLink>)}</nav>
      {brand.signature && <p className="mt-auto text-sm text-quiet max-md:hidden">{brand.signature}</p>}</header>
    <main className="grid content-start gap-6 px-4 pt-6 pb-28 md:px-10 md:py-9" key={pathname}>{area === 'new' ? <CreateBusiness done={open} /> : area === 'all' ? <All workspace={me.workspace} refresh={load} /> : area === 'admin' ? <Suspense fallback={<Loading />}><Admin /></Suspense> : page === 'content' ? <Content id={cur!.id} sub={sub} /> : page === 'calendar' ? <Calendar id={cur!.id} /> : page === 'media' ? <Media id={cur!.id} /> : page === 'business' ? <Business {...p} /> : page === 'settings' ? <Settings {...p} /> : <Home {...p} />}</main></div>;
}
const root = createRoot(document.getElementById('root')!);
const boot = () => init().then(() => root.render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>), e => root.render(<Frame><Loading error={e.message} retry={boot} /></Frame>));
boot();
