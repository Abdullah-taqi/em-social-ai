import { useEffect, useRef, useState } from 'react'; import { Icon } from './ui.tsx'; import { w } from './words.ts';
export const initial = (n?: string) => (n?.trim()[0] ?? '?').toUpperCase();
/** A business picker that looks like the rest of the app (the plain browser list was hard to read and hard to tap). */
export function Switcher({ list, cur, onPick, onNew, compact = false, align = 'left' }: { list: any[]; cur?: any; onPick: (id: string) => void; onNew: () => void; compact?: boolean; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; addEventListener('pointerdown', away); addEventListener('keydown', key); return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', key); }; }, [open]);
  const pick = (f: () => void) => () => { setOpen(false); f(); };
  return <div ref={box} className="relative min-w-0"><button type="button" aria-haspopup="listbox" aria-expanded={open} title={cur?.name} onClick={() => setOpen(o => !o)} className={'switcher flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-white text-left shadow-[0_1px_1px_rgb(17_24_39/.04)] transition-[border-color,box-shadow,background-color] hover:border-[#c9c6f7] ' + (compact ? 'justify-center p-1.5' : 'px-2.5 py-1.5')}>
    <span className="chip grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft font-head font-extrabold text-brand">{initial(cur?.name)}</span>
    {!compact && <><span className="min-w-0 flex-1 break-words font-semibold leading-snug">{cur?.name ?? w.common.chooseBusiness}</span><Icon name="updown" className="side-label size-4 shrink-0 text-quiet" /></>}</button>
    {open && <div role="listbox" className={'menu ' + (align === 'right' ? 'right-0 origin-top-right' : 'left-0')} style={{ width: 'max(100%, 16rem)' }}>
      {list.map(b => <button key={b.id} role="option" aria-selected={b.id === cur?.id} className="menu-item" onClick={pick(() => onPick(b.id))}><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft font-head font-extrabold text-brand">{initial(b.name)}</span><span className="min-w-0 flex-1 break-words">{b.name}</span>{b.id === cur?.id && <Icon name="check" className="size-5 shrink-0 text-brand" />}</button>)}
      <hr className="my-1.5 border-line" /><button className="menu-item text-brand" onClick={pick(onNew)}><span className="grid size-8 shrink-0 place-items-center rounded-lg border border-dashed border-brand"><Icon name="plus" className="size-4" /></span>{w.create.another}</button></div>}</div>;
}
