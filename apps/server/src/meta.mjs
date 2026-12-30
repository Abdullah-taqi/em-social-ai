// Minimal Instagram client for Phase 0 (Unified Login). No dependencies. Node 20+.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export class MetaError extends Error {
  constructor(message, { code, subcode, http, uncertain = false } = {}) { super(message); Object.assign(this, { code, subcode, http, uncertain }); }
}
export function makeClient(cfg, { fetchImpl = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const base = `${cfg.graphHost}/${cfg.version}`;
  async function api(method, path, params = {}, token) {
    const url = new URL(base + path); const headers = {};
    let body;
    if (token) {
      headers.authorization = `Bearer ${token}`;       // never in the URL
      params = { ...params, appsecret_proof: createHmac('sha256', cfg.appSecret).update(token).digest('hex') };
    }
    if (method === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    else { body = JSON.stringify(params); headers['content-type'] = 'application/json'; }
    let res, json;
    try {
      res = await fetchImpl(url, { method, headers, body, signal: AbortSignal.timeout(cfg.timeoutMs ?? 60000) });
      json = await res.json();
    } catch (e) { throw new MetaError(`No clear answer from Meta: ${e.message}`, { uncertain: true }); }
    if (!res.ok || json.error) {
      const e = json.error ?? {};
      throw new MetaError(e.message ?? `HTTP ${res.status}`, { code: e.code, subcode: e.error_subcode, http: res.status, uncertain: res.status >= 500 });
    }
    return json;
  }
  return {
    // ---- Connect ----
    newState: () => randomBytes(24).toString('base64url'),
    stateMatches: (a, b) => { const x = Buffer.from(a ?? ''), y = Buffer.from(b ?? ''); return x.length > 0 && x.length === y.length && timingSafeEqual(x, y); },
    loginUrl(state) {
      const u = new URL(`${cfg.dialogHost}/${cfg.version}/dialog/oauth`);
      u.search = new URLSearchParams({ client_id: cfg.appId, config_id: cfg.configId, redirect_uri: cfg.redirectUri,
        response_type: 'code', override_default_response_type: 'true', state });
      return u.toString();
    },
    // redirect_uri is sent because the live API was reported to reject the exchange without it.
    exchangeCode: code => api('POST', '/oauth/access_token', { client_id: cfg.appId, client_secret: cfg.appSecret, redirect_uri: cfg.redirectUri, code }),
    businessId: t => api('GET', '/me', { fields: 'client_business_id' }, t),
    async permissions(t) { return (await api('GET', '/me/permissions', {}, t)).data.filter(p => p.status === 'granted').map(p => p.permission); },
    async accounts(t) {
      const out = []; let after;
      do {
        const page = await api('GET', '/me/assigned_instagram_accounts', { fields: 'id,username', limit: 50, ...(after && { after }) }, t);
        out.push(...page.data); after = page.paging?.next ? page.paging.cursors?.after : undefined;
      } while (after);
      return out;
    },
    // ---- Publish ----
    quota: (ig, t) => api('GET', `/${ig}/content_publishing_limit`, { fields: 'quota_usage,config' }, t),
    createContainer: (ig, params, t) => api('POST', `/${ig}/media`, params, t).then(r => r.id),
    async waitUntilReady(id, t, { tries = 5, everyMs = 60000 } = {}) {   // Meta: once a minute, at most five minutes
      for (let i = 0; i < tries; i++) {
        const { status_code, status } = await api('GET', `/${id}`, { fields: 'status_code,status' }, t);
        if (status_code === 'FINISHED') return;
        if (status_code !== 'IN_PROGRESS') throw new MetaError(`Instagram could not process the media: ${status_code} ${status ?? ''}`);
        if (i < tries - 1) await sleep(everyMs);
      }
      throw new MetaError('Instagram is still processing the media');
    },
    status: async (container, t) => (await api('GET', `/${container}`, { fields: 'status_code' }, t)).status_code,
    // Sends the publish request once. If the answer is lost, asks Instagram what happened. Never resends.
    async publishOnce(ig, container, t, { checks = 3, everyMs = 10000 } = {}) {
      try { return { state: 'succeeded', postId: (await api('POST', `/${ig}/media_publish`, { creation_id: container }, t)).id }; }
      catch (e) {
        if (!e.uncertain) return { state: 'failed', error: e.message, code: e.code };
        for (let i = 0; i < checks; i++) {
          await sleep(everyMs);
          try {
            const { status_code } = await api('GET', `/${container}`, { fields: 'status_code' }, t);
            if (status_code === 'PUBLISHED') return { state: 'succeeded', postId: null, note: 'Confirmed from container status; find the post ID in recent media' };
            if (['ERROR', 'EXPIRED'].includes(status_code)) return { state: 'failed', error: status_code };
          } catch { /* keep checking */ }
        }
        return { state: 'uncertain', error: e.message };   // needs a person or a later check; do not retry
      }
    },
    recentMedia: (ig, t) => api('GET', `/${ig}/media`, { fields: 'id,caption,media_type,media_product_type,permalink,timestamp', limit: 5 }, t).then(r => r.data),
    // ---- Analytics and audio ----
    async insights(mediaId, metrics, t) {   // null = not provided. Missing is never turned into 0.
      const out = {};
      for (const m of metrics) {
        try { const d = (await api('GET', `/${mediaId}/insights`, { metric: m }, t)).data?.[0]; out[m] = d?.values?.[0]?.value ?? d?.total_value?.value ?? null; }
        catch (e) { out[m] = null; (out.unavailable ??= {})[m] = e.message; }
      }
      return out;
    },
    audio: (t, q) => api('GET', '/ig_audio', { audio_type: 'music', ...(q && { q }) }, t),
  };
}
export function configFromEnv(env = process.env) {
  const need = ['META_APP_ID', 'META_APP_SECRET', 'META_LOGIN_CONFIG_ID', 'META_REDIRECT_URI', 'META_GRAPH_VERSION'];
  const missing = need.filter(k => !env[k]); if (missing.length) throw new Error('Missing in .env: ' + missing.join(', '));
  return { appId: env.META_APP_ID, appSecret: env.META_APP_SECRET, configId: env.META_LOGIN_CONFIG_ID, redirectUri: env.META_REDIRECT_URI,
    version: env.META_GRAPH_VERSION, graphHost: env.META_GRAPH_HOST || 'https://graph.facebook.com', dialogHost: env.META_DIALOG_HOST || 'https://www.facebook.com' };
}
