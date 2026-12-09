// End-to-end API test against a throwaway local server. Run: npm test
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const PORT = 3111, base = `http://localhost:${PORT}`;
const dbFile = `/tmp/teamhub-test-${Date.now()}.sqlite`;
const server = spawn('node', ['scripts/dev-server.js'], { env: { ...process.env, PORT, TEAMHUB_SQLITE: dbFile, SETUP_CODE: 'letmein' }, stdio: 'pipe' });
await new Promise((r) => server.stdout.once('data', r));

let cookie = '';
async function api(method, path, body, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (cookie && !opts.noCookie) headers.cookie = cookie;
  if (method !== 'GET' && !opts.noXrw) headers['x-requested-with'] = 'teamhub';
  let payload = body;
  if (body && !(body instanceof Uint8Array)) { payload = JSON.stringify(body); headers['content-type'] = 'application/json'; }
  const r = await fetch(base + path, { method, headers, body: payload });
  const sc = r.headers.get('set-cookie');
  if (sc && !opts.keepCookie) cookie = sc.split(';')[0];
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, headers: r.headers, body: ct.includes('json') ? await r.json() : await r.text() };
}
let n = 0;
const ok = (name) => console.log(`  ok ${++n} - ${name}`);
const TEST_PW = 'local-test-passphrase';

