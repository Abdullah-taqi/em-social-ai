import { useEffect, useState } from 'react';
import { api } from './api.ts'; import { Loading, Problem, Tag, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
/** The weekly plan (STR-8, STR-9, WK-15). Recommended is the default; the AI plan shows as coming soon and cannot be chosen. */
export function WeeklyPlan({ id, onSaved, saveLabel }: { id: string; onSaved?: () => void; saveLabel?: string }) {
  const { data, error, reload } = useApi<any>(`/businesses/${id}/plan`), a = useAction(), t = w.plan, [p, setP] = useState<any>(), [done, setDone] = useState(false);
  useEffect(() => { if (data && !p) setP(data.plan); }, [data]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!data || !p) return <Loading error={error} retry={reload} />;
  const set = (k: string, v: any) => { setP({ ...p, [k]: v }); setDone(false); }, custom = p.strategy === 'custom', shown = custom ? p : { ...p, ...data.preset }, total = p.feed + p.reels;
  const toggle = (d: number) => set('days', p.days.includes(d) ? p.days.filter((x: number) => x !== d) : [...p.days, d].sort());
  const num = (k: string, max: number, label: string) => <label className="grid gap-1"><span className="font-medium">{label}</span><input type="number" inputMode="numeric" min={0} max={max} value={p[k]} onChange={e => set(k, Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0))))} className="w-28" /><span className="text-sm text-quiet">{t.perWeek}</span></label>;
  const bad = custom && (total < 1 || total > 14 || !p.days.length);
  const save = () => a.run(async () => { await api(`/businesses/${id}/plan`, 'PUT', { strategy: p.strategy, feed: p.feed, reels: p.reels, stories: p.stories, days: p.days, review_weekday: p.review_weekday, review_hour: p.review_hour }); setDone(true); reload(); onSaved?.(); });
  const card = (k: 'recommended' | 'custom' | 'ai', h: string, line: string) => { const off = k === 'ai', on = p.strategy === k;
    return <label className={'flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 ' + (on ? 'border-brand bg-brand-soft' : 'border-line') + (off ? ' cursor-not-allowed opacity-60' : '')}><input type="radio" name="strategy" className="mt-1 size-5" disabled={off} checked={on} onChange={() => set('strategy', k)} /><span className="grid gap-1"><span className="flex flex-wrap items-center gap-2 font-semibold">{h}{off && <Tag>{t.soon}</Tag>}{k === 'recommended' && <Tag tone="good">{w.plan.default}</Tag>}</span><span className="text-quiet">{line}</span>{k === 'recommended' && on && <span className="font-semibold">{t.summary(shown.feed, shown.reels, shown.stories)}</span>}</span></label>; };
  return <section className="card grid gap-5 p-5 sm:p-7"><div><h2>{t.title}</h2><p className="text-quiet">{t.line}</p></div>
    <div className="grid gap-3" role="radiogroup">{card('recommended', t.recommended, t.recommendedLine)}{card('custom', t.custom, t.customLine)}{card('ai', t.ai, t.aiLine)}</div>
    {custom && <div className="grid gap-4"><div className="flex flex-wrap gap-5">{num('feed', 14, t.feed)}{num('reels', 14, t.reels)}{num('stories', 35, t.stories)}</div>
      <div><span className="font-medium">{t.days}</span><div className="mt-2 flex flex-wrap gap-2">{[1, 2, 3, 4, 5, 6, 0].map(d => <button key={d} type="button" aria-pressed={p.days.includes(d)} onClick={() => toggle(d)} className={'btn ' + (p.days.includes(d) ? 'btn-main' : '')}>{t.short[d]}</button>)}</div></div>{bad && <p className="font-semibold text-bad">{t.tooMany}</p>}</div>}
    <div className="grid gap-2"><div><h3 className="font-semibold">{t.reviewTitle}</h3><p className="text-quiet">{t.reviewLine}</p></div>
      <div className="flex flex-wrap gap-4"><label className="grid gap-1"><span className="font-medium">{t.reviewDay}</span><select value={p.review_weekday} onChange={e => set('review_weekday', +e.target.value)}>{t.dayNames.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></label>
        <label className="grid gap-1"><span className="font-medium">{t.reviewTime}</span><select value={p.review_hour} onChange={e => set('review_hour', +e.target.value)}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{`${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}`}</option>)}</select></label></div></div>
    <Problem error={a.error} /><div className="flex flex-wrap items-center gap-4"><button className="btn btn-main" disabled={a.busy || bad} onClick={save}>{saveLabel ?? t.save}</button>{done && <span role="status" className="font-semibold text-good">{t.saved}</span>}</div></section>;
}
