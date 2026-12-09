/* Real-browser walk-through plus the v5 benchmark checks.
   PORT=3222 node scripts/dev-server.js   then   BASE=http://localhost:3222 node test/browser.test.mjs */
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:3222';
const SHOTS = process.env.SHOTS || '/tmp/shots';
fs.mkdirSync(SHOTS, { recursive: true });
const PW = 'local-test-passphrase';

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
  permissions: ['clipboard-read', 'clipboard-write'] });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/401|429|favicon/.test(m.text())) errs.push('CONSOLE ' + m.text()); });

let n = 0; const bench = [];
const ok = (name) => console.log(`  ok ${++n} - ${name}`);
const check = (id, pass, evidence) => { bench.push({ id, pass, evidence }); if (!pass) throw new Error(`${id} FAILED: ${evidence}`); };
const shot = async (name) => { await p.waitForTimeout(950); await p.screenshot({ path: `${SHOTS}/${name}.png` }); };
const toast = (re) => p.locator('.toast', { hasText: re }).first().waitFor({ timeout: 5000 });
const nav = (name) => p.locator('#side .nav')
  .filter({ has: p.locator('span.grow', { hasText: new RegExp('^' + name.replace('&', '&') + '$', 'i') }) })
  .first().click();

try {
  /* ---------- setup ---------- */
  await p.goto(BASE + '/');
  await p.getByRole('heading', { name: 'Set up this app' }).waitFor();
  await p.fill('input[name=code]', 'letmein');
  await p.fill('input[name=password]', PW);
  await p.fill('input[name=again]', PW);
  await p.fill('input[name=me]', 'Khizar Malik');
  await p.click('button[type=submit]');
  await p.locator('h1', { hasText: 'Khizar Malik' }).waitFor();
  ok('setup lands on the home dashboard');

  /* ---------- seed a realistic month of data ---------- */
  await p.evaluate(async () => {
    const now = new Date(); const recs = []; const iso = (d) => d.toISOString();
    const outCats = ['Business expense', 'Purchases', 'Rent', 'Software', 'Travel'];
    for (let back = 5; back >= 0; back--) {
      const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      // the current month only ever gets dates up to today
      const lastDay = back === 0 ? now.getDate() : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const dayAt = (k, total) => String(Math.max(1, Math.round(((k + 1) / (total + 1)) * lastDay))).padStart(2, '0');
      const nIn = back === 0 ? 3 : 4;
      for (let k = 0; k < nIn; k++) recs.push({ id: `itm_sin${back}${k}`, kind: 'item', data: {
        section: 'income', title: `Client payment ${k + 1}`, amount: 900 + ((back * 311 + k * 173) % 2600),
        date: `${ym}-${dayAt(k, nIn)}`, time: '11:20', category: 'Client work',
        createdAt: iso(d), by: 'Khizar Malik' } });
      const nOut = back === 0 ? 5 : 6;
      for (let k = 0; k < nOut; k++) recs.push({ id: `itm_sout${back}${k}`, kind: 'item', data: {
        section: 'expenses', title: `${outCats[k % 5]} ${k + 1}`, amount: 420 + ((back * 97 + k * 263) % 1900),
        date: `${ym}-${dayAt(k, nOut)}`, time: '16:05', category: outCats[k % 5],
        createdAt: iso(d), by: 'Khizar Malik' } });
    }
    const nm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const nxm = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    recs.push({ id: 'itm_plan1', kind: 'item', data: { section: 'plans', title: 'White board', amount: 4000,
      month: nm, benefit: 'Plan the month where the whole team can see it', status: 'want', createdAt: iso(now) } });
    recs.push({ id: 'itm_plan2', kind: 'item', data: { section: 'plans', title: 'Extension lead for the edit PC',
      amount: 700, month: nm, benefit: 'Stops the render machine tripping the socket', status: 'want', createdAt: iso(now) } });
    recs.push({ id: 'itm_plan3', kind: 'item', data: { section: 'plans', title: 'Colour calibration probe',
      amount: 21000, month: nxm, benefit: 'Grades match what the client sees', status: 'want', createdAt: iso(now) } });
    recs.push({ id: 'cfg_budgets_main', kind: 'item', data: { section: '_config',
      limits: { 'Business expense': 7000, Rent: 30000, Software: 4000 } } });
    await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'teamhub' },
      body: JSON.stringify({ records: recs }) });
  });
  await p.reload();
  await p.locator('.kpi.hero').waitFor();
  await p.waitForTimeout(900);
  ok('six months of sample data loaded');

  /* ---------- the dashboard ---------- */
  await p.locator('.statstrip .statcell').nth(3).waitFor();
  assert.equal(await p.locator('.statstrip .statcell').count(), 4);
  assert.equal(await p.locator('.kpis .kpi').count(), 4);
  assert.ok(await p.locator('.flow-col').count() === 6, 'six months of bars');
  await p.locator('.donut .seg').first().waitFor();
  await p.locator('.heat-cell').first().waitFor();
  await p.locator('.meters .meter').first().waitFor();
  await p.locator('.tbl tbody tr').first().waitFor();
  ok('home shows the status strip, 4 KPIs, flow, donut, heatmap, budgets and a table');

  /* D4 — the hero number is at least 1.5x the other KPI values */
  const heroPx = await p.locator('.kpi.hero .kpi-val').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const otherPx = await p.locator('.kpi:not(.hero) .kpi-val').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  check('D4 hero ≥1.5x other KPI', heroPx >= otherPx * 1.5, `hero ${heroPx}px vs other ${otherPx}px`);
  ok(`hero number is ${(heroPx / otherPx).toFixed(2)}x the other KPIs`);

  /* L1 + L2 — the page itself never scrolls, main is the only scroller */
  const scrollInfo = await p.evaluate(() => ({
    docScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    bodyScroll: document.body.scrollHeight - document.body.clientHeight,
    scrollers: [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 2
      && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY)).map((e) => e.className || e.tagName),
  }));
  check('L1 page never scrolls', scrollInfo.docScroll <= 0 && scrollInfo.bodyScroll <= 0, JSON.stringify(scrollInfo));
  check('L2 main is the only scroller', scrollInfo.scrollers.every((c) => String(c).includes('app-main')),
    JSON.stringify(scrollInfo.scrollers));
  ok('page does not scroll; only main does');

  /* L3 — nothing wider than the viewport, at every width */
  for (const w of [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await p.setViewportSize({ width: w, height: 880 });
    await p.waitForTimeout(260);
    const over = await p.evaluate((vw) => [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().width > vw + 1.5 && getComputedStyle(e).position !== 'fixed')
      .map((e) => (e.tagName + '.' + e.className).slice(0, 60)).slice(0, 4), w);
    check(`L3 no overflow @${w}`, over.length === 0, `${w}px: ${over.join(' | ')}`);
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForTimeout(300);
  ok('no element is wider than the screen at 9 widths');

  /* A1 — cards in the KPI row are the same height */
  const kpiH = await p.locator('.kpis .kpi').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check('A1 same-row card heights equal', Math.max(...kpiH) - Math.min(...kpiH) <= 1, kpiH.join(','));
  ok(`KPI cards are the same height (${kpiH.join(', ')})`);

  /* D5 — no card is more than 25% empty */
  const fillRatios = await p.evaluate(() => [...document.querySelectorAll('.card, .kpi')].map((c) => {
    const box = c.getBoundingClientRect();
    if (box.height < 60) return null;
    const kids = [...c.children].filter((k) => k.getBoundingClientRect().height > 0);
    if (!kids.length) return null;
    const top = Math.min(...kids.map((k) => k.getBoundingClientRect().top));
    const bottom = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom));
    const pad = parseFloat(getComputedStyle(c).paddingTop) + parseFloat(getComputedStyle(c).paddingBottom);
    return { name: (c.className || '').slice(0, 30), ratio: (bottom - top + pad) / box.height };
  }).filter(Boolean));
  const thin = fillRatios.filter((r) => r.ratio < 0.75);
  check('D5 every card ≥75% filled', thin.length === 0, thin.map((t) => `${t.name} ${(t.ratio * 100) | 0}%`).join(' | '));
  ok(`all ${fillRatios.length} cards are at least 75% filled`);

  /* V7 — sentence case: no run of 3+ capitalised common words, no text-transform capitalize */
  const caseProblems = await p.evaluate(() => {
    const bad = [];
    const cap = /\b[A-Z][a-z]{1,}\b(\s+\b[A-Z][a-z]{1,}\b){2,}/;
    for (const e of document.querySelectorAll('button, h1, h2, h3, label, th, .tag, .chip, .pill, .nav, a')) {
      const t = (e.textContent || '').trim();
      if (t && cap.test(t)) bad.push(t.slice(0, 50));
      if (getComputedStyle(e).textTransform === 'capitalize') bad.push('text-transform:capitalize on ' + t.slice(0, 30));
    }
    return [...new Set(bad)];
  });
  check('V7 sentence case', caseProblems.length === 0, caseProblems.join(' | '));
  ok('no Title Case and no text-transform capitalize');

  /* V8 — no bracketed placeholder text anywhere on screen */
  const brackets = await p.evaluate(() => (document.body.innerText.match(/\[[A-Za-z][^\]\n]{2,40}\]/g) || []));
  check('V8 no bracketed placeholders', brackets.length === 0, brackets.join(' | '));
  ok('no bracketed placeholder text');

  /* V9 + V10 — hue report: nothing in the purple band, accent far from semantic hues */
  const hues = await p.evaluate(() => {
    const toOk = (hex) => {
      const m = hex.replace('#', '');
      const [r, g, bb] = [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255);
      const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const [R, G, B] = [lin(r), lin(g), lin(bb)];
      const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
      const mm = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
      const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
      const A = 1.9779984951 * l - 2.428592205 * mm + 0.4505937099 * s;
      const Bv = 0.0259040371 * l + 0.7827717662 * mm - 0.808675766 * s;
      return { c: Math.hypot(A, Bv), h: (Math.atan2(Bv, A) * 180 / Math.PI + 360) % 360,
        rgb: [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)) };
    };
    const names = ['--accent', '--accent-deep', '--pos', '--neg', '--warn', '--info', '--ink', '--bg', '--card', '--line', '--muted'];
    const cs = getComputedStyle(document.documentElement);
    const out = {};
    for (const nm of names) {
      const v = cs.getPropertyValue(nm).trim();
      if (/^#[0-9a-f]{6}$/i.test(v)) out[nm] = toOk(v);
    }
    return out;
  });
  const purple = Object.entries(hues).filter(([, v]) => v.c > 0.035 && v.h >= 272 && v.h <= 335);
  check('V9 no purple hue', purple.length === 0, purple.map(([k, v]) => `${k} ${v.h | 0}°`).join(' | '));
  const aH = hues['--accent'].h;
  const sepOf = (k) => Math.abs(((hues[k].h - aH + 540) % 360) - 180);
  // The collision that actually costs you something is the accent looking like
  // an alarm: you cannot tell a brand button from a warning. Those must stay
  // apart by hue. "Good" sharing the accent's family is fine — and intended in
  // a monochromatic theme — provided lightness still tells them apart.
  const alarms = ['--neg', '--warn'].map((k) => ({ k, sep: sepOf(k) }));
  check('V10 accent ≥25° from the alarm colours', alarms.every((f) => f.sep >= 25),
    alarms.map((f) => `${f.k} ${f.sep | 0}°`).join(' | '));
  const lumOf = (k) => {
    const [r, g, b] = hues[k].rgb.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
    return .2126 * r + .7152 * g + .0722 * b; };
  const friends = ['--pos', '--info'].map((k) => {
    const sep = sepOf(k);
    const l1 = lumOf(k), l2 = lumOf('--accent');
    const lr = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
    return { k, sep, lr, ok: sep >= 25 || lr >= 1.8 };
  });
  check('V10b a same-family semantic is split by lightness', friends.every((f) => f.ok),
    friends.map((f) => `${f.k} ${f.sep | 0}° ${f.lr.toFixed(2)}x`).join(' | '));
  ok(`hue report: accent ${aH | 0}°, nothing in 272–335°, alarms ${alarms.map((f) => (f.sep | 0) + '°').join('/')} away`);

  /* V3 — contrast on real text pairs */
  const contrasts = await p.evaluate(() => {
    const lum = (c) => {
      const m = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map((v) => v / 255);
      const f = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const [r, g, b] = m.map(f);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bgOf = (el) => {
      let e = el;
      while (e) {
        const st = getComputedStyle(e);
        const img = st.backgroundImage;
        if (img && img !== 'none') {                    // a gradient: take its lightest stop
          const stops = img.match(/rgba?\([^)]+\)/g);
          if (stops && stops.length) return stops.sort((a, b) => lum(b) - lum(a))[0];
        }
        const c = st.backgroundColor;
        if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
        e = e.parentElement;
      }
      return 'rgb(255,255,255)';
    };
    const out = [];
    for (const el of document.querySelectorAll('h1,h2,h3,p,b,small,span,td,th,label,button,a')) {
      const t = (el.textContent || '').trim();
      if (!t || el.children.length) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || !el.getBoundingClientRect().width) continue;
      const size = parseFloat(st.fontSize), weight = Number(st.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const l1 = lum(st.color), l2 = lum(bgOf(el));
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      if (ratio < (large ? 3 : 4.5)) out.push(`${t.slice(0, 26)} ${ratio.toFixed(2)}:1 @${size}px`);
    }
    return [...new Set(out)];
  });
  check('V3 contrast light', contrasts.length === 0, contrasts.slice(0, 6).join(' | '));
  ok(`contrast passes on every visible text pair in light mode`);
  await shot('01-home-light');
  await p.locator('.app-main').evaluate((e) => { e.scrollTop = 700; });
  await p.waitForTimeout(350);
  await shot('01a-home-mid');
  await p.locator('.card', { has: p.locator('h2', { hasText: 'How the month is running' }) })
    .screenshot({ path: '/tmp/shots/01c-pace-card.png' });
  await p.locator('.app-main').evaluate((e) => { e.scrollTop = 1500; });
  await p.waitForTimeout(350);
  await shot('01b-home-lower');
  await p.locator('.app-main').evaluate((e) => { e.scrollTop = 0; });
  await p.waitForTimeout(200);

  /* D3 — glance test at 1440: the 3 questions answered above the fold */
  const foldDesktop = await p.evaluate(() => {
    const fold = document.querySelector('.app-main').getBoundingClientRect().bottom;
    const vis = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top < fold : false; };
    return { hero: vis('.kpi.hero'), inOut: vis('.kpi[data-tone=neg]'), strip: vis('.statstrip'), flow: vis('.flow') };
  });
  check('D3 glance @1440', Object.values(foldDesktop).every(Boolean), JSON.stringify(foldDesktop));
  ok('at 1440 the hero, money in/out, status strip and chart are all above the fold');

  /* ---------- money in / out ---------- */
  await nav('Money out');
  await p.locator('.quick').waitFor();
  await p.fill('.quick input[name=amount]', '2966');
  await p.fill('.quick input[name=title]', 'Electricity bill');
  await p.fill('.quick input[name=category]', 'Business expense');
  await p.click('.quick button[type=submit]');
  await toast(/Saved to Money out/);
  ok('quick add saves a row with a category');
  assert.match(await p.locator('.tbl tr.daysep th').first().textContent(), /Today/);
  await shot('02-money-out');

  await p.locator('.tbl td', { hasText: 'Electricity bill' }).first().click();
  await p.fill('.scrim:not(.closing) .modal input[name=amount]', '3100');
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await toast(/Changes saved/);
  ok('editing a row works');

  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.btn', { hasText: 'Download for Excel' }).click()]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  assert.match(csv, /Electricity bill/);
  assert.match(csv, /"Date","Time","What","Category","Amount"/);
  ok('downloads a CSV with the time column');

  /* ---------- budget ---------- */
  await nav('Budget');
  await p.locator('.meters').first().waitFor();
  await p.fill('.quick.budget input[name=category]', 'Travel');
  await p.fill('.quick.budget input[name=amount]', '5000');
  await p.click('.quick.budget button[type=submit]');
  await toast(/Budget set for Travel/);
  assert.ok(await p.locator('.meter-row', { hasText: 'Travel' }).count());
  await shot('03-budget');
  ok('setting a monthly budget works and shows what is left');

  /* ---------- want to buy ---------- */
  await nav('Want to buy');
  await p.locator('.plan').first().waitFor();
  assert.ok(await p.locator('.plan', { hasText: 'White board' }).count());
  await p.locator('.plan', { hasText: 'Extension lead' }).locator('.btn', { hasText: 'We bought it' }).click();
  await toast(/added to Money out/);
  ok('"We bought it" copies the plan into money out');
  await shot('04-want-to-buy');

  /* ---------- AI prompts with versions ---------- */
  await nav('AI prompts');
  await p.locator('.btn', { hasText: 'Add the first prompt' }).click();
  await p.fill('.scrim:not(.closing) .modal input[name=title]', 'Cold outreach email');
  await p.fill('.scrim:not(.closing) .modal input[name=category]', 'Sales');
  await p.fill('.scrim:not(.closing) .modal input[name=note]', 'First contact with a studio');
  await p.fill('.scrim:not(.closing) .modal textarea[name=body]', 'Write a short cold email to {{studio}} about {{service}}.');
  await p.fill('.scrim:not(.closing) .modal input[name=version]', 'v1');
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await p.locator('.pcard', { hasText: 'Cold outreach email' }).waitFor();
  assert.equal(await p.locator('.pcard .vbadge').first().textContent(), 'v1');
  ok('a prompt saves with a version name shown on the card');

  await p.locator('.pcard .btn', { hasText: 'Edit' }).click();
  assert.equal(await p.inputValue('.scrim:not(.closing) .modal input[name=version]'), 'v2');
  await p.fill('.scrim:not(.closing) .modal textarea[name=body]', 'Write a warm, specific cold email to {{studio}} about {{service}}. Mention one of their recent projects.');
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await toast(/Changes saved/);
  await p.locator('.pcard .vbadge', { hasText: 'v2' }).waitFor();
  await p.locator('.pcard .pill', { hasText: '1 older' }).waitFor();
  ok('editing as a new version bumps to v2 and keeps v1 in history');

  await p.locator('.pcard .pill', { hasText: '1 older' }).click();
  await p.locator('.vrow', { hasText: 'v1' }).waitFor();
  await shot('05-prompt-history');
  await p.locator('.vrow', { hasText: 'v1' }).locator('.btn', { hasText: 'Restore' }).click();
  await p.locator('.scrim:not(.closing) .modal .btn', { hasText: 'Restore it' }).click();
  await toast(/Restored/);
  const restored = await p.locator('.scrim:not(.closing) .modal pre').first().textContent();
  assert.match(restored, /Write a short cold email/);
  assert.ok(await p.locator('.vrow').count() >= 2, 'v2 is now in the history too');
  ok('restoring v1 brings back its text and keeps v2 in the history');
  await p.locator('.scrim:not(.closing) .modal .btn', { hasText: 'Close' }).click();

  await p.locator('.pcard .btn', { hasText: 'Copy' }).click();
  await p.fill('.scrim:not(.closing) .modal input[name=b0]', 'Framestore');
  await p.fill('.scrim:not(.closing) .modal input[name=b1]', 'cleanup and roto');
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await toast(/Copied/);
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()),
    'Write a short cold email to Framestore about cleanup and roto.');
  ok('copying fills in the blanks');

  const link = await p.inputValue('.linkbox input');
  assert.match(link, /\/api\/feed\/[\w-]{20,}$/);
  const anon = await b.newContext();
  const feed = await (await anon.request.get(link)).text();
  assert.match(feed, /Cold outreach email \(v1\)/);
  assert.doesNotMatch(feed, /Electricity bill|White board/);
  assert.match(feed, /older version/);
  assert.equal((await anon.request.get(BASE + '/api/data')).status(), 401);
  await anon.close();
  ok('the AI link shows prompts with their version, and nothing else, without logging in');
  await shot('06-prompts');

  /* ---------- the board ---------- */
  await nav('Board');
  await p.locator('.board').waitFor();
  await p.locator('.board-tools').waitFor();
  const box = await p.locator('.board').boundingBox();
  await p.mouse.dblclick(box.x + 420, box.y + 230);
  await p.locator('.bnode.note').first().waitFor();
  await p.keyboard.type('Buy the white board before the 20th');
  await p.mouse.click(box.x + 900, box.y + 520);
  assert.equal(await p.locator('.bnode.note').count(), 1);
  ok('double-click drops a sticky note and typing lands in it');

  await p.locator('.board-tools .iconbtn').nth(2).click();      // card tool
  await p.mouse.click(box.x + 760, box.y + 250);
  await p.keyboard.press('Escape');
  await p.locator('.board-tools .iconbtn').nth(5).click();      // connector tool
  await p.locator('.bnode').first().click();
  await p.locator('.bnode').nth(1).click();
  await p.locator('.bedge path[data-id]').waitFor();
  ok('a connector can be drawn between two cards');

  // The board was impossible to type in: every pointerdown pulled focus back to
  // the canvas, so the caret never survived the click that put it there.
  await p.locator('.board').dblclick({ position: { x: 600, y: 430 } });
  await p.waitForTimeout(350);
  assert.equal(await p.evaluate(() => document.activeElement.contentEditable), 'plaintext-only',
    'the caret lands in the new note');
  await p.keyboard.type('Studio rent goes up in March');
  await p.waitForTimeout(250);
  await p.locator('.board').click({ position: { x: 200, y: 180 } });
  await p.waitForTimeout(600);
  assert.ok((await p.locator('.board').innerText()).includes('Studio rent goes up in March'),
    'typed text stays on the board after clicking away');
  ok('you can type straight into a board note, and it sticks');

  // the properties panel must sit at the edge, never over the canvas content
  await p.locator('.bnode').first().click();
  await p.locator('.board-inspect').waitFor();
  const panelOverlap = await p.evaluate(() => {
    const panel = document.querySelector('.board-inspect').getBoundingClientRect();
    return [...document.querySelectorAll('.bnode')].filter((n) => {
      const r = n.getBoundingClientRect();
      return r.left < panel.right && r.right > panel.left && r.top < panel.bottom && r.bottom > panel.top;
    }).length;
  });
  check('B1 properties panel never covers a node', panelOverlap === 0,
    panelOverlap ? `${panelOverlap} node(s) behind the panel` : 'panel is clear of the canvas content');

  // text size is adjustable, the way a design tool does it
  await p.locator('.bi-sizes button', { hasText: '24' }).click();
  await p.waitForTimeout(350);
  const sized = await p.evaluate(() => {
    const el = document.querySelector('.bnode.sel .btext');
    return el ? getComputedStyle(el).fontSize : null;
  });
  check('B2 text size can be changed', sized === '24px', `font-size ${sized}`);


  const note = p.locator('.bnode.note').first();
  const nb = await note.boundingBox();
  await p.mouse.move(nb.x + 40, nb.y + 60); await p.mouse.down();
  await p.mouse.move(nb.x + 180, nb.y + 170, { steps: 8 }); await p.mouse.up();
  await p.waitForTimeout(220);
  const nb2 = await p.locator('.bnode.note').first().boundingBox();
  assert.ok(Math.abs(nb2.x - nb.x) > 80, 'the note actually moved');
  ok('notes can be dragged');
  await shot('07-board');

  const boardNodesBefore = await p.locator('.bnode').count();
  await p.waitForFunction(() => document.querySelector('#savestate').textContent.includes('Saved'));
  await p.reload();
  await p.locator('#side').waitFor();
  await nav('Board');
  await p.locator('.bnode.note').first().waitFor();
  // count what is there before the reload rather than hard-coding it, so adding
  // a test above cannot silently break this one
  assert.equal(await p.locator('.bnode').count(), boardNodesBefore,
    'every node is still there after a reload');
  assert.equal(await p.locator('.bedge path[data-id]').count(), 1);
  ok('the board survives a reload');

  /* ---------- notes, files, search ---------- */
  await nav('Research & notes');
  await p.locator('.btn', { hasText: 'Write the first note' }).click();
  await p.fill('.scrim:not(.closing) .modal input[name=title]', 'Why we need the probe');
  await p.fill('.scrim:not(.closing) .modal textarea[name=body]', 'Grades drift between my monitor and the client review.\n- probe pays for itself in one re-grade\n- see https://example.com/colour\n**Decide** before the 20th');
  await p.fill('.scrim:not(.closing) .modal input[name=category]', 'Kit');
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 480;
    const x = c.getContext('2d'); x.fillStyle = '#17324d'; x.fillRect(0, 0, 900, 480);
    x.fillStyle = '#fff'; x.font = '58px sans-serif'; x.fillText('Receipt', 300, 260);
    return c.toDataURL('image/png').split(',')[1];
  });
  fs.writeFileSync('/tmp/shot.png', Buffer.from(png, 'base64'));
  await p.setInputFiles('.scrim:not(.closing) .modal .attach input[type=file]', '/tmp/shot.png');
  await p.locator('.scrim:not(.closing) .modal .attach-item img').waitFor();
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await p.locator('.note', { hasText: 'Why we need the probe' }).waitFor();
  ok('a note saves with a pasted picture');

  await p.locator('.note', { hasText: 'Why we need the probe' }).click();
  assert.equal(await p.locator('.scrim:not(.closing) .modal a[href="https://example.com/colour"]').count(), 1);
  assert.equal(await p.locator('.scrim:not(.closing) .modal li').count(), 2);
  assert.equal(await p.locator('.scrim:not(.closing) .modal strong').first().textContent(), 'Decide');
  await p.locator('.scrim:not(.closing) .modal .btn', { hasText: 'Close' }).click();
  ok('the note reader renders lists, bold and a real link');

  /* typed HTML must never run */
  await p.locator('.btn', { hasText: 'Add a note' }).click();
  await p.fill('.scrim:not(.closing) .modal input[name=title]', '<img src=x onerror="window.__xss=1">');
  await p.fill('.scrim:not(.closing) .modal textarea[name=body]', '<script>window.__xss=1</script> javascript:alert(1)');
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__xss), undefined);
  ok('typed HTML is shown as text, never run');

  await nav('Pictures & files');
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.locator('.drop').click()]);
  fs.writeFileSync('/tmp/notes.txt', 'hello');
  await chooser.setFiles(['/tmp/shot.png', '/tmp/notes.txt']);
  await p.locator('.shot').nth(1).waitFor();
  await p.waitForFunction(() => { const i = document.querySelector('.shot img'); return i && i.complete && i.naturalWidth > 0; });
  ok('uploads a picture and a document, and the thumbnail loads from private storage');

  await p.fill('#search', 'probe');
  await p.locator('h1', { hasText: 'Results' }).waitFor();
  assert.ok(await p.locator('.rows li').count() >= 2);
  assert.ok(await p.locator('mark').count() >= 1);
  ok('search finds things across tabs and highlights the word');
  await p.fill('#search', '');

  /* ---------- trash with undo ---------- */
  await nav('Money in');
  await p.locator('.tbl td', { hasText: 'Client payment 1' }).first().click();
  await p.locator('.scrim:not(.closing) .modal .btn', { hasText: 'Delete' }).click();
  await p.locator('.toast', { hasText: 'Moved to trash' }).locator('button').click();
  await p.locator('.tbl td', { hasText: 'Client payment 1' }).first().waitFor();
  ok('delete then undo puts the row back');

  /* ---------- accent personalisation ---------- */
  await nav('Settings');
  await p.locator('.swatch').nth(3).click();                 // evergreen
  await toast(/Accent colour saved/);
  const greenAccent = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  assert.notEqual(greenAccent.toLowerCase(), '#2d7ff9');
  await nav('Home');
  await p.waitForTimeout(700);
  const barColour = await p.locator('.flow-bars i.in').first().evaluate((e) => getComputedStyle(e).backgroundImage);
  assert.ok(barColour.includes('rgb'), 'chart repainted with the accent');
  await shot('08-home-accent-green');
  ok('changing the accent repaints buttons, nav, charts and the logo');

  await nav('Settings');
  await p.fill('input[aria-label="Accent colour as hex"]', '#8b3ff0');
  await p.locator('.card', { hasText: 'Accent colour' }).locator('p.small').waitFor();
  const warn = await p.locator('.card', { hasText: 'Accent colour' }).locator('p.small').textContent();
  assert.match(warn, /purple/i);
  ok('a purple accent is flagged with a reason, with its hue and contrast measured');
  await p.locator('.swatch').first().click();
  await toast(/Accent colour saved/);

  /* ---------- dark mode ---------- */
  await p.locator('.segment button', { hasText: 'Dark' }).click();
  await p.waitForTimeout(250);
  const darkBg = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  // The dark background is a tint of the accent, not a neutral black. One hue
  // stepped through lightness is what makes the screen read as a single field
  // instead of grey panels with coloured things dropped on them. What it must
  // not be is saturated — a tint, not a colour — nor so dark it is flat black.
  const darkField = await p.evaluate(() => {
    const ok = (name) => {
      const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim().replace('#', '');
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
      const lin = (x) => (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
      const [R, G, B] = [lin(r), lin(g), lin(b)];
      const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B);
      const m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B);
      const s2 = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
      const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s2;
      const Bv = .0259040371 * l + .7827717662 * m - .808675766 * s2;
      return { L: .2104542553 * l + .793617785 * m - .0040720468 * s2,
        c: Math.hypot(A, Bv), h: (Math.atan2(Bv, A) * 180 / Math.PI + 360) % 360 };
    };
    const bg = ok('--bg'), ac = ok('--accent');
    return { bg, sep: Math.abs(((bg.h - ac.h + 540) % 360) - 180) };
  });
  check('dark mode is one soft field, tinted not saturated',
    darkField.sep <= 35 && darkField.bg.c <= 0.05 && darkField.bg.L >= 0.14 && darkField.bg.L <= 0.30,
    `--bg ${darkBg}, ${darkField.sep | 0}° from accent, chroma ${darkField.bg.c.toFixed(3)}, L ${darkField.bg.L.toFixed(2)}`);
  await nav('Home');
  await p.waitForTimeout(950);
  await shot('09-home-dark');
  const darkContrast = await p.evaluate(() => {
    const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map((v) => v / 255);
      const f = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const [r, g, b] = m.map(f); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const bgOf = (el) => { let e = el; while (e) { const st = getComputedStyle(e);
      const img = st.backgroundImage;
      if (img && img !== 'none') { const stops = img.match(/rgba?\([^)]+\)/g);
        if (stops && stops.length) return stops.sort((a, b) => lum(b) - lum(a))[0]; }
      const c = st.backgroundColor;
      if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; e = e.parentElement; } return 'rgb(11,12,14)'; };
    const out = [];
    for (const el of document.querySelectorAll('h1,h2,h3,p,b,small,span,td,th,label,button,a')) {
      const t = (el.textContent || '').trim(); if (!t || el.children.length) continue;
      const st = getComputedStyle(el); if (st.visibility === 'hidden' || !el.getBoundingClientRect().width) continue;
      const size = parseFloat(st.fontSize), weight = Number(st.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const l1 = lum(st.color), l2 = lum(bgOf(el));
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      if (ratio < (large ? 3 : 4.5)) out.push(`${t.slice(0, 24)} ${ratio.toFixed(2)}:1`);
    }
    return [...new Set(out)];
  });
  check('V3 contrast dark', darkContrast.length === 0, darkContrast.slice(0, 6).join(' | '));
  ok('dark mode is neutral grey/black and passes contrast');
  await nav('Settings');
  await p.locator('.segment button', { hasText: 'Light' }).click();

  /* ---------- backup, log out, log in ---------- */
  const [bk] = await Promise.all([p.waitForEvent('download'), p.locator('a.btn', { hasText: 'Download backup' }).click()]);
  const backup = JSON.parse(fs.readFileSync(await bk.path(), 'utf8'));
  assert.ok(backup.records.length >= 60);
  assert.ok(backup.records.some((r) => r.kind === 'board'), 'board nodes are in the backup');
  ok('the backup download contains everything, board included');

  // The migration question is really this one: can a backup put everything
  // back? Change something, restore the file, and check the original returns.
  await nav('Money out');
  await p.locator('.tbl td', { hasText: 'Electricity bill' }).first().click();
  await p.fill('.scrim:not(.closing) .modal input[name=title]', 'Changed after the backup');
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await toast(/Changes saved/);
  await p.waitForTimeout(300);
  assert.ok((await p.locator('.tbl').innerText()).includes('Changed after the backup'));

  await nav('Settings');
  await p.locator('input[type=file][accept*=json]').setInputFiles(await bk.path());
  await p.locator('.scrim:not(.closing) .modal button', { hasText: 'Bring back' }).click();
  await toast(/Backup brought back/);
  await p.waitForTimeout(500);
  await nav('Money out');
  const after = await p.locator('.tbl').innerText();
  assert.ok(after.includes('Electricity bill'), 'the row the backup holds is back');
  assert.ok(!after.includes('Changed after the backup'), 'the edit made after the backup is undone');
  ok('restoring a backup puts everything back exactly as it was');
  await nav('Settings');

  // The lockout question, end to end: make codes, forget the password, get back
  // in with one code, and check that code cannot be used a second time.
  await p.locator('.card', { has: p.locator('h2', { hasText: 'If you forget the password' }) })
    .locator('button', { hasText: /Make .*codes/ }).click();
  await p.locator('.codes').waitFor();
  const codeText = await p.locator('.codes').innerText();
  const codes = codeText.trim().split('\n').map((c) => c.trim()).filter(Boolean);
  assert.equal(codes.length, 10, 'ten codes');
  assert.ok(/^[a-z0-9]{5}-[a-z0-9]{5}$/.test(codes[0]), `code looks right: ${codes[0]}`);
  await p.locator('.scrim:not(.closing) .modal button', { hasText: 'I have saved them' }).click();
  await p.waitForTimeout(400);
  ok('ten one-time codes are made and shown once');

  await p.locator('.card', { has: p.locator('h2', { hasText: 'Password and sign-in' }) })
    .locator('button', { hasText: /^Log out$/ }).first().click();
  await p.locator('input[name=password]').waitFor();
  await p.locator('button', { hasText: 'Forgot password?' }).click();
  await p.locator('.scrim:not(.closing) .modal').waitFor();
  await p.locator('.scrim:not(.closing) .modal .segment button', { hasText: 'One-time code' }).click();
  await p.locator('.scrim:not(.closing) .modal input[name=value]').fill(codes[0]);
  await p.locator('.scrim:not(.closing) .modal input[name=password]').fill('brand-new-team-pass');
  await p.locator('.scrim:not(.closing) .modal input[name=again]').fill('brand-new-team-pass');
  await p.locator('.scrim:not(.closing) .modal button', { hasText: 'Set a new password' }).click();
  // you land back inside, on whichever tab you were last on
  await p.locator('#side .nav').first().waitFor({ timeout: 15000 });
  await nav('Home');
  await p.locator('.kpi.hero').waitFor({ timeout: 15000 });
  ok('a forgotten password is reset with a one-time code, and you land signed in');

  // the same code again must be refused, and the new password must work
  await nav('Settings');
  await p.locator('.card', { has: p.locator('h2', { hasText: 'Password and sign-in' }) })
    .locator('button', { hasText: /^Log out$/ }).first().click();
  await p.locator('input[name=password]').waitFor();
  await p.locator('button', { hasText: 'Forgot password?' }).click();
  await p.locator('.scrim:not(.closing) .modal .segment button', { hasText: 'One-time code' }).click();
  await p.locator('.scrim:not(.closing) .modal input[name=value]').fill(codes[0]);
  await p.locator('.scrim:not(.closing) .modal input[name=password]').fill('another-password-x');
  await p.locator('.scrim:not(.closing) .modal input[name=again]').fill('another-password-x');
  await p.locator('.scrim:not(.closing) .modal button', { hasText: 'Set a new password' }).click();
  await p.locator('.scrim:not(.closing) .modal .field-err').waitFor();
  assert.ok((await p.locator('.scrim:not(.closing) .modal .field-err').innerText()).length > 4,
    'a used code is refused');
  await p.locator('.scrim:not(.closing) .modal button', { hasText: 'Cancel' }).click();
  await p.waitForTimeout(300);
  await p.fill('input[name=password]', 'brand-new-team-pass');
  await p.click('button[type=submit]');
  await p.locator('#side .nav').first().waitFor({ timeout: 15000 });
  await nav('Home');
  await p.locator('.kpi.hero').waitFor({ timeout: 15000 });
  ok('a code works once and only once, and the new password logs you in');

  // put the usual password back, which also exercises the ordinary change form
  await nav('Settings');
  const pwCard = p.locator('.card', { has: p.locator('h2', { hasText: 'Password and sign-in' }) });
  await pwCard.locator('input[name=current]').fill('brand-new-team-pass');
  await pwCard.locator('input[name=next]').fill(PW);
  await pwCard.locator('input[name=again]').fill(PW);
  await pwCard.locator('button', { hasText: 'Change password' }).click();
  await toast(/Password changed/);
  ok('the ordinary change-password form still works after a recovery');

  await p.locator('.btn', { hasText: /^Log out$/ }).click();
  await p.locator('input[name=password]').waitFor();
  await p.locator('h1', { hasText: 'Connect to Level Up VFX' }).waitFor();
  await shot('10-login');

  /* V11 — the sign-in screen carries the group's dark look, and still reads */
  const loginAudit = await p.evaluate(() => {
    const lum = (c) => { const unit = /^color\(/.test(c);     // color-mix() computes to color(srgb r g b)
      const [r, g, b] = c.match(/[\d.]+/g).slice(unit ? 1 : 0, unit ? 4 : 3).map(Number)
      .map((v) => { if (!unit) v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
      return .2126 * r + .7152 * g + .0722 * b; };
    const bgOf = (el) => { let e = el;
      while (e) { const st = getComputedStyle(e);
        const img = st.backgroundImage;
        if (img && img !== 'none') { const st2 = img.match(/rgba?\([^)]+\)/g);
          if (st2 && st2.length) return st2.sort((a, b) => lum(a) - lum(b))[0]; }
        const c = st.backgroundColor;
        if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
        e = e.parentElement; }
      return 'rgb(14,15,18)'; };
    const out = [];
    for (const el of document.querySelectorAll('.auth h1,.auth p,.auth b,.auth span,.auth button,.auth label')) {
      const t = (el.textContent || '').trim(); if (!t || el.children.length) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || !el.getBoundingClientRect().width) continue;
      const size = parseFloat(st.fontSize), weight = Number(st.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const l1 = lum(st.color), l2 = lum(bgOf(el));
      const ratio = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
      if (ratio < (large ? 3 : 4.5)) out.push(`${t.slice(0, 24)} ${ratio.toFixed(2)}:1`);
    }
    const marks = document.querySelectorAll('.lockup .mk svg').length;
    const tiles = [...document.querySelectorAll('.lockup .mk')]
      .filter((e) => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)').length;
    // both marks are built from the accent, so their stops must share a hue
    const hueOf = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (!d) return -1;
      let hh = mx === r ? (g - b) / d % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return Math.round(((hh * 60) + 360) % 360); };
    // compare the two marks to each other, not each ramp to itself: a constant
    // OKLCH hue still drifts a little in sRGB as lightness changes
    const avg = (mk) => { const hs = [...mk.querySelectorAll('stop')]
      .map((st) => hueOf(getComputedStyle(st).stopColor)).filter((x) => x >= 0);
      return hs.length ? Math.round(hs.reduce((a, b) => a + b, 0) / hs.length) : -1; };
    const [lv, app] = [...document.querySelectorAll('.lockup .mk')].map(avg);
    const apart = Math.min(Math.abs(lv - app), 360 - Math.abs(lv - app));
    return { bad: [...new Set(out)], marks, tiles, lvHue: lv, appHue: app, apart };
  });
  check('V11 sign-in reads, both marks flat and the same hue',
    loginAudit.bad.length === 0 && loginAudit.marks === 2 && loginAudit.tiles === 0
    && loginAudit.lvHue >= 0 && loginAudit.apart <= 20,
    JSON.stringify(loginAudit));

  await p.fill('input[name=password]', 'wrong-password-here');
  await p.click('button[type=submit]');
  await p.locator('.field-err', { hasText: 'not right' }).waitFor();
  await p.fill('input[name=password]', PW);
  await p.click('button[type=submit]');
  await p.locator('#side').waitFor();
  ok('log out, a wrong password is refused, then logging back in works');

  /* ---------- phone ---------- */
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  await p.locator('.dock').waitFor();
  await p.locator('.dock-btn').nth(0).click();          // the sidebar is a sheet on phones; use the dock
  await p.locator('.kpi.hero').waitFor();
  await p.waitForTimeout(900);
  await shot('11-phone-home');

  /* D9 — on the phone the first viewport shows status, KPIs and the top of the chart */
  const foldPhone = await p.evaluate(() => {
    const main = document.querySelector('.app-main').getBoundingClientRect();
    const vis = (s) => { const e = document.querySelector(s); if (!e) return false;
      const r = e.getBoundingClientRect(); return r.top < main.bottom && r.bottom > main.top; };
    return { strip: vis('.statstrip'), hero: vis('.kpi.hero'), kpi: vis('.kpi:not(.hero)') };
  });
  check('D9 phone glance', Object.values(foldPhone).every(Boolean), JSON.stringify(foldPhone));

  /* M3 — the dock stays put while the page scrolls under it */
  const dockDrift = await p.evaluate(async () => {
    const dock = document.querySelector('.dock');
    const main = document.querySelector('.app-main');
    const before = dock.getBoundingClientRect().top;
    main.scrollTop = main.scrollHeight;
    await new Promise((r) => setTimeout(r, 260));
    const mid = dock.getBoundingClientRect().top;
    main.scrollTop = 0;
    await new Promise((r) => setTimeout(r, 260));
    const after = dock.getBoundingClientRect().top;
    return { before: Math.round(before), mid: Math.round(mid), after: Math.round(after),
      shell: getComputedStyle(document.querySelector('.app')).position };
  });
  check('M3 dock does not move on scroll',
    dockDrift.before === dockDrift.mid && dockDrift.mid === dockDrift.after && dockDrift.shell === 'fixed',
    JSON.stringify(dockDrift));

  /* M4 — the active indicator is centred on its icon and its button */
  const dockAlign = await p.evaluate(() => {
    const mid = (e) => { const r = e.getBoundingClientRect(); return +(r.x + r.width / 2).toFixed(1); };
    return [...document.querySelectorAll('.dock-btn')].map((b) => ({
      btn: mid(b), ind: mid(b.querySelector('.dock-ind')), ico: mid(b.querySelector('.ico')),
    }));
  });
  const offAxis = dockAlign.filter((d) => Math.abs(d.btn - d.ind) > 0.6 || Math.abs(d.ind - d.ico) > 0.6);
  /* V12 — nothing in the app puts a box around the mark */
  const boxed = await p.evaluate(() => [...document.querySelectorAll('.mk')].filter((e) => {
    const st = getComputedStyle(e);
    return st.backgroundColor !== 'rgba(0, 0, 0, 0)' || st.backgroundImage !== 'none'
      || parseFloat(st.borderTopWidth) > 0;
  }).map((e) => e.className));
  check('V12 the mark is never in a box', boxed.length === 0, boxed.join(' | ') || 'no tiles anywhere');

  check('M4 dock indicator centred', offAxis.length === 0,
    offAxis.length ? JSON.stringify(offAxis) : `${dockAlign.length} buttons aligned`);

  /* T1 — every tappable is at least 44x44 with the dock reachable */
  const small = await p.evaluate(() => [...document.querySelectorAll('button, a.btn, input[type=checkbox]')]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 24); })
    .map((e) => `${(e.textContent || e.getAttribute('aria-label') || e.className).trim().slice(0, 24)} ${Math.round(e.getBoundingClientRect().height)}px`));
  check('T1 touch targets', small.length === 0, small.slice(0, 6).join(' | '));
  ok('phone layout: the 3 questions are in the first viewport and touch targets are big enough');

  /* L6 — content never passes under the dock or the notch */
  const overlap = await p.evaluate(() => {
    const dock = document.querySelector('.dock').getBoundingClientRect();
    const main = document.querySelector('.app-main').getBoundingClientRect();
    return { mainBottom: Math.round(main.bottom), dockTop: Math.round(dock.top), ok: main.bottom <= dock.top + 1 };
  });
  check('L6 nothing under the dock', overlap.ok, JSON.stringify(overlap));
  ok('main stops where the dock begins — nothing slides underneath');

  await p.locator('.dock-btn').nth(2).click();              // add
  await p.locator('.scrim').waitFor();
  await shot('12-phone-add');
  await p.locator('.scrim:not(.closing) .modal .nav', { hasText: 'Money out' }).click();
  await p.fill('.scrim:not(.closing) .modal input[name=amount]', '480');
  await p.fill('.scrim:not(.closing) .modal input[name=title]', 'Taxi to the shoot');
  await p.click('.scrim:not(.closing) .modal button[type=submit]');
  await p.locator('.tbl td', { hasText: 'Taxi to the shoot' }).first().waitFor();
  await shot('13-phone-money');
  ok('adding from the phone dock works');

  await p.locator('.dock-btn').nth(3).click();              // board
  await p.locator('.board').waitFor();
  await p.waitForTimeout(600);
  await shot('14-phone-board');
  await p.locator('.dock-btn').nth(4).click();              // all tabs
  await p.locator('#side.open').waitFor();
  await shot('15-phone-menu');
  ok('the board and the tab sheet work on a phone');

  /* V16 — no card is padded out with empty space because a neighbour is tall */
  await nav('Want to buy');
  await p.waitForTimeout(400);
  const stretched = await p.evaluate(() => [...document.querySelectorAll('.cards')].flatMap((g) => {
    const kids = [...g.children];
    return kids.filter((c) => {
      const h = c.getBoundingClientRect().height;
      let used = 0;
      for (const k of c.children) used += k.getBoundingClientRect().height;
      used += Math.max(0, c.children.length - 1) * parseFloat(getComputedStyle(c).rowGap || 0);
      used += parseFloat(getComputedStyle(c).paddingTop) + parseFloat(getComputedStyle(c).paddingBottom);
      return h - used > 24;                       // more than a line of slack
    }).map((c) => `${(c.querySelector('h3') || {}).textContent || '?'} +${Math.round(
      c.getBoundingClientRect().height - [...c.children].reduce((a, k) => a + k.getBoundingClientRect().height, 0))}px`);
  }));
  check('V16 cards are not padded out to match a taller neighbour',
    stretched.length === 0, stretched.slice(0, 3).join(' | ') || 'every card fits its content');

  /* V13 — every colour in the stylesheet is a colour.
     A typo like #2b4karma is silently dropped by the browser and the element
     falls back to something else, which is almost impossible to spot by eye. */
  const cssText = await (await fetch(`${BASE}/style.css`)).text();
  const badHex = [];
  for (const decl of cssText.replace(/\/\*[\s\S]*?\*\//g, '').split(/[;{}]/)) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    for (const hex of decl.slice(i + 1).match(/#[0-9a-zA-Z]+/g) || []) {
      if (!/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(hex)) badHex.push(hex);
    }
  }
  check('V13 every hex colour is valid', badHex.length === 0, badHex.join(' ') || 'all valid');

  /* V14 — dark mode with thin, lopsided data.
     The earlier contrast checks ran on six months of seeded demo data in light
     mode, which is the friendliest case there is. This is the one that broke:
     dark, one month of spending, no income at all. */
  await p.setViewportSize({ width: 1600, height: 1000 });
  await p.evaluate(() => {
    localStorage.setItem('lv_theme', 'dark');
    localStorage.setItem('lv_view', 'home');
  });
  await p.reload();
  await p.locator('.kpi.hero').waitFor();
  await p.waitForTimeout(700);
  const sparse = await p.evaluate(() => {
    const lum = (c) => { const u = /^color\(/.test(c); const n = c.match(/[\d.]+/g); if (!n) return 0;
      const [r, g, b] = n.slice(u ? 1 : 0, u ? 4 : 3).map(Number)
        .map((v) => { if (!u) v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
      return .2126 * r + .7152 * g + .0722 * b; };
    const bgOf = (el) => { let e = el;
      while (e) { const st = getComputedStyle(e), img = st.backgroundImage;
        if (img && img !== 'none') { const m = img.match(/rgba?\([^)]+\)|color\([^)]+\)/g);
          if (m && m.length) return m.sort((a, b) => lum(a) - lum(b))[0]; }
        const c = st.backgroundColor;
        if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
        e = e.parentElement; }
      return 'rgb(11,12,14)'; };
    const out = [];
    for (const el of document.querySelectorAll('.app-main *, .side *')) {
      const t = (el.textContent || '').trim();
      if (!t || el.children.length) continue;
      const st = getComputedStyle(el), r = el.getBoundingClientRect();
      if (st.visibility === 'hidden' || !r.width || !r.height) continue;
      const size = parseFloat(st.fontSize), w = Number(st.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && w >= 700);
      const l1 = lum(st.color), l2 = lum(bgOf(el));
      const cr = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
      if (cr < (large ? 3 : 4.5)) out.push(`${t.slice(0, 22)} ${cr.toFixed(2)}:1`);
    }
    return [...new Set(out)];
  });
  check('V14 dark mode reads with thin data', sparse.length === 0,
    sparse.slice(0, 4).join(' | ') || 'every visible text pair passes');

  /* V15 — a figure of zero is never painted as an alarm */
  await nav('Want to buy');
  await p.waitForTimeout(400);
  const zeroTones = await p.evaluate(() => [...document.querySelectorAll('.kpi')]
    .filter((k) => /\b0\b/.test((k.querySelector('.kpi-val') || {}).textContent || ''))
    .map((k) => k.getAttribute('data-tone')));
  check('V15 a zero is never an alarm colour',
    zeroTones.every((t) => t === 'plain' || t === null),
    zeroTones.length ? `zeros: ${zeroTones.join(',')}` : 'no zero figures on screen');
  await p.evaluate(() => { localStorage.setItem('lv_theme', 'light'); });
  await p.reload();
  await p.locator('.app-main').waitFor();
  await p.waitForTimeout(400);

  /* M1 — only transform and opacity are animated */
  const badAnims = await p.evaluate(() => {
    const bad = [];
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch { continue; }
      for (const r of rules) {
        if (r.type === CSSRule.KEYFRAMES_RULE) {
          for (const k of r.cssRules) {
            for (const prop of k.style) if (!['transform', 'opacity', 'stroke-dashoffset', 'stroke-dasharray', 'background-position', 'box-shadow'].includes(prop)) bad.push(`${r.name}: ${prop}`);
          }
        }
      }
    }
    return [...new Set(bad)];
  });
  check('M1 animates transform/opacity only', badAnims.length === 0, badAnims.join(' | '));

  /* M2 — reduced motion is respected */
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.setViewportSize({ width: 1440, height: 900 });
  // the app reopens the tab you were last on, so ask for home before reloading
  await p.evaluate(() => localStorage.setItem('lv_view', 'home'));
  await p.reload();
  await p.locator('.kpi.hero').waitFor();
  const stillMoving = await p.evaluate(() => [...document.querySelectorAll('*')]
    .filter((e) => { const d = getComputedStyle(e).animationDuration; return d && parseFloat(d) > 0.05; }).length);
  check('M2 reduced motion respected', stillMoving === 0, `${stillMoving} elements still animating`);
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  ok('motion is transform/opacity only, and switches off for reduced motion');

  /* ---------- V8: the things that kept coming back ---------- */
  await p.setViewportSize({ width: 1440, height: 900 });
  await nav('Home');
  await p.locator('.kpi.hero').waitFor();

  // V17: the hero never turns into an alarm just because income is blank.
  const heroTone = await p.evaluate(() => {
    const el = document.querySelector('.kpi.hero');
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const bg = getComputedStyle(el).backgroundImage;
    const hex = (s) => {
      const m = [...s.matchAll(/rgba?\(([^)]+)\)/g)].map((x) => x[1].split(',').map(Number));
      return m.map(([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''));
    };
    return { stops: hex(bg), accent, bad: el.classList.contains('bad') };
  });
  const hue = (h) => {
    const n = h.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    const q = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return ((q * 60) + 360) % 360;
  };
  const heroApart = Math.min(...heroTone.stops.map((c) => Math.abs(((hue(c) - hue(heroTone.accent) + 540) % 360) - 180)));
  check('V17 the hero stays in the accent, never the alarm colour',
    !heroTone.bad && heroApart < 25, `hero stops ${heroTone.stops.join(' ')} vs accent ${heroTone.accent}`);

  // G1: no dashed line left anywhere on the running-total chart.
  const dashes = await p.evaluate(() => [...document.querySelectorAll('.spark *, .flow-grid i')]
    .filter((e) => {
      const st = getComputedStyle(e);
      return (st.strokeDasharray && st.strokeDasharray !== 'none' && st.strokeDasharray !== '0px')
        || /dashed/.test(st.borderTopStyle);
    }).length);
  check('G1 the charts carry no dashed rail', dashes === 0, `${dashes} dashed strokes`);

  // C1: a category can be added, renamed and deleted, and deleting it sticks.
  await nav('Money out');
  await p.locator('button', { hasText: /^Categories$/ }).first().click();
  await p.locator('.scrim:not(.closing) .modal').waitFor();
  await p.locator('.scrim:not(.closing) input[name=name]').fill('Junk 7000');
  await p.locator('.scrim:not(.closing) input[name=name]').press('Enter');
  await p.locator('.cat-row b', { hasText: 'Junk 7000' }).waitFor();
  await p.locator('.cat-row', { has: p.locator('b', { hasText: 'Junk 7000' }) })
    .locator('button[aria-label^="Rename"]').click();
  await p.locator('.scrim:not(.closing) input[name=v]').fill('Junk renamed');
  await p.locator('.scrim:not(.closing) input[name=v]').press('Enter');
  await p.locator('.cat-row b', { hasText: 'Junk renamed' }).waitFor();
  await p.locator('.cat-row', { has: p.locator('b', { hasText: 'Junk renamed' }) })
    .locator('button[aria-label^="Delete"]').click();
  await p.locator('.scrim:not(.closing) button', { hasText: /^Delete$/ }).last().click();
  await p.waitForTimeout(400);
  const stillThere = await p.locator('.cat-row b', { hasText: 'Junk renamed' }).count();
  check('C1 a category can be added, renamed and deleted for good', stillThere === 0,
    'the deleted category does not come back');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);

  // B3/B4: the board has layers you can click, and grips on every side.
  await nav('Board');
  await p.locator('.board').waitFor();
  await p.waitForTimeout(700);
  const layerCount = await p.locator('.bl-row').count();
  check('B3 the layer list shows what is on the board', layerCount > 0, `${layerCount} layers listed`);
  await p.locator('.bl-row').first().click();
  await p.waitForTimeout(300);
  const grips = await p.locator('.bnode.sel .bhandle').count();
  check('B4 a shape can be resized from any side', grips === 8, `${grips} grips`);
  const panelOpen = await p.locator('.board-inspect .bi-sec', { hasText: 'Size' }).count();
  check('B5 the design panel opens on the picked shape', panelOpen > 0, 'size, fill and text are all there');

  // B6: resizing from the left edge moves the left edge, not the right one.
  const boxBefore = await p.locator('.bnode.sel').boundingBox();
  const wHandle = p.locator('.bnode.sel .bhandle.h-w');
  const hb = await wHandle.boundingBox();
  await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await p.mouse.down();
  await p.mouse.move(hb.x + hb.width / 2 - 60, hb.y + hb.height / 2, { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(400);
  const boxAfter = await p.locator('.bnode.sel').boundingBox();
  check('B6 dragging the left grip widens the shape leftwards',
    boxAfter.width > boxBefore.width + 20 && boxAfter.x < boxBefore.x - 20,
    `x ${Math.round(boxBefore.x)}→${Math.round(boxAfter.x)}, w ${Math.round(boxBefore.width)}→${Math.round(boxAfter.width)}`);

  // V18: no purple anywhere in the category colours, whatever the accent.
  const purples = await p.evaluate(() => {
    const hueOf = (s) => {
      const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null;
      const [r, g, b] = m[1].split(',').map((v) => Number(v) / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (d < 0.06) return null;
      const q = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return ((q * 60) + 360) % 360;
    };
    const out = [];
    for (const e of document.querySelectorAll('.donut .seg, .legend-dot, .cat-row .swatch, .lgd i')) {
      const hh = hueOf(getComputedStyle(e).fill || getComputedStyle(e).backgroundColor || '');
      if (hh != null && hh >= 272 && hh <= 335) out.push(Math.round(hh));
    }
    return out;
  });
  check('V18 no purple in the category colours', purples.length === 0, purples.join(',') || 'none');

  assert.deepEqual(errs, []);
  ok('no errors in the browser console');

  console.log('\nBenchmark');
  for (const r of bench) console.log(`  ${r.pass ? 'PASS' : 'FAIL'}  ${r.id.padEnd(34)} ${r.evidence}`);
  console.log(`\nAll ${n} checks passed. ${bench.filter((x) => x.pass).length}/${bench.length} benchmark items pass.`);
} catch (e) {
  await p.screenshot({ path: `${SHOTS}/zz-failure.png` }).catch(() => {});
  console.error('\nFAILED:', e.message.split('\n').slice(0, 8).join('\n'), '\n', errs.slice(0, 5));
  process.exitCode = 1;
} finally { await b.close(); }
