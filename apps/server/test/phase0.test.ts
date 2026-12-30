// MOCK: Meta is replaced by a stand-in. These tests prove our page logic only, not live Instagram.
import test from 'node:test'; import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { phase0Routes } from '../src/phase0.ts';

const KEY = 'k'.repeat(30), SECRET = 'mock-app-secret-value', TOKEN = 'mock-access-token-value';
const env = { PHASE0_KEY: KEY, META_APP_ID: '1', META_APP_SECRET: SECRET, META_LOGIN_CONFIG_ID: '2', META_REDIRECT_URI: 'https://example.test/callback', META_GRAPH_VERSION: 'v1.0' };
const calls: { method: string; path: string }[] = [];
const mockFetch = (async (url: URL, init: any) => {
  calls.push({ method: init?.method ?? 'GET', path: url.pathname });
  const body = url.pathname.endsWith('/oauth/access_token') ? { access_token: TOKEN, expires_in: 5000 }
    : url.pathname.endsWith('/me/permissions') ? { data: ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights'].map(permission => ({ permission, status: 'granted' })) }
    : url.pathname.endsWith('/me/assigned_instagram_accounts') ? { data: [{ id: '17', username: 'test.account' }] }
    : url.pathname.endsWith('/me') ? { client_business_id: '999' }
    : url.pathname.endsWith('/content_publishing_limit') ? { data: [{ quota_usage: 1, config: { quota_total: 50 } }] }
    : url.pathname.endsWith('/media') ? { data: [{ id: 'm1', media_type: 'IMAGE', timestamp: '2026-12-01T00:00:00+0000' }] } : { error: { message: 'unexpected ' + url.pathname } };
  return { ok: !('error' in body), status: 'error' in body ? 400 : 200, json: async () => body } as Response;
}) as unknown as typeof fetch;

async function build(e: Record<string, string | undefined>) { const app = Fastify(); const on = await phase0Routes(app, e, mockFetch); return { app, on }; }
const form = (key: string) => ({ method: 'POST' as const, url: '/phase0/start', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: 'key=' + encodeURIComponent(key) });
const stateOf = (html: string) => new URL(html.match(/href="([^"]+)"/)![1].replaceAll('&amp;', '&')).searchParams.get('state')!;

test('off unless the test key and every Meta setting are present', async () => {
  for (const drop of [...Object.keys(env), 'short']) {
    const e: Record<string, string | undefined> = { ...env }; if (drop === 'short') e.PHASE0_KEY = 'tooshort'; else delete e[drop];
    const { app, on } = await build(e); assert.equal(on, false); assert.equal((await app.inject('/phase0')).statusCode, 404); assert.equal((await app.inject('/callback')).statusCode, 404); await app.close();
  }
});
test('wrong key is refused and starts nothing', async () => {
  const { app } = await build(env); assert.equal((await app.inject(form('wrong'))).statusCode, 403);
  assert.equal((await app.inject('/callback?code=x&state=y')).statusCode, 400); await app.close();
});
test('connect: reads only, shows no secret or token, link works once, wrong state refused', async () => {
  calls.length = 0; const { app } = await build(env);
  const start = await app.inject(form(KEY)); assert.equal(start.statusCode, 200); const state = stateOf(start.body);
  assert.equal((await app.inject('/callback?code=c&state=wrong')).statusCode, 400);   // wrong state also burns the attempt
  assert.equal((await app.inject(`/callback?code=c&state=${state}`)).statusCode, 400);
  const ok = await app.inject(form(KEY)); const s2 = stateOf(ok.body);
  const done = await app.inject(`/callback?code=c&state=${s2}`);
  assert.equal(done.statusCode, 200); assert.match(done.body, /@test\.account/); assert.match(done.body, /Missing: none/); assert.match(done.body, /1 of 50 used/);
  for (const secret of [TOKEN, SECRET, KEY]) assert.ok(!done.body.includes(secret) && !start.body.includes(secret));
  assert.equal((await app.inject(`/callback?code=c&state=${s2}`)).statusCode, 400);   // single use
  assert.ok(calls.every(c => c.method === 'GET' || c.path.endsWith('/oauth/access_token')), 'no write request to Meta');
  assert.ok(!calls.some(c => /media_publish|\/media$/.test(c.path) && c.method === 'POST')); await app.close();
});
