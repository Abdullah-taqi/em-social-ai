import { lazy, StrictMode, Suspense, useCallback, useEffect, useState } from 'react'; import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom';
import '@fontsource-variable/inter/wght.css'; import '@fontsource-variable/plus-jakarta-sans/wght.css'; import './styles.css';
import { api, auth, getToken, init, onAuth, prefetch, recovering, savedMe, saveMe } from './api.ts'; import { AdminInvite, CreateBusiness, Frame, Invite, NewPassword, SignIn } from './Account.tsx'; import { Home } from './Home.tsx'; import { Icon, Loading, Logo, Mark, useAction } from './ui.tsx'; import { initial, Switcher } from './Shell.tsx'; import { w } from './words.ts';
// Each screen is its own small download, fetched in the background right after sign-in so moving around never waits.
const chunks = { content: () => import('./Content.tsx'), calendar: () => import('./Calendar.tsx'), media: () => import('./Media.tsx'), pages: () => import('./Pages.tsx'), admin: () => import('./Admin.tsx') };
const Content = lazy(() => chunks.content().then(m => ({ default: m.Content }))), Calendar = lazy(() => chunks.calendar().then(m => ({ default: m.Calendar }))), Media = lazy(() => chunks.media().then(m => ({ default: m.Media })));
const Business = lazy(() => chunks.pages().then(m => ({ default: m.Business }))), Settings = lazy(() => chunks.pages().then(m => ({ default: m.Settings }))), Alerts = lazy(() => chunks.pages().then(m => ({ default: m.Alerts }))), More = lazy(() => chunks.pages().then(m => ({ default: m.More }))), Admin = lazy(chunks.admin);
const warm: Record<string, (id: string) => void> = {
  content: id => { chunks.content(); prefetch(`/businesses/${id}/content?filter=waiting`); }, calendar: () => { chunks.calendar(); }, media: id => { chunks.media(); prefetch(`/businesses/${id}/media`); },
  business: id => { chunks.pages(); prefetch(`/businesses/${id}`); }, settings: id => { chunks.pages(); prefetch(`/businesses/${id}`); prefetch(`/businesses/${id}/instagram`); }, more: () => { chunks.pages(); }, home: id => prefetch(`/businesses/${id}`) };
const NavItem = ({ k, to, id, tab, label }: { k: string; to: string; id?: string; tab?: boolean; label: string }) => { const hint = () => { if (id) warm[k]?.(id); };
  return <NavLink to={to} title={tab ? undefined : label} className={tab ? 'tab-item' : 'nav-item'} onPointerEnter={hint} onFocus={hint} onTouchStart={hint}><Icon name={k} className={tab ? 'size-6 shrink-0' : 'size-5 shrink-0'} />{tab ? label : <span className="side-label">{label}</span>}</NavLink>; };
