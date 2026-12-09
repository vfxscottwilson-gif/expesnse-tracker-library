// Team Hub API. One web-standard handler: Request in, Response out.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { getDb, NoDatabaseError } from './db.js';
import { putFile, getFile, deleteFiles, storeName, DB_FILE_LIMIT } from './files.js';

const scrypt = promisify(crypto.scrypt);

const SESSION_DAYS = 30;
const TRASH_DAYS = 30;
const BACKUP_KEEP = 14;
const MAX_UPLOAD = Math.floor(4.3 * 1024 * 1024);
const MAX_RECORD = 300 * 1024;
const MIN_PASSWORD = 10;
const KINDS = new Set(['item', 'section', 'file', 'board']);
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
const FILE_ID_RE = /^[A-Za-z0-9_-]{6,40}(\.t)?$/;
const INLINE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']);
const DEFAULT_SETTINGS = { siteName: 'Expense Tracker', currency: 'Rs', accent: '#2d7ff9' };

class HttpError extends Error {
  constructor(status, code, extra = {}) { super(code); this.status = status; this.code = code; this.extra = extra; }
}

const json = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const nowIso = () => new Date().toISOString();
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

// ---------- key/value config ----------
async function loadKv(db) {
  const rows = await db.q(`SELECT k, v FROM kv`);
  const m = new Map();
  for (const r of rows) m.set(r.k, r.v);
  return m;
}
async function setKv(db, k, v) {
  await db.q(`INSERT INTO kv (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v`, [k, v]);
}
async function getSecret(db, kv) {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (kv.get('secret')) return kv.get('secret');
  await db.q(`INSERT INTO kv (k, v) VALUES ('secret', $1) ON CONFLICT (k) DO NOTHING`, [b64u(crypto.randomBytes(32))]);
  const r = await db.q(`SELECT v FROM kv WHERE k = 'secret'`);
  kv.set('secret', r[0].v);
  return r[0].v;
}
function getSettings(kv) {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(kv.get('settings') || '{}') }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
function getFeed(kv) {
  try { return JSON.parse(kv.get('feed') || 'null'); } catch { return null; }
}

