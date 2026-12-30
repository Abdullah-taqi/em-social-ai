import { useEffect, useRef, useState } from 'react'; import { Icon } from './ui.tsx'; import { w } from './words.ts';
export const initial = (n?: string) => (n?.trim()[0] ?? '?').toUpperCase();
/** A business picker that looks like the rest of the app (the plain browser list was hard to read and hard to tap). */
export function Switcher({ list, cur, onPick, onNew, compact = false, align = 'left' }: { list: any[]; cur?: any; onPick: (id: string) => void; onNew: () => void; compact?: boolean; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; addEventListener('pointerdown', away); addEventListener('keydown', key); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', key); }; }, [open]);
  const pick = (f: () => void) => () => { setOpen(false); f(); };
  return <div ref={box} className="relative min-w-0"><button type="button" aria-haspopup="listbox" aria-expanded={open} title={cur?.name} onClick={() => setOpen(o => !o)} className={'flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-white text-left shadow-[0_1px_1px_rgb(17_24_39/.04)] transition-[border-color,box-shadow] hover:border-[#c9c6f7] ' + (compact ? 'justify-center p-1.5' : 'px-2.5 py-1.5')}>
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft font-head font-extrabold text-brand">{initial(cur?.name)}</span>
    {!compact && <><span className="side-label min-w-0 flex-1 truncate font-semibold">{cur?.name ?? w.common.chooseBusiness}</span><Icon name="updown" className="side-label size-4 shrink-0 text-quiet" /></>}</button>
    {open && <div role="listbox" className={'menu ' + (align === 'right' ? 'right-0 origin-top-right' : 'left-0')} style={{ width: 'max(100%, 16rem)' }}>
      {list.map(b => <button key={b.id} role="option" aria-selected={b.id === cur?.id} className="menu-item" onClick={pick(() => onPick(b.id))}><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft font-head font-extrabold text-brand">{initial(b.name)}</span><span className="min-w-0 flex-1 break-words">{b.name}</span>{b.id === cur?.id && <Icon name="check" className="size-5 shrink-0 text-brand" />}</button>)}
      <hr className="my-1.5 border-line" /><button className="menu-item text-brand" onClick={pick(onNew)}><span className="grid size-8 shrink-0 place-items-center rounded-lg border border-dashed border-brand"><Icon name="plus" className="size-4" /></span>{w.create.another}</button></div>}</div>;
}
const KEYS: [string, string][] = [['G then H', 'Home'], ['G then C', 'Content'], ['G then A', 'Calendar'], ['G then M', 'Media'], ['G then B', 'My Business'], ['G then S', 'Settings'], ['N', 'Write a new post'], ['/  or  Ctrl K', 'Jump to a page'], ['[', 'Open or close the sidebar'], ['?', 'Show this list'], ['← →  T', 'Calendar: earlier, later, today']];
/** Quick jump (Ctrl K or /) and the shortcut list (?). Plain keys are ignored while typing in a field. */
export function Shortcuts({ id, go, toggleSide }: { id?: string; go: (to: string) => void; toggleSide: () => void }) {
  const [mode, setMode] = useState<'' | 'jump' | 'help'>(''), [q, setQ] = useState(''), [sel, setSel] = useState(0), g = useRef(0);
  const pages: [string, string][] = id ? [['Home', 'home'], ['Content', 'content'], ['Calendar', 'calendar'], ['Media', 'media'], ['My Business', 'business'], ['Settings', 'settings'], ['Write a new post', 'content/new']].map(([l, p]) => [l, `/b/${id}/${p}`]) : [];
  const hits = pages.filter(([l]) => l.toLowerCase().includes(q.toLowerCase()));
  useEffect(() => { const on = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setQ(''); setSel(0); setMode(m => m === 'jump' ? '' : 'jump'); return; }
    if (e.key === 'Escape') { setMode(''); return; } if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === '?') { setMode('help'); return; } if (k === '/') { e.preventDefault(); setQ(''); setSel(0); setMode('jump'); return; } if (k === '[') { toggleSide(); return; }
    if (!id) return; if (k === 'n') { go(`/b/${id}/content/new`); return; }
    if (Date.now() - g.current < 1200) { g.current = 0; const to = { h: 'home', c: 'content', a: 'calendar', m: 'media', b: 'business', s: 'settings' }[k]; if (to) go(`/b/${id}/${to}`); return; } if (k === 'g') g.current = Date.now(); };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on); }, [id, go, toggleSide]);
  if (!mode) return null; const close = () => setMode('');
  return <div className="fixed inset-0 z-50 grid place-items-start justify-items-center bg-ink/40 p-4 pt-[12vh] backdrop-blur-[2px]" onPointerDown={e => { if (e.target === e.currentTarget) close(); }}>
    <div role="dialog" aria-modal aria-label={mode === 'jump' ? 'Jump to a page' : 'Keyboard shortcuts'} className="menu static mt-0! max-h-[85vh]! w-full max-w-md p-3" style={{ animationName: 'pop-in' }}>
      {mode === 'jump' ? <><div className="relative mb-2"><Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-quiet" /><input autoFocus className="pl-10!" placeholder="Jump to…" value={q} onChange={e => { setQ(e.target.value); setSel(0); }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(s + 1, hits.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(s - 1, 0)); } else if (e.key === 'Enter' && hits[sel]) { close(); go(hits[sel][1]); } }} /></div>
        {hits.length ? hits.map(([l, to], i) => <button key={to} className={'menu-item ' + (i === sel ? 'bg-brand-soft' : '')} onMouseEnter={() => setSel(i)} onClick={() => { close(); go(to); }}>{l}</button>) : <p className="p-3 text-quiet">Nothing found</p>}</>
      : <><div className="mb-2 flex items-center justify-between px-1"><h2>Keyboard shortcuts</h2><button className="btn min-h-9 px-3" onClick={close}>Close</button></div><ul className="grid gap-1">{KEYS.map(([k, d]) => <li key={k} className="flex items-center justify-between gap-3 px-1 py-1.5"><span>{d}</span><span className="flex gap-1">{k.split(/\s+/).filter(x => x !== 'then' && x !== 'or').map((x, i) => <kbd key={i}>{x}</kbd>)}</span></li>)}</ul></>}</div></div>;
}