const Bell = ({ to }: { to: string }) => { const [n, setN] = useState(0); const loc = useLocation();
  useEffect(() => { let off = false; const get = () => api('/notifications/count').then((r: any) => { if (!off) setN(r.unread); }).catch(() => {}); get(); const i = setInterval(get, 60000); window.addEventListener('alerts-changed', get); return () => { off = true; clearInterval(i); window.removeEventListener('alerts-changed', get); }; }, [loc.pathname]);
  return <NavLink to={to} aria-label={n ? `${w.alerts.bell}, ${n} new` : w.alerts.bell} title={w.alerts.bell} className="relative grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-white text-ink hover:border-brand"><Icon name="bell" className="size-5" />{n > 0 && <span className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-bad px-1 text-xs font-bold text-white">{n > 9 ? '9+' : n}</span>}</NavLink>; };
function App() {
  const [me, setMe] = useState<any>(savedMe), [signedIn, setSignedIn] = useState<boolean | undefined>(() => savedMe() ? true : undefined), [error, setError] = useState<string>(), go = useNavigate(), { pathname } = useLocation(), [shut, setShut] = useState(() => { try { const v = localStorage.getItem('em-side'); return v ? v === 'shut' : innerWidth < 1024; } catch { return false; } });
  const toggleSide = useCallback(() => setShut(v => { try { localStorage.setItem('em-side', v ? 'open' : 'shut'); } catch { /* private mode */ } return !v; }), []);
  const load = useCallback(async () => { setError(undefined); const t = await getToken(); if (!t) { setMe(undefined); setSignedIn(false); return; } try { const m = await api('/me'); saveMe(m); setMe(m); setSignedIn(true); } catch (e: any) { if (e.status !== 401) setError(e.message); } }, []);
  useEffect(() => { load(); return onAuth(load); }, [load]);
  useEffect(() => { scrollTo(0, 0); }, [pathname]);
  useEffect(() => { if (signedIn) (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 800)))(() => Object.values(chunks).forEach(f => f().catch(() => {}))); }, [signedIn]);
  if (error && !me) return <Frame><Loading error={error} retry={load} /><button className="link" onClick={() => auth.signOut()}>{w.auth.out}</button></Frame>;
  if (signedIn === undefined) return <Frame><Loading /></Frame>;
  if (recovering) return <NewPassword />;
  const open = async (id: string) => { await load(); go(`/b/${id}/home`); };
  if (pathname === '/admin-invite') return <AdminInvite signedIn={signedIn} done={async () => { await load(); go('/admin'); }} />;
  if (pathname === '/invite') return <Invite signedIn={signedIn} done={open} />;
  if (!signedIn || !me) return <SignIn />;
  const [, area, id, page = 'home', sub] = pathname.split('/'), list: any[] = me.businesses, cur = area === 'b' ? list.find(b => b.id === id) : undefined, owned = list.filter(b => b.is_owner);
  if (!list.length && area !== 'new' && area !== 'admin') return <Navigate to="/new" replace />;
  if (!['b', 'all', 'new', 'admin'].includes(area) || (area === 'b' && !cur) || (area === 'all' && !owned.length)) return <Navigate to={owned.length > 1 ? '/all' : `/b/${list[0]?.id}/home`} replace />;
  const base = cur ?? list[0], p = { id: cur?.id, refresh: load }, showAll = owned.length > 1, name = me.profile?.full_name || '', bid = base?.id as string | undefined;
  const side: [string, string][] = ['home', 'content', 'media', 'business', 'settings'].map(k => [k, w.nav[k as keyof typeof w.nav]]), tabs: [string, string][] = ['home', 'content', 'media', 'business', 'more'].map(k => [k, w.nav[k as keyof typeof w.nav]]);
  const pick = (i: string) => go(`/b/${i}/${cur && page !== 'more' ? page : 'home'}`), switcher = (compact = false, align: 'left' | 'right' = 'left') => base && <Switcher list={list} cur={cur ?? base} compact={compact} align={align} onPick={pick} onNew={() => go('/new')} />;
  return <div className={'side min-h-dvh ' + (shut ? 'collapsed md:pl-[84px]' : 'md:pl-[264px]')}>
    <aside className={'sidebar z-30 hidden md:fixed md:inset-y-0 md:left-0 md:flex md:flex-col md:gap-5 md:px-5 md:py-6 ' + (shut ? 'md:w-[84px]' : 'md:w-[264px]')}><div className={'flex items-center ' + (shut ? 'justify-center' : 'justify-between')}><NavLink to={bid ? `/b/${bid}/home` : '/'} aria-label={w.nav.home}>{shut ? <Mark className="size-10" tile="#fff" ink="#4F46E5" dot="#7C3AED" /> : <Logo light />}</NavLink></div>
      <button onClick={toggleSide} aria-label={shut ? 'Open sidebar' : 'Close sidebar'} title={shut ? 'Open sidebar' : 'Close sidebar'} className="absolute top-[1.65rem] -right-3.5 z-30 grid size-7 place-items-center rounded-full border border-line bg-white text-quiet shadow-card transition-colors hover:border-[#c9c6f7] hover:text-brand"><Icon name="left" className={'size-4 transition-transform duration-300 ' + (shut ? 'rotate-180' : '')} /></button>
      {switcher(shut)}
      <nav className="grid gap-1">{bid && side.map(([k, label]) => <NavItem key={k} k={k} to={`/b/${bid}/${k}`} id={bid} label={label} />)}{(showAll || me.isAdmin) && <hr className="my-2 border-line" />}{showAll && <NavItem k="all" to="/all" label={w.nav.all} />}{me.isAdmin && <NavItem k="admin" to="/admin" label={w.nav.admin} />}</nav>
      <div className="mt-auto" />
      <div className={shut ? 'grid justify-items-center gap-2' : 'account grid gap-3 rounded-2xl border p-3'} title={name}><div className="flex items-start gap-3"><span className="chip grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft font-head font-bold text-brand">{initial(name)}</span>{!shut && <span className="min-w-0 flex-1 self-center break-words font-semibold leading-snug">{name || 'Your account'}</span>}</div>
        <button className={'btn min-h-10 ' + (shut ? 'size-10 p-0' : 'w-full')} onClick={() => auth.signOut()} aria-label={w.auth.out} title={w.auth.out}><Icon name="logout" className="size-5" />{!shut && w.auth.out}</button></div></aside>
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white/90 px-4 py-2.5 backdrop-blur md:hidden"><NavLink to={bid ? `/b/${bid}/home` : '/'} aria-label={w.nav.home} className="flex shrink-0 items-center gap-2"><Mark className="size-8" /><span className="hidden font-head text-[0.95rem] leading-none font-extrabold tracking-tight min-[480px]:inline">EM Social <span className="text-violet">AI</span></span></NavLink><div className="ml-auto flex w-[78%] max-w-[20rem] min-w-0 items-center gap-2">{bid && <Bell to={`/b/${bid}/alerts`} />}<div className="min-w-0 flex-1">{switcher(false, 'right')}</div></div></header>
    <div className="flex min-h-dvh min-w-0 flex-col">
    {bid && <header className="sticky top-0 z-10 hidden items-center justify-between gap-4 border-b border-line/70 bg-white/80 px-10 py-3 backdrop-blur-md md:flex"><p className="min-w-0 break-words font-head text-lg font-bold leading-snug">{(cur ?? base)?.name}</p><span className="flex items-center gap-3"><Bell to={`/b/${bid}/alerts`} /><NavLink className="btn btn-main shrink-0" to={`/b/${bid}/content/new`}><Icon name="plus" className="size-5" />{w.nav.newPost}</NavLink></span></header>}
    {cur?.is_demo && <SampleBanner id={cur.id} done={async () => { await load(); go('/'); }} />}
    <main className="page-in flex-1 mx-auto grid w-full max-w-[1280px] content-start gap-6 px-4 pt-5 pb-6 md:px-10 md:py-9" key={pathname}><Suspense fallback={<Loading />}>
      {area === 'new' ? <CreateBusiness done={open} canSample={me.isAdmin} /> : area === 'all' ? <All workspace={me.workspace} refresh={load} /> : area === 'admin' ? <Admin me={me} refresh={load} /> : page === 'content' ? <Content id={cur!.id} sub={sub} /> : page === 'calendar' ? <Navigate to={`/b/${cur!.id}/content/calendar`} replace /> : page === 'media' ? <Media id={cur!.id} />
        : page === 'business' ? <Business {...p} id={cur!.id} /> : page === 'setup' ? <Setup id={cur!.id} /> : page === 'settings' ? <Settings {...p} id={cur!.id} /> : page === 'alerts' ? <Alerts id={cur!.id} /> : page === 'more' ? <More id={cur!.id} me={me} showAll={showAll} /> : <Home id={cur!.id} />}</Suspense></main>
    <footer className="border-t border-line px-4 py-4 pb-24 text-sm text-quiet md:px-10 md:pb-4">© 2026 EM Social AI · {w.content.footer}</footer></div>
    {bid && pathname !== `/b/${bid}/content/new` && <NavLink to={`/b/${bid}/content/new`} aria-label={w.nav.newPost} className="btn btn-main fixed right-4 bottom-[5.6rem] z-20 size-14 rounded-full p-0 shadow-lg md:hidden"><Icon name="plus" className="size-6" /></NavLink>}
    {bid && <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(.6rem,env(safe-area-inset-bottom))] z-20 flex rounded-2xl border border-line bg-white/95 px-1 shadow-[0_12px_32px_-10px_rgb(15_18_38/.28)] backdrop-blur md:hidden">{tabs.map(([k, label]) => <NavItem key={k} k={k} tab to={`/b/${bid}/${k}`} id={bid} label={label} />)}</nav>}</div>;
}
const Setup = lazy(() => import('./Setup.tsx').then(m => ({ default: m.Setup })));
function SampleBanner({ id, done }: { id: string; done: () => void }) {
  const a = useAction(), [ask, setAsk] = useState(false), t = w.sample;
  return <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#f3dfb6] bg-warn-soft px-4 py-2 text-[.95rem] font-semibold text-warn md:px-10"><span className="min-w-0 flex-1 basis-80">{t.banner}</span>
    {ask ? <span className="flex flex-wrap items-center gap-2"><span>{t.sure}</span><button className="btn btn-bad min-h-9 py-1" disabled={a.busy} onClick={() => a.run(async () => { await api(`/businesses/${id}/sample/delete`, 'POST'); done(); })}>{t.yes}</button><button className="btn" onClick={() => setAsk(false)}>{t.no}</button></span> : <button className="btn min-h-9 py-1" onClick={() => setAsk(true)}>{t.del}</button>}</div>;
}
const All = lazy(() => chunks.pages().then(m => ({ default: m.All })));
const root = createRoot(document.getElementById('root')!);
const show = () => root.render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
// With details saved from last time the app opens at once and checks in the background; otherwise it waits for its settings first.
const boot = () => { const ready = init(); if (savedMe()) show(); else ready.then(show, e => root.render(<Frame><Loading error={e.message} retry={boot} /></Frame>)); ready.catch(() => {}); };
boot();