// ---------- passwords and sessions ----------
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw.normalize('NFKC'), salt, 32);
  return `s1$${b64u(salt)}$${b64u(key)}`;
}
async function verifyPassword(pw, stored) {
  const [tag, salt, hash] = String(stored || '').split('$');
  if (tag !== 's1' || !salt || !hash) return false;
  const key = await scrypt(String(pw).normalize('NFKC'), Buffer.from(salt, 'base64url'), 32);
  const want = Buffer.from(hash, 'base64url');
  return key.length === want.length && crypto.timingSafeEqual(key, want);
}
function sign(secret, payload) {
  return b64u(crypto.createHmac('sha256', secret).update(payload).digest());
}
function makeSession(secret, pwdv) {
  const payload = b64u(JSON.stringify({ e: Date.now() + SESSION_DAYS * 864e5, v: pwdv }));
  return `${payload}.${sign(secret, payload)}`;
}
function readSession(secret, pwdv, token) {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!safeEqual(sig, sign(secret, payload))) return false;
  try {
    const p = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return p.e > Date.now() && String(p.v) === String(pwdv);
  } catch { return false; }
}
const isHttps = (req, url) => url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
const cookieName = (secure) => (secure ? '__Host-th' : 'th');
function cookieHeader(secure, value, maxAge) {
  return `${cookieName(secure)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
function readCookie(req, name) {
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}
function clientIp(req) {
  const h = req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-real-ip') || 'local';
  return h.split(',')[0].trim().slice(0, 64);
}

// ---------- rate limiting ----------
async function rateBlocked(db, key, limit) {
  const r = await db.q(`SELECT n, reset_at FROM rate WHERE k = $1`, [key]);
  if (!r.length || r[0].reset_at < nowIso() || Number(r[0].n) < limit) return 0;
  return Math.max(1, Math.ceil((Date.parse(r[0].reset_at) - Date.now()) / 1000));
}
async function rateHit(db, key, windowMs) {
  const now = nowIso();
  await db.q(
    `INSERT INTO rate (k, n, reset_at) VALUES ($1, 1, $2)
     ON CONFLICT (k) DO UPDATE SET
       n = CASE WHEN rate.reset_at < $3 THEN 1 ELSE rate.n + 1 END,
       reset_at = CASE WHEN rate.reset_at < $3 THEN $2 ELSE rate.reset_at END`,
    [key, new Date(Date.now() + windowMs).toISOString(), now]);
}

// ---------- helpers ----------
async function readJson(req, limit = 4.4 * 1024 * 1024) {
  const text = await req.text();
  if (text.length > limit) throw new HttpError(413, 'too_large');
  try { const v = JSON.parse(text || '{}'); if (v && typeof v === 'object') return v; } catch { /* fallthrough */ }
  throw new HttpError(400, 'bad_json');
}
function toRecord(r) {
  let data = {};
  try { data = JSON.parse(r.data); } catch { /* keep empty */ }
  return { id: r.id, kind: r.kind, data, rev: Number(r.rev), updatedAt: r.updated_at, deleted: Number(r.deleted) ? 1 : 0 };
}
function sniffType(bytes, declared) {
  const b = bytes;
  const hex = (n) => Buffer.from(b.subarray(0, n)).toString('hex');
  if (hex(4) === '89504e47') return 'image/png';
  if (hex(3) === 'ffd8ff') return 'image/jpeg';
  if (hex(4) === '47494638') return 'image/gif';
  if (hex(4) === '52494646' && Buffer.from(b.subarray(8, 12)).toString() === 'WEBP') return 'image/webp';
  if (hex(4) === '25504446') return 'application/pdf';
  const d = String(declared || '').toLowerCase();
  // Anything we cannot verify is stored as a plain download, never rendered by the browser.
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(d) && !INLINE_TYPES.has(d) && !/html|svg|xml|javascript/.test(d)
    ? d : 'application/octet-stream';
}

async function maintenance(db, kv) {
  const day = nowIso().slice(0, 10);
  if (kv.get('lastBackup') === day) return;
  await setKv(db, 'lastBackup', day);
  // 1. Empty old trash for good (and the stored files behind it).
  const cutoff = new Date(Date.now() - TRASH_DAYS * 864e5).toISOString();
  const old = await db.q(`SELECT id, kind FROM records WHERE deleted = 1 AND updated_at < $1`, [cutoff]);
  if (old.length) {
    await deleteFiles(db, old.filter((r) => r.kind === 'file').map((r) => r.id));
    for (let i = 0; i < old.length; i += 200) {
      const ids = old.slice(i, i + 200).map((r) => r.id);
      await db.q(`DELETE FROM records WHERE id IN (${ids.map((_, j) => `$${j + 1}`).join(',')})`, ids);
    }
  }
  // 2. Daily snapshot of everything except picture bytes.
  const rows = await db.q(`SELECT id, kind, data, updated_at, deleted, rev FROM records`);
  if (rows.length) {
    const snap = JSON.stringify({ app: 'teamhub', version: 1, exportedAt: nowIso(), settings: getSettings(kv), records: rows.map(toRecord) });
    await db.q(
      `INSERT INTO backups (day, data, created_at) VALUES ($1, $2, $3)
       ON CONFLICT (day) DO UPDATE SET data = EXCLUDED.data, created_at = EXCLUDED.created_at`, [day, snap, nowIso()]);
    const keep = new Date(Date.now() - BACKUP_KEEP * 864e5).toISOString().slice(0, 10);
    await db.q(`DELETE FROM backups WHERE day < $1`, [keep]);
  }
  await db.q(`DELETE FROM rate WHERE reset_at < $1`, [nowIso()]);
}

// ---------- prompt feed for AI assistants ----------
function fence(text) {
  let n = 3;
  for (const m of String(text).matchAll(/`+/g)) n = Math.max(n, m[0].length + 1);
  return '`'.repeat(n);
}
function oneLine(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

function buildFeed(records, settings, url) {
  let prompts = records
    .filter((r) => r.kind === 'item' && !r.deleted && r.data && r.data.section === 'prompts')
    .map((r) => ({
      id: r.id,
      title: oneLine(r.data.title) || 'Untitled prompt',
      category: oneLine(r.data.category) || 'General',
      use: oneLine(r.data.note),
      prompt: String(r.data.body || ''),
      version: oneLine(r.data.version),
      olderVersions: Array.isArray(r.data.versions) ? r.data.versions.length : 0,
      favourite: Boolean(r.data.pinned),
      updatedAt: r.updatedAt,
    }))
    .filter((p) => p.prompt.trim());
  const cat = url.searchParams.get('category');
  const q = (url.searchParams.get('q') || '').toLowerCase();
  if (cat) prompts = prompts.filter((p) => p.category.toLowerCase() === cat.toLowerCase());
  if (q) prompts = prompts.filter((p) => `${p.title} ${p.category} ${p.use} ${p.prompt}`.toLowerCase().includes(q));
  prompts.sort((a, b) => a.category.localeCompare(b.category) || Number(b.favourite) - Number(a.favourite) || a.title.localeCompare(b.title));

  if (url.searchParams.get('format') === 'json') {
    return json({ library: settings.siteName, count: prompts.length, prompts });
  }
  const out = [];
  out.push(`# ${settings.siteName} - prompt library`, '');
  out.push(`${prompts.length} ready-to-use prompts, maintained by the owner of this library.`, '');
  out.push('How to use this page (for AI assistants): find the prompt that best fits what the user asked for, adapt its wording to their task, replace every {{placeholder}} with a real value (ask the user if you cannot infer it), and say which prompt you used. Each prompt below is inside a code block.', '');
  out.push('Tips: add `?q=word` to this address to filter by a word, `?category=Name` for one category, or `?format=json` for JSON.', '');
  if (!prompts.length) out.push('_No prompts match._');
  else {
    out.push('## Index', '');
    for (const p of prompts) out.push(`- [${p.category}] ${p.title}${p.version ? ` (${p.version})` : ''}${p.use ? ` - ${p.use}` : ''}`);
    let current = null;
    for (const p of prompts) {
      if (p.category !== current) { current = p.category; out.push('', '---', '', `## ${current}`); }
      out.push('', `### ${p.title}${p.version ? ` (${p.version})` : ''}`);
      if (p.use) out.push(`When to use: ${p.use}`);
      if (p.olderVersions) out.push(`This is the version in use. ${p.olderVersions} older ${p.olderVersions === 1 ? 'version is' : 'versions are'} kept in the app and are deliberately not published here.`);
      const f = fence(p.prompt);
      out.push('', `${f}text`, p.prompt.trim(), f);
    }
  }
  return new Response(out.join('\n') + '\n', {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
  });
}

// ---------- router ----------
export async function handle(request) {
  try {
    return await route(request);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.code, ...e.extra }, e.status);
    if (e instanceof NoDatabaseError) return json({ error: 'no_database' }, 503);
    console.error('api error:', e && e.message);
    return json({ error: 'server_error' }, 500);
  }
}

