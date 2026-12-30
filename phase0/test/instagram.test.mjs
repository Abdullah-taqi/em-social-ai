// MOCK TESTS. They check our own logic. They do not show that live Instagram accepts these requests.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeClient } from '../../apps/server/src/meta.mjs';
const cfg = { appId: '1', appSecret: 's', configId: 'c', redirectUri: 'http://localhost:3000/cb', version: 'v0', graphHost: 'http://mock', dialogHost: 'http://dialog' };
function mock(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const c = { method: init.method, path: url.pathname.replace('/v0', ''), q: Object.fromEntries(url.searchParams), body: init.body && JSON.parse(init.body), url: String(url), headers: init.headers };
    calls.push(c); const r = handler(c, calls); if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r.body ?? r), { status: r.status ?? 200 });
  };
  return { calls, ig: makeClient(cfg, { fetchImpl, sleep: async () => {} }) };
}
const publishes = calls => calls.filter(c => c.path.endsWith('/media_publish')).length;

test('login link uses the configuration, not a scope list', () => {
  const u = new URL(mock(() => ({})).ig.loginUrl('st')); assert.equal(u.searchParams.get('config_id'), 'c'); assert.equal(u.searchParams.get('scope'), null); assert.equal(u.searchParams.get('state'), 'st');
});
test('state check rejects missing and wrong values', () => {
  const { ig } = mock(() => ({})), s = ig.newState(); assert.ok(ig.stateMatches(s, s)); assert.ok(!ig.stateMatches(null, s)); assert.ok(!ig.stateMatches('x', s)); assert.ok(!ig.stateMatches('', ''));
});
test('code exchange sends redirect_uri and keeps the secret out of the address', async () => {
  const { ig, calls } = mock(() => ({ access_token: 't' })); await ig.exchangeCode('abc'); assert.equal(calls[0].body.redirect_uri, cfg.redirectUri); assert.ok(!calls[0].url.includes('client_secret'));
});
test('account list follows pages, token stays in the header', async () => {
  const { ig, calls } = mock(c => c.q.after ? { data: [{ id: '2' }] } : { data: [{ id: '1' }], paging: { next: 'n', cursors: { after: 'x' } } });
  assert.deepEqual((await ig.accounts('tok')).map(a => a.id), ['1', '2']); assert.ok(calls.every(c => !c.url.includes('access_token') && c.headers.authorization === 'Bearer tok'));
});
test('waits while processing, stops on error, gives up after five checks', async () => {
  let n = 0; await mock(() => ({ status_code: ++n < 3 ? 'IN_PROGRESS' : 'FINISHED' })).ig.waitUntilReady('c', 't'); assert.equal(n, 3);
  await assert.rejects(mock(() => ({ status_code: 'ERROR' })).ig.waitUntilReady('c', 't'), /could not process/);
  const m = mock(() => ({ status_code: 'IN_PROGRESS' })); await assert.rejects(m.ig.waitUntilReady('c', 't'), /still processing/); assert.equal(m.calls.length, 5);
});
test('lost answer, post went out: reported as success, sent once', async () => {
  const { ig, calls } = mock(c => c.path.endsWith('/media_publish') ? new Error('socket hang up') : { status_code: 'PUBLISHED' });
  assert.equal((await ig.publishOnce('1', 'c', 't')).state, 'succeeded'); assert.equal(publishes(calls), 1);
});
test('lost answer, outcome unclear: uncertain, never resent', async () => {
  const { ig, calls } = mock(c => c.path.endsWith('/media_publish') ? { status: 500, body: { error: { message: 'x' } } } : { status_code: 'FINISHED' });
  assert.equal((await ig.publishOnce('1', 'c', 't')).state, 'uncertain'); assert.equal(publishes(calls), 1);
});
test('clear refusal is a failure', async () => {
  const { ig } = mock(() => ({ status: 400, body: { error: { message: 'limit', code: 9 } } })); const r = await ig.publishOnce('1', 'c', 't'); assert.equal(r.state, 'failed'); assert.equal(r.code, 9);
});
test('missing analytics are null, real zero stays zero', async () => {
  const { ig } = mock(c => c.q.metric === 'reach' ? { data: [{ values: [{ value: 0 }] }] } : { data: [] }); const r = await ig.insights('m', ['reach', 'saved'], 't'); assert.equal(r.reach, 0); assert.equal(r.saved, null);
});
