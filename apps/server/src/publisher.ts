// Posts approved content to Instagram at its scheduled time (IG-7, IG-8, D12).
// The rule that matters most: a publish request is sent at most once per post. If its answer is lost, we ask Instagram what
// happened and, if that is still unclear, stop and tell the customer. We never send it again on our own.
import type { Db } from './db.ts'; import { configFromEnv, makeClient } from './meta.mjs'; import { keyRingFromEnv, openToken } from './tokens.ts';
export type Asset = { id: string; storage_key: string; mime: string; media_type: string };
export type MediaUrl = (a: Asset) => Promise<string>;   // a link Instagram can fetch; real storage comes with the media library
const MAX_CAPTION = 2200, STUCK = '10 minutes';
class Stop extends Error { status: 'needs_review' | 'failed'; reason: string; detail: string; constructor(status: 'needs_review' | 'failed', reason: string, detail = '') { super(reason); this.status = status; this.reason = reason; this.detail = detail; } }

export function makePublisher(o: { db: Db; env: Record<string, string | undefined>; fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void>; mediaUrl?: MediaUrl; log?: (m: string, x?: object) => void }) {
  const ring = keyRingFromEnv(o.env), haveMeta = ['META_APP_ID', 'META_APP_SECRET', 'META_LOGIN_CONFIG_ID', 'META_REDIRECT_URI', 'META_GRAPH_VERSION'].every(k => o.env[k]?.trim());
  const enabled = !!ring && haveMeta, log = o.log ?? (() => {});
  const ig = enabled ? makeClient(configFromEnv(o.env), { fetchImpl: o.fetchImpl ?? fetch, sleep: o.sleep ?? (ms => new Promise(r => setTimeout(r, ms))) }) : null;
  const mediaUrl: MediaUrl = async a => { try { if (!o.mediaUrl) throw new Error('no storage'); return await o.mediaUrl(a); } catch { throw new Stop('needs_review', 'storage_unavailable'); } };
  const svc = o.db.asService;

  const token = async (connectionId: string) => { const [c] = await svc(q => q<any>('select ciphertext, nonce, key_version from private.connection_credentials where connection_id = $1', [connectionId]));
    if (!c) throw new Stop('needs_review', 'account_problem', 'no saved access'); try { return openToken(c, connectionId, ring!); } catch { throw new Stop('needs_review', 'account_problem', 'saved access cannot be opened'); } };
  const setAttempt = (id: string, state: string, more: { container_id?: string; external_post_id?: string | null; error_code?: string; error_detail?: string } = {}) =>
    svc(q => q(`update publish_attempts set state = $2, updated_at = now(), container_id = coalesce($3, container_id), external_post_id = coalesce($4, external_post_id), error_code = coalesce($5, error_code), error_detail = coalesce($6, error_detail) where id = $1`,
      [id, state, more.container_id ?? null, more.external_post_id ?? null, more.error_code ?? null, more.error_detail ?? null]));
  const finish = (item: string, status: string, reason: string | null, postId?: string | null) => svc(q => q(
    `update content_items set status = $2, attention_reason = $3, approved_version = case when $2 in ('needs_review','failed') then null else approved_version end, published_at = case when $2 = 'published' then now() else published_at end, external_post_id = coalesce($4, external_post_id) where id = $1`, [item, status, reason, postId ?? null]));
  const lostAccess = (accountId: string, connectionId: string) => svc(async q => { await q(`update social_accounts set status = 'needs_reconnect' where id = $1`, [accountId]); await q(`update social_connections set status = 'needs_reconnect' where id = $1`, [connectionId]); });
  const caption = (v: any) => { const t = [v.hook, v.caption, v.cta].filter(Boolean).join('\n\n') + (v.hashtags?.length ? '\n\n' + v.hashtags.map((h: string) => '#' + h).join(' ') : ''); if (t.length > MAX_CAPTION) throw new Stop('needs_review', 'caption_too_long'); return t.trim(); };

  async function publishOne(itemId: string, attemptId: string) {
    const [it] = await svc(q => q<any>(`select c.id, c.format, c.current_version, c.social_account_id, a.external_id, a.connection_id, v.hook, v.caption, v.cta, v.hashtags from content_items c join content_versions v on v.content_item_id = c.id and v.version = c.current_version
      join social_accounts a on a.id = c.social_account_id where c.id = $1`, [itemId]));
    if (!it) { await setAttempt(attemptId, 'failed', { error_code: 'not_found' }); return finish(itemId, 'needs_review', 'account_problem'); }
    let t = '', container = '';
    try {
      t = await token(it.connection_id);
      const assets: Asset[] = await svc(q => q<Asset>(`select m.id, m.storage_key, m.mime, m.media_type from content_assets ca join media_assets m on m.id = ca.asset_id where ca.content_item_id = $1 and ca.version = $2 and ca.role = 'rendered' and m.status = 'ready' order by ca.position`, [itemId, it.current_version]))
        .then(async r => r.length ? r : svc(q => q<Asset>(`select m.id, m.storage_key, m.mime, m.media_type from content_assets ca join media_assets m on m.id = ca.asset_id where ca.content_item_id = $1 and ca.version = $2 and ca.role = 'source' and m.status = 'ready' order by ca.position`, [itemId, it.current_version])));
      const images = assets.filter(a => a.media_type === 'image'), videos = assets.filter(a => a.media_type === 'video'), f = it.format as string;
      const need = f === 'carousel' ? images.length >= 2 && images.length <= 10 : f === 'reel' ? videos.length >= 1 : f === 'image' ? images.length >= 1 : images.length + videos.length >= 1;
      if (!need) throw new Stop('needs_review', 'missing_media');
      const text = f === 'story' ? '' : caption(it);
      const [u] = (await ig.quota(it.external_id, t).catch((e: any) => { if (e.code === 190) throw e; return { data: [] }; })).data ?? []; if (u && u.config?.quota_total && u.quota_usage >= u.config.quota_total) throw new Stop('needs_review', 'daily_limit');
      if (f === 'image') container = await ig.createContainer(it.external_id, { image_url: await mediaUrl(images[0]), caption: text }, t);
      else if (f === 'story') container = await ig.createContainer(it.external_id, videos[0] ? { media_type: 'STORIES', video_url: await mediaUrl(videos[0]) } : { media_type: 'STORIES', image_url: await mediaUrl(images[0]) }, t);
      else if (f === 'reel') container = await ig.createContainer(it.external_id, { media_type: 'REELS', video_url: await mediaUrl(videos[0]), caption: text }, t);
      else { const kids: string[] = []; for (const im of images) kids.push(await ig.createContainer(it.external_id, { image_url: await mediaUrl(im), is_carousel_item: true }, t)); container = await ig.createContainer(it.external_id, { media_type: 'CAROUSEL', children: kids, caption: text }, t); }
      await setAttempt(attemptId, 'container_created', { container_id: container });
      await ig.waitUntilReady(container, t, f === 'reel' ? { tries: 20, everyMs: 6000 } : { tries: 10, everyMs: 3000 });
    } catch (e: any) {
      if (e instanceof Stop) { await setAttempt(attemptId, 'failed', { error_code: e.reason, error_detail: e.detail || undefined }); return finish(itemId, e.status, e.reason); }
      if (e.code === 190 || e.http === 401) { await lostAccess(it.social_account_id, it.connection_id); await setAttempt(attemptId, 'failed', { error_code: 'access_lost' }); return finish(itemId, 'needs_review', 'account_problem'); }
      const sure = !e.uncertain && !/still processing/.test(e.message); await setAttempt(attemptId, 'failed', { error_code: String(e.code ?? 'meta_error'), error_detail: String(e.message).slice(0, 300) });
      return finish(itemId, sure ? 'failed' : 'needs_review', sure ? 'meta_rejected' : 'still_processing');   // nothing was published in either case
    }
    await setAttempt(attemptId, 'publish_sent');   // written BEFORE the request, so a crash can never lead to a second send
    const res = await ig.publishOnce(it.external_id, container, t);
    if (res.state === 'succeeded') { await setAttempt(attemptId, 'succeeded', { external_post_id: res.postId ?? undefined }); return finish(itemId, 'published', null, res.postId); }
    if (res.state === 'failed') { await setAttempt(attemptId, 'failed', { error_code: String(res.code ?? 'meta_error'), error_detail: String(res.error).slice(0, 300) }); return finish(itemId, 'failed', 'meta_rejected'); }
    await setAttempt(attemptId, 'uncertain', { error_detail: String(res.error).slice(0, 300) }); return finish(itemId, 'needs_review', 'result_unknown');
  }

  // After a crash or restart: attempts that stopped part-way. Nothing sent means safe to try again; a request already sent is only ever checked, never repeated.
  async function recover() {
    const stuck = await svc(q => q<any>(`select p.id, p.content_item_id, p.state, p.container_id, c.social_account_id, a.connection_id from publish_attempts p join content_items c on c.id = p.content_item_id left join social_accounts a on a.id = c.social_account_id
      where p.state in ('started','container_created','publish_sent') and p.updated_at < now() - interval '${STUCK}'`));
    for (const s of stuck) {
      if (s.state !== 'publish_sent') { await setAttempt(s.id, 'failed', { error_code: 'interrupted' }); await svc(q => q(`update content_items set status = 'scheduled' where id = $1 and status = 'publishing'`, [s.content_item_id])); continue; }
      let status = 'uncertain';
      try { if (ig && s.container_id && s.connection_id) status = (await ig.status?.(s.container_id, await token(s.connection_id))) ?? 'uncertain'; } catch { /* stays uncertain */ }
      if (status === 'PUBLISHED') { await setAttempt(s.id, 'succeeded'); await finish(s.content_item_id, 'published', null); }
      else if (status === 'ERROR' || status === 'EXPIRED') { await setAttempt(s.id, 'failed', { error_code: status }); await finish(s.content_item_id, 'failed', 'meta_rejected'); }
      else { await setAttempt(s.id, 'uncertain', { error_detail: 'worker stopped after sending' }); await finish(s.content_item_id, 'needs_review', 'result_unknown'); }
    }
  }
  let busy = false;
  async function tick() {
    if (!enabled || busy) return 0; busy = true;
    try {
      await svc(q => q('select private.flag_overdue()')); await recover();
      const due = await svc(q => q<{ item_id: string; attempt_id: string }>('select item_id, attempt_id from private.claim_due(10)'));
      for (const d of due) await publishOne(d.item_id, d.attempt_id).catch(async e => { log('publish error', { item: d.item_id, message: String(e?.message).slice(0, 200) }); await setAttempt(d.attempt_id, 'uncertain', { error_detail: 'unexpected error' }).catch(() => {}); await finish(d.item_id, 'needs_review', 'result_unknown').catch(() => {}); });
      return due.length;
    } finally { busy = false; }
  }
  return { enabled, tick, recover };
}