try {
  let r = await api('GET', '/api/state');
  assert.equal(r.body.needsSetup, true); ok('fresh site asks for setup');

  r = await api('GET', '/api/data'); assert.equal(r.status, 401); ok('data is locked before sign-in');
  r = await api('POST', '/api/setup', { code: 'nope', password: TEST_PW }); assert.equal(r.status, 403); ok('wrong setup code rejected');
  r = await api('POST', '/api/setup', { code: 'letmein', password: 'short' }); assert.equal(r.body.error, 'weak_password'); ok('short password rejected');
  r = await api('POST', '/api/setup', { code: 'letmein', password: TEST_PW }); assert.equal(r.status, 200); assert.ok(cookie); ok('setup creates password and signs in');
  r = await api('POST', '/api/setup', { code: 'letmein', password: 'another-password-1' }, { keepCookie: true }); assert.equal(r.status, 409); ok('setup cannot run twice');

  r = await api('POST', '/api/save', { records: [{ id: 'itm_000001', kind: 'item', data: { section: 'income', title: 'Client A', amount: 1200, date: '2026-12-01' } }] }, { noXrw: true });
  assert.equal(r.status, 403); ok('writes without our header are refused (CSRF)');
  r = await api('POST', '/api/save', { records: [{ id: 'itm_000001', kind: 'item', data: { section: 'income', title: 'x' } }] }, { headers: { origin: 'https://evil.example' } });
  assert.equal(r.status, 403); ok('writes from another origin are refused');

  r = await api('POST', '/api/save', { records: [
    { id: 'itm_000001', kind: 'item', data: { section: 'income', title: 'Client A', amount: 1200, date: '2026-12-01' } },
    { id: 'itm_000002', kind: 'item', data: { section: 'prompts', title: 'Cold email', category: 'Sales', note: 'First contact', body: 'Write a cold email to {{name}}.\n```\ncode\n```' } },
    { id: 'itm_000003', kind: 'item', data: { section: 'expenses', title: 'SECRET expense', amount: 99 } },
  ] });
  assert.equal(r.body.saved.length, 3); ok('saves a batch of records');

  r = await api('GET', '/api/data'); assert.equal(r.body.records.length, 3); assert.equal(r.body.full, true);
  const feed = r.body.feed; assert.ok(feed.token.length >= 30); ok('loads everything, includes AI link');
  const t0 = r.body.serverTime;

  r = await api('POST', '/api/save', { records: [{ id: 'itm_000001', kind: 'item', rev: 1, data: { section: 'income', title: 'Client A (edited)', amount: 1300 } }] });
  assert.equal(r.body.saved[0].rev, 2); ok('edit bumps revision');
  r = await api('POST', '/api/save', { records: [{ id: 'itm_000001', kind: 'item', rev: 1, data: { section: 'income', title: 'stale edit' } }] });
  assert.equal(r.body.conflicts.length, 1); assert.equal(r.body.conflicts[0].data.title, 'Client A (edited)'); ok('stale edit is refused, newest copy returned');

  r = await api('GET', `/api/data?since=${encodeURIComponent(t0)}`); assert.equal(r.body.records.length, 1); ok('incremental sync returns only changes');

  r = await api('GET', `/api/feed/${feed.token}`, null, { noCookie: true });
  assert.equal(r.status, 200); assert.match(r.body, /Cold email/); assert.match(r.body, /````text/); assert.doesNotMatch(r.body, /SECRET|Client A/); ok('AI link works signed-out and shows only prompts');
  r = await api('GET', `/api/feed/${feed.token}?format=json`, null, { noCookie: true }); assert.equal(r.body.prompts.length, 1); ok('AI link JSON format');
  r = await api('GET', `/api/feed/wrongtoken`, null, { noCookie: true }); assert.equal(r.status, 404); ok('wrong AI link is 404');
  r = await api('POST', '/api/settings', { newFeedLink: true, siteName: 'Acme Hub', currency: '$' });
  assert.notEqual(r.body.feed.token, feed.token); assert.equal(r.body.settings.siteName, 'Acme Hub');
  r = await api('GET', `/api/feed/${feed.token}`, null, { noCookie: true }); assert.equal(r.status, 404); ok('new AI link kills the old one');

  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  r = await api('POST', '/api/upload?id=fil_000001&type=image/png', png); assert.equal(r.body.type, 'image/png');
  r = await api('POST', '/api/upload?id=fil_000001.t&type=image/png', png); assert.equal(r.status, 200);
  r = await api('POST', '/api/upload?id=fil_000002&type=image/png', new TextEncoder().encode('<script>alert(1)</script>')); assert.equal(r.body.type, 'application/octet-stream'); ok('uploads; fake image stored as plain download');
  r = await api('POST', '/api/upload?id=fil_000003&type=text/html', new TextEncoder().encode('<html>')); assert.equal(r.body.type, 'application/octet-stream'); ok('html upload neutralised');
  let f = await fetch(`${base}/api/file/fil_000001`, { headers: { cookie } });
  assert.equal(f.headers.get('content-type'), 'image/png'); assert.equal((await f.arrayBuffer()).byteLength, 12); ok('file comes back intact');
  f = await fetch(`${base}/api/file/fil_000001`); assert.equal(f.status, 401); ok('files are locked when signed out');
  f = await fetch(`${base}/api/file/fil_000002`, { headers: { cookie } }); assert.match(f.headers.get('content-disposition'), /attachment/); ok('unverified file is download-only');

  await api('POST', '/api/save', { records: [{ id: 'fil_000001', kind: 'file', data: { name: 'a.png' } }] });
  r = await api('POST', '/api/purge', { ids: ['fil_000001'] }); assert.equal(r.body.removed.length, 0); ok('cannot purge something not in trash');
  await api('POST', '/api/save', { records: [{ id: 'fil_000001', kind: 'file', rev: 1, deleted: 1, data: { name: 'a.png' } }] });
  r = await api('POST', '/api/purge', { ids: ['fil_000001'] }); assert.equal(r.body.removed.length, 1);
  f = await fetch(`${base}/api/file/fil_000001`, { headers: { cookie } }); assert.equal(f.status, 404);
  f = await fetch(`${base}/api/file/fil_000001.t`, { headers: { cookie } }); assert.equal(f.status, 404); ok('purge removes record, file and thumbnail');

  r = await api('GET', '/api/export'); assert.match(r.headers.get('content-disposition'), /teamhub-backup/); ok('export downloads');
  r = await api('GET', '/api/backups'); assert.equal(r.body.backups.length, 1);
  r = await api('GET', `/api/backups/${r.body.backups[0].day}`); assert.equal(r.body.app, 'teamhub'); ok('automatic daily backup exists');

  const old = cookie;
  r = await api('POST', '/api/password', { current: 'wrong', next: 'new-local-passphrase' }, { keepCookie: true }); assert.equal(r.status, 401);
  r = await api('POST', '/api/password', { current: TEST_PW, next: 'new-local-passphrase' }); assert.equal(r.status, 200);
  f = await fetch(`${base}/api/data`, { headers: { cookie: old } }); assert.equal(f.status, 401); ok('changing password signs out old sessions');
  r = await api('GET', '/api/data'); assert.equal(r.status, 200); ok('current device stays signed in');

  cookie = '';
  for (let i = 0; i < 8; i++) r = await api('POST', '/api/login', { password: 'bad-guess-' + i });
  r = await api('POST', '/api/login', { password: 'new-local-passphrase' }); assert.equal(r.status, 429); ok('too many wrong passwords locks that device out for a while');

  console.log(`\nAll ${n} checks passed.`);
} catch (e) { console.error('\nFAILED:', e.message, '\n', e.stack); process.exitCode = 1; }
finally { server.kill(); fs.rmSync(dbFile, { force: true }); }