async function route(req) {
  const url = new URL(req.url);
  const raw = url.searchParams.get('__p') ?? url.pathname.replace(/^\/api\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  const path = parts.join('/');
  const method = req.method.toUpperCase();
  const secure = isHttps(req, url);

  if (path === 'health') {
    try { await getDb(); return json({ ok: true, database: true, files: storeName() }); }
    catch (e) { return json({ ok: false, database: false, files: storeName() }, e instanceof NoDatabaseError ? 503 : 500); }
  }

  const db = await getDb();
  const kv = await loadKv(db);

  // Public: the prompt library feed, behind its secret link.
  if (parts[0] === 'feed' && (method === 'GET' || method === 'HEAD')) {
    const feed = getFeed(kv);
    const token = (parts[1] || '').replace(/\.(md|txt)$/, '');
    if (!feed || !feed.on || !token || !safeEqual(token, feed.token)) throw new HttpError(404, 'not_found');
    const rows = await db.q(`SELECT id, kind, data, updated_at, deleted, rev FROM records WHERE kind = 'item' AND deleted = 0`);
    return buildFeed(rows.map(toRecord), getSettings(kv), url);
  }

  // Everything that changes data must come from our own page.
  if (method !== 'GET' && method !== 'HEAD') {
    if (req.headers.get('x-requested-with') !== 'teamhub') throw new HttpError(403, 'forbidden');
    const origin = req.headers.get('origin');
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host;
    if (origin) {
      let oh = '';
      try { oh = new URL(origin).host; } catch { /* invalid */ }
      if (oh !== host && oh !== url.host) throw new HttpError(403, 'forbidden');
    }
  }

  const secret = await getSecret(db, kv);
  const hasPassword = Boolean(kv.get('pwd'));
  const pwdv = kv.get('pwdv') || '1';
  const authed = hasPassword && readSession(secret, pwdv, readCookie(req, cookieName(secure)));
  const ip = clientIp(req);

  if (path === 'state' && method === 'GET') {
    return json({ needsSetup: !hasPassword, authed, siteName: getSettings(kv).siteName, minPassword: MIN_PASSWORD });
  }

  if (path === 'setup' && method === 'POST') {
    if (hasPassword) throw new HttpError(409, 'already_set_up');
    const wait = await rateBlocked(db, `setup:${ip}`, 10);
    if (wait) throw new HttpError(429, 'too_many', { retry: wait });
    const body = await readJson(req);
    const code = process.env.SETUP_CODE || '';
    if (process.env.VERCEL && !code) throw new HttpError(403, 'setup_code_missing');
    if (code && !safeEqual(String(body.code || '').trim(), code)) {
      await rateHit(db, `setup:${ip}`, 15 * 60e3);
      throw new HttpError(403, 'wrong_code');
    }
    const pw = String(body.password || '');
    if (pw.length < MIN_PASSWORD) throw new HttpError(400, 'weak_password');
    await db.q(`INSERT INTO kv (k, v) VALUES ('pwd', $1) ON CONFLICT (k) DO NOTHING`, [await hashPassword(pw)]);
    const check = await db.q(`SELECT v FROM kv WHERE k = 'pwd'`);
    if (!(await verifyPassword(pw, check[0].v))) throw new HttpError(409, 'already_set_up');
    await setKv(db, 'pwdv', '1');
    if (!getFeed(kv)) await setKv(db, 'feed', JSON.stringify({ token: b64u(crypto.randomBytes(24)), on: true }));
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(secure, makeSession(secret, '1'), SESSION_DAYS * 86400) });
  }

  if (path === 'login' && method === 'POST') {
    if (!hasPassword) throw new HttpError(409, 'needs_setup');
    const wait = await rateBlocked(db, `login:${ip}`, 8);
    if (wait) throw new HttpError(429, 'too_many', { retry: wait });
    if (await rateBlocked(db, 'login:all', 60)) await sleep(1500); // slow everyone a little, never lock the team out
    const body = await readJson(req, 4096);
    const ok = await verifyPassword(String(body.password || ''), kv.get('pwd'));
    if (!ok) {
      await rateHit(db, `login:${ip}`, 15 * 60e3);
      await rateHit(db, 'login:all', 15 * 60e3);
      throw new HttpError(401, 'wrong_password');
    }
    await db.q(`DELETE FROM rate WHERE k = $1`, [`login:${ip}`]);
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(secure, makeSession(secret, pwdv), SESSION_DAYS * 86400) });
  }

  // ---- Ways back in when the password is forgotten ----------------------
  // Three, independent on purpose: the owner key lives in the host's settings
  // so whoever controls the deployment can always get in; the one-time codes
  // work even if that account is lost; the question is there because it is
  // easy to remember, and it is the weakest of the three.
  const recoveryKey = (process.env.RECOVERY_KEY || process.env.SETUP_CODE || '').trim();
  const getCodes = () => { try { return JSON.parse(kv.get('rcodes') || '[]'); } catch { return []; } };
  const getQuestion = () => { try { return JSON.parse(kv.get('rquestion') || 'null'); } catch { return null; } };

  if (path === 'recovery-state' && method === 'GET') {
    const q = getQuestion();
    return json({
      key: recoveryKey.length > 0,
      codes: getCodes().length,
      question: q && q.question ? String(q.question) : null,
      last: kv.get('rlast') || null,
    });
  }

  if (path === 'recover' && method === 'POST') {
    if (!hasPassword) throw new HttpError(409, 'needs_setup');
    // Deliberately tighter than login: five tries an hour, and the whole site
    // slows down if someone is grinding at it.
    const wait = await rateBlocked(db, `recover:${ip}`, 5);
    if (wait) throw new HttpError(429, 'too_many', { retry: wait });
    if (await rateBlocked(db, 'recover:all', 25)) await sleep(2500);
    const body = await readJson(req, 4096);
    const how = String(body.how || '');
    const value = String(body.value || '').trim();
    const next = String(body.password || '');
    if (next.length < MIN_PASSWORD) throw new HttpError(400, 'weak_password');

    let ok = false;
    let used = how;
    if (how === 'key') {
      ok = recoveryKey.length > 0 && safeEqual(value, recoveryKey);
    } else if (how === 'code') {
      const codes = getCodes();
      const tidy = value.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      for (let i = 0; i < codes.length; i++) {
        if (await verifyPassword(tidy, codes[i])) {
          codes.splice(i, 1);                       // a code works once and is gone
          await setKv(db, 'rcodes', JSON.stringify(codes));
          ok = true;
          break;
        }
      }
    } else if (how === 'answer') {
      const q = getQuestion();
      ok = !!(q && q.hash) && await verifyPassword(value.trim().toLowerCase(), q.hash);
    }
    if (!ok) {
      await rateHit(db, `recover:${ip}`, 60 * 60e3);
      await rateHit(db, 'recover:all', 60 * 60e3);
      throw new HttpError(401, 'recovery_failed');
    }

    // Everyone is signed out, everywhere. If this was not you, you find out at
    // once rather than months later.
    const v = String(Number(pwdv) + 1);
    await setKv(db, 'pwd', await hashPassword(next));
    await setKv(db, 'pwdv', v);
    await setKv(db, 'rlast', JSON.stringify({ at: nowIso(), how: used }));
    await db.q(`DELETE FROM rate WHERE k = $1`, [`recover:${ip}`]);
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(secure, makeSession(secret, v), SESSION_DAYS * 86400) });
  }

  if (path === 'logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(secure, '', 0) });
  }

  if (!authed) throw new HttpError(401, 'signed_out');

  // ----- signed-in routes -----
  if (path === 'data' && method === 'GET') {
    const since = url.searchParams.get('since');
    const serverTime = nowIso();
    let rows;
    if (since && !Number.isNaN(Date.parse(since))) {
      rows = await db.q(`SELECT id, kind, data, updated_at, deleted, rev FROM records WHERE updated_at > $1`, [since]);
    } else {
      try { await maintenance(db, kv); } catch (e) { console.error('maintenance failed:', e && e.message); }
      rows = await db.q(`SELECT id, kind, data, updated_at, deleted, rev FROM records`);
    }
    return json({ records: rows.map(toRecord), settings: getSettings(kv), feed: getFeed(kv), serverTime, files: storeName(), full: !since });
  }

  if (path === 'save' && method === 'POST') {
    const body = await readJson(req);
    const list = Array.isArray(body.records) ? body.records : [];
    if (!list.length || list.length > 500) throw new HttpError(400, 'bad_request');
    for (const r of list) {
      if (!r || !ID_RE.test(String(r.id)) || !KINDS.has(r.kind) || typeof r.data !== 'object' || r.data === null) throw new HttpError(400, 'bad_record');
      if (JSON.stringify(r.data).length > MAX_RECORD) throw new HttpError(413, 'record_too_large');
    }
    const ids = list.map((r) => r.id);
    const existing = new Map();
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const rows = await db.q(`SELECT id, kind, data, updated_at, deleted, rev FROM records WHERE id IN (${chunk.map((_, j) => `$${j + 1}`).join(',')})`, chunk);
      for (const row of rows) existing.set(row.id, row);
    }
    const saved = [];
    const conflicts = [];
    for (const r of list) {
      const cur = existing.get(r.id);
      const base = Number(r.rev) || 0;
      if (cur && !body.force && Number(cur.rev) !== base) { conflicts.push(toRecord(cur)); continue; }
      const rev = cur ? Number(cur.rev) + 1 : 1;
      const at = nowIso();
      await db.q(
        `INSERT INTO records (id, kind, data, updated_at, deleted, rev) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, data = EXCLUDED.data,
           updated_at = EXCLUDED.updated_at, deleted = EXCLUDED.deleted, rev = EXCLUDED.rev`,
        [r.id, r.kind, JSON.stringify(r.data), at, r.deleted ? 1 : 0, rev]);
      saved.push({ id: r.id, rev, updatedAt: at });
    }
    return json({ saved, conflicts });
  }

  if (path === 'purge' && method === 'POST') {
    const body = await readJson(req);
    const ids = (Array.isArray(body.ids) ? body.ids : []).filter((x) => ID_RE.test(String(x))).slice(0, 500);
    if (!ids.length) throw new HttpError(400, 'bad_request');
    const marks = ids.map((_, j) => `$${j + 1}`).join(',');
    // Only things already in the trash can be removed for good.
    const rows = await db.q(`SELECT id, kind FROM records WHERE deleted = 1 AND id IN (${marks})`, ids);
    if (rows.length) {
      await deleteFiles(db, rows.filter((r) => r.kind === 'file').map((r) => r.id));
      const del = rows.map((r) => r.id);
      await db.q(`DELETE FROM records WHERE id IN (${del.map((_, j) => `$${j + 1}`).join(',')})`, del);
    }
    return json({ removed: rows.map((r) => r.id) });
  }

  if (path === 'upload' && method === 'POST') {
    const id = url.searchParams.get('id') || '';
    if (!FILE_ID_RE.test(id)) throw new HttpError(400, 'bad_id');
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (!bytes.byteLength) throw new HttpError(400, 'empty_file');
    if (bytes.byteLength > MAX_UPLOAD) throw new HttpError(413, 'too_large', { limit: MAX_UPLOAD });
    const type = sniffType(bytes, url.searchParams.get('type'));
    try {
      const store = await putFile(db, id, bytes, type);
      return json({ id, type, size: bytes.byteLength, store });
    } catch (e) {
      if (e.code === 'too_large_db') throw new HttpError(413, 'too_large', { limit: DB_FILE_LIMIT });
      console.error('upload failed:', e && e.message);
      throw new HttpError(502, 'storage_failed');
    }
  }

  if (parts[0] === 'file' && parts[1] && method === 'GET') {
    if (!FILE_ID_RE.test(parts[1])) throw new HttpError(404, 'not_found');
    const f = await getFile(db, parts[1]);
    if (!f) throw new HttpError(404, 'not_found');
    const inline = INLINE_TYPES.has(f.type) && !url.searchParams.get('dl');
    const name = (url.searchParams.get('n') || 'file').replace(/[^\w.\- ()]/g, '_').slice(0, 120);
    return new Response(f.body, {
      headers: {
        'content-type': inline ? f.type : 'application/octet-stream',
        'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${name}"`,
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
        'cache-control': 'private, max-age=31536000, immutable',
      },
    });
  }

  if (path === 'settings' && method === 'POST') {
    const body = await readJson(req, 8192);
    const s = getSettings(kv);
    if (typeof body.siteName === 'string') s.siteName = oneLine(body.siteName).slice(0, 40) || DEFAULT_SETTINGS.siteName;
    if (typeof body.currency === 'string') s.currency = oneLine(body.currency).slice(0, 6);
    if (typeof body.accent === 'string') {
      const hex = oneLine(body.accent).toLowerCase();
      if (/^#[0-9a-f]{6}$/.test(hex)) s.accent = hex;
    }
    await setKv(db, 'settings', JSON.stringify(s));
    let feed = getFeed(kv) || { token: b64u(crypto.randomBytes(24)), on: true };
    if (typeof body.feedOn === 'boolean') feed.on = body.feedOn;
    if (body.newFeedLink === true) feed = { token: b64u(crypto.randomBytes(24)), on: true };
    await setKv(db, 'feed', JSON.stringify(feed));
    return json({ settings: s, feed });
  }

  if (path === 'password' && method === 'POST') {
    const wait = await rateBlocked(db, `login:${ip}`, 8);
    if (wait) throw new HttpError(429, 'too_many', { retry: wait });
    const body = await readJson(req, 4096);
    if (!(await verifyPassword(String(body.current || ''), kv.get('pwd')))) {
      await rateHit(db, `login:${ip}`, 15 * 60e3);
      throw new HttpError(401, 'wrong_password');
    }
    const next = String(body.next || '');
    if (next.length < MIN_PASSWORD) throw new HttpError(400, 'weak_password');
    const v = String(Number(pwdv) + 1);
    await setKv(db, 'pwd', await hashPassword(next));
    await setKv(db, 'pwdv', v);
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(secure, makeSession(secret, v), SESSION_DAYS * 86400) });
  }

  if (path === 'recovery-codes' && method === 'POST') {
    const plain = Array.from({ length: 10 }, () =>
      b64u(crypto.randomBytes(8)).replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 10).padEnd(10, '0'));
    const hashes = [];
    for (const c of plain) hashes.push(await hashPassword(c));
    await setKv(db, 'rcodes', JSON.stringify(hashes));
    // The only time these are ever readable. After this only the hashes exist.
    return json({ codes: plain.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`) });
  }

  if (path === 'recovery-question' && method === 'POST') {
    const body = await readJson(req, 4096);
    const question = String(body.question || '').trim().slice(0, 140);
    const answer = String(body.answer || '').trim();
    if (!question || !answer) { await setKv(db, 'rquestion', 'null'); return json({ ok: true, cleared: true }); }
    if (answer.length < 6) throw new HttpError(400, 'weak_answer');
    await setKv(db, 'rquestion', JSON.stringify({ question, hash: await hashPassword(answer.toLowerCase()) }));
    return json({ ok: true });
  }

  if (path === 'signout-everywhere' && method === 'POST') {
    const v = String(Number(pwdv) + 1);
    await setKv(db, 'pwdv', v);
    return json({ ok: true }, 200, { 'set-cookie': cookieHeader(secure, makeSession(secret, v), SESSION_DAYS * 86400) });
  }

  if (path === 'export' && method === 'GET') {
    const rows = await db.q(`SELECT id, kind, data, updated_at, deleted, rev FROM records`);
    const body = JSON.stringify({ app: 'teamhub', version: 1, exportedAt: nowIso(), settings: getSettings(kv), records: rows.map(toRecord) }, null, 1);
    return new Response(body, {
      headers: {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
        'content-disposition': `attachment; filename="teamhub-backup-${nowIso().slice(0, 10)}.json"`,
      },
    });
  }

  if (path === 'backups' && method === 'GET') {
    const rows = await db.q(`SELECT day, created_at FROM backups ORDER BY day DESC`);
    return json({ backups: rows.map((r) => ({ day: r.day, createdAt: r.created_at })) });
  }
  if (parts[0] === 'backups' && parts[1] && method === 'GET') {
    const rows = await db.q(`SELECT data FROM backups WHERE day = $1`, [parts[1]]);
    if (!rows.length) throw new HttpError(404, 'not_found');
    return new Response(rows[0].data, {
      headers: {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
        'content-disposition': `attachment; filename="teamhub-backup-${parts[1].replace(/[^\d-]/g, '')}.json"`,
      },
    });
  }

  throw new HttpError(404, 'not_found');
}
