import { useState } from 'react';
import { api } from './api.ts'; import { Loading, Problem, Tag, useAction, useApi } from './ui.tsx'; import { w } from './words.ts';
/** What your AI has learned (BRD-9, LRN-3, LRN-4): likes and dislikes in plain words. One skipped post never becomes a rule; the owner chooses rules. */
export function Learned({ id }: { id: string }) {
  const { data, error, reload } = useApi<{ items: any[] }>(`/businesses/${id}/taste`), a = useAction(), t = w.learn, [sure, setSure] = useState(false);
  if (!data) return <Loading error={error} retry={reload} />;
  const post = (path: string, body: object) => a.run(async () => { await api(`/businesses/${id}/taste/${path}`, 'POST', body); setSure(false); reload(); });
  const state = (x: any) => x.state === 'prefer' ? t.rulePrefer : x.state === 'avoid' ? t.ruleAvoid : x.state === 'lean_towards' ? t.leanTowards : x.state === 'lean_away' ? t.leanAway : t.mixed;
  return <section className="card grid gap-4 p-5 sm:p-7"><div><h2>{t.title}</h2><p className="text-quiet">{t.line}</p></div><Problem error={a.error} />
    {!data.items.length ? <p>{t.empty}</p> : <ul className="divide-y divide-line">{data.items.map(x => <li key={x.trait} className="grid gap-2 py-3"><div className="flex flex-wrap items-center gap-2"><b className="break-words">{x.label}</b><Tag tone={x.state === 'avoid' || x.state === 'lean_away' ? 'bad' : x.state === 'mixed' ? 'plain' : 'good'}>{state(x)}</Tag></div>
      <p className="text-sm text-quiet">{t.liked}: {t.times(x.likes)} · {t.notLiked}: {t.times(x.dislikes)}</p>
      {x.offer && <p className="rounded-lg bg-brand-soft px-3 py-2">{x.offer === 'avoid' ? t.offerAvoid : t.offerPrefer}</p>}
      <div className="flex flex-wrap gap-2">{x.offer && <button className="btn btn-main" disabled={a.busy} onClick={() => post('rules', { trait: x.trait, mode: x.offer })}>{x.offer === 'avoid' ? t.avoid : t.prefer}</button>}
        {x.rule && <button className="btn" disabled={a.busy} onClick={() => post('rules/remove', { trait: x.trait })}>{t.stop}</button>}
        <button className="btn" disabled={a.busy} onClick={() => post('forget', { trait: x.trait })}>{t.forget}</button></div></li>)}</ul>}
    {data.items.length > 0 && (sure ? <div className="grid gap-2 rounded-lg bg-warn-soft p-3"><p className="font-semibold">{t.sure}</p><div className="flex gap-2"><button className="btn btn-bad" disabled={a.busy} onClick={() => post('forget', { trait: null })}>{t.yes}</button><button className="btn" onClick={() => setSure(false)}>{t.no}</button></div></div> : <button className="btn justify-self-start" onClick={() => setSure(true)}>{t.forgetAll}</button>)}
    <p className="text-sm text-quiet">{t.note}</p></section>;
}
