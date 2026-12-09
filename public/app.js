import {
  h, fill, $, $$, calm, icon, svgEl, logoMark, lvMark, accentMark, accentVars, catColors, ACCENTS, isPurple, contrast, oklch, smoothLine, BUILD,
  S, on, api, loadAll, sync, put, patch, setDeleted, flush, hasUnsaved, uploadFile, fileUrl, thumbUrl, isPicture,
  copyText, newId, todayStr, monthOf, shiftMonth, monthLabel, dayLabel, shortDate, timeLabel, nowTime,
  money, compact, fileSize, maxFileBytes, versionsOf, currentVersionLabel, nextVersionLabel, withNewVersion,
} from './core.js?v=8';
import { renderBoard, boardNodes } from './board.js?v=8';

/* ========================= tabs ========================= */
const BUILTIN = [
  { id: 'income',   name: 'Money in',   group: 'Money',          type: 'money',   icon: 'in',    tone: 'pos',    one: 'money in',  hint: 'Every payment you receive, with totals for each day and month.' },
  { id: 'expenses', group: 'Money', name: 'Money out',         type: 'money',   icon: 'out',   tone: 'neg',    one: 'money out', hint: 'Everything you spend, with totals for each day and month.' },
  { id: 'budget', group: 'Money',   name: 'Budget',            type: 'budget',  icon: 'pie',   tone: 'accent', one: 'budget',    hint: 'A monthly limit for each kind of spending, and what is left.' },
  { id: 'plans', group: 'Plan',    name: 'Want to buy',       type: 'plans',   icon: 'cart',  tone: 'warn',   one: 'thing to buy', hint: 'What you plan to buy, when, and what you get from it.' },
  { id: 'board', group: 'Plan',    name: 'Board',             type: 'board',   icon: 'board', tone: 'info',   one: 'board',     hint: 'A canvas for planning: notes, cards and arrows.' },
  { id: 'research', group: 'Library', name: 'Research & notes',  type: 'notes',   icon: 'note',  tone: 'info',   one: 'note',      hint: 'Ideas, research, links and anything worth remembering.' },
  { id: 'files', group: 'Library',    name: 'Pictures & files',  type: 'files',   icon: 'image', tone: 'accent', one: 'picture or file', hint: 'Receipts, screenshots and documents.' },
  { id: 'prompts', group: 'Library',  name: 'AI prompts',        type: 'prompts', icon: 'spark', tone: 'info',   one: 'AI prompt', hint: 'Reusable prompts with version history, and one link for an AI.' },
];
const TAB_KINDS = [
  { type: 'money', icon: 'receipt', title: 'Money table', text: 'Rows with a date and an amount, added up by day and month.' },
  { type: 'notes', icon: 'note',    title: 'Notes',       text: 'Text, links and pictures on cards.' },
  { type: 'files', icon: 'image',   title: 'Pictures',    text: 'A gallery you can drop files into.' },
  { type: 'board', icon: 'board',   title: 'Board',       text: 'A canvas for notes, cards and arrows.' },
];
const TAB_ICONS = ['folder', 'receipt', 'note', 'star', 'bulb', 'box', 'users', 'phone', 'tag', 'target',
  'calendar', 'chart', 'bank', 'book', 'gift', 'lock', 'wallet', 'image', 'board', 'layers'];
// built from the accent at paint time, so categories stay in the family
const CFG_ID = 'cfg_budgets_main';

/* ========================= data helpers ========================= */
function sections() {
  const custom = [...S.records.values()]
    .filter((r) => r.kind === 'section' && !r.deleted)
    .sort((a, b) => (a.data.order || 0) - (b.data.order || 0))
    .map((r) => ({ id: r.id, name: r.data.name || 'New tab', type: r.data.type || 'notes',
      icon: r.data.icon || 'folder', tone: 'plain', one: 'item', hint: '', custom: true }));
  return [...BUILTIN, ...custom];
}
const sectionById = (id) => sections().find((s) => s.id === id);
const live = (kind) => [...S.records.values()]
  .filter((r) => r.kind === kind && !r.deleted && !String(r.data.section || '').startsWith('_'));
// Colour says something is happening. A zero is not happening, so it stays grey
// — an "Overdue Rs 0" in alarm red tells the reader to panic about nothing.
const toneIf = (value, tone) => (Number(value) ? tone : 'plain');
const itemsOf = (id) => live('item').filter((r) => r.data.section === id);
const filesOf = (id) => live('file').filter((r) => r.data.section === id);
const cur = () => S.settings.currency || '';
const fmt = (v) => money(v, cur());
const sum = (list) => list.reduce((t, r) => t + (Number(r.data.amount) || 0), 0);
const stampOf = (r) => `${r.data.date || ''}T${r.data.time || '00:00'}|${r.data.createdAt || ''}`;
const byNewest = (a, b) => String(b.data.createdAt || '').localeCompare(String(a.data.createdAt || ''));
const byWhen = (a, b) => stampOf(b).localeCompare(stampOf(a));
const limits = () => {
  const r = S.records.get(CFG_ID);
  return (r && !r.deleted && r.data.limits) || {};
};
function setLimit(cat, amount) {
  const l = { ...limits() };
  if (amount == null) delete l[cat]; else l[cat] = amount;
  put({ id: CFG_ID, kind: 'item', data: { section: '_config', limits: l }, deleted: 0 });
}
/* ---------------------- categories, as a real list ----------------------
   They used to be free text on every row, which is how "7000" became a
   category nobody could get rid of: delete it anywhere and the next render
   read it straight back off the rows. The list is a record of its own now,
   so renaming and deleting mean something, and both rewrite every row that
   used the old name. */
const CATS_ID = 'cfg_categories_main';
function derivedCats() {
  const set = new Set();
  for (const r of S.records.values()) {
    if (r.kind !== 'item' || r.deleted || r.data.section === '_config') continue;
    const c = (r.data.category || '').trim();
    if (c) set.add(c);
  }
  Object.keys(limits()).forEach((c) => set.add(c));
  return [...set];
}
const sortCats = (l) => [...new Set(l.map((c) => String(c).trim()).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b));
function catalog() {
  const r = S.records.get(CATS_ID);
  const stored = r && !r.deleted && Array.isArray(r.data.cats) ? r.data.cats : null;
  // Until the list is touched for the first time it simply mirrors what the
  // rows already say, so nothing has to be set up before the app is useful.
  return sortCats(stored || derivedCats());
}
function noteCat(c) {
  const v = String(c || '').trim();
  if (!v) return;
  const l = catalog();
  if (!l.some((x) => x.toLowerCase() === v.toLowerCase())) setCatalog([...l, v]);
}
function setCatalog(list) {
  put({ id: CATS_ID, kind: 'item', data: { section: '_config', cats: sortCats(list) }, deleted: 0 });
}
function catCount(c) {
  let n = 0;
  for (const r of S.records.values()) {
    if (r.kind !== 'item' || r.deleted || r.data.section === '_config') continue;
    if ((r.data.category || '').trim() === c) n++;
  }
  return n;
}
function retagRows(from, to) {
  for (const r of [...S.records.values()]) {
    if (r.kind !== 'item' || r.deleted || r.data.section === '_config') continue;
    if ((r.data.category || '').trim() !== from) continue;
    put({ ...r, data: { ...r.data, category: to } });
  }
}
function renameCategory(from, to) {
  const clean = String(to).trim().slice(0, 40);
  if (!clean || clean === from) return;
  retagRows(from, clean);
  const lim = limits();
  if (from in lim) { const cap = lim[from]; setLimit(from, null); setLimit(clean, cap); }
  setCatalog(catalog().map((c) => (c === from ? clean : c)));
}
function deleteCategory(c, moveTo) {
  retagRows(c, moveTo || '');
  if (c in limits()) setLimit(c, null);
  setCatalog(catalog().filter((x) => x !== c));
}

function manageCats() {
  const draw = () => {
    const list = catalog();
    const add = h('form', { class: 'quick', style: { gridTemplateColumns: '1fr auto' }, onsubmit: (e) => {
      e.preventDefault();
      const v = add.name.value.trim().slice(0, 40);
      if (!v) return;
      if (list.some((c) => c.toLowerCase() === v.toLowerCase())) { toast('That category already exists'); return; }
      setCatalog([...list, v]); add.reset(); body(); toast(`Added ${v}`);
    } },
      h('input', { name: 'name', maxlength: '40', required: true, placeholder: 'New category, for example Software' }),
      h('button', { class: 'btn primary', type: 'submit' }, icon('plus', 16), h('span', {}, 'Add')));

    const row = (c) => {
      const used = catCount(c);
      const budgeted = c in limits();
      return h('div', { class: 'cat-row' },
        h('span', { class: 'swatch', style: { background: catColors(S.settings.accent || '#2d7ff9', isDark())[list.indexOf(c) % 6] } }),
        h('b', { class: 'grow clip' }, c),
        h('span', { class: 'muted small' }, used ? `${used} ${used === 1 ? 'row' : 'rows'}` : 'not used'),
        budgeted ? h('span', { class: 'pill', 'data-tone': 'plain' }, 'has a budget') : null,
        iconBtn('edit', `Rename ${c}`, async () => {
          const name = await askText('Rename category', `Everything tagged "${c}" moves to the new name.`, c);
          if (name) { renameCategory(c, name); body(); render(true); toast('Renamed'); }
        }),
        iconBtn('trash', `Delete ${c}`, async () => {
          const ok = await confirmBox(used
            ? `Delete "${c}"? The ${used} ${used === 1 ? 'row' : 'rows'} using it stay, but they lose this category.`
            : `Delete "${c}"?`, 'Delete');
          if (ok) { deleteCategory(c, ''); body(); render(true); toast('Deleted'); }
        }));
    };
    return h('div', { class: 'form' },
      h('p', { class: 'lead' }, 'These are the categories you can pick on a row or a budget. Deleting one clears it from the rows that used it.'),
      add,
      list.length
        ? h('div', { class: 'cat-list' }, list.map(row))
        : emptyState('pie', 'No categories yet', 'Add the first one above, or type one on any Money out row.'));
  };
  let host = null;
  const body = () => { if (host) fill(host, draw()); };
  host = h('div', {}, draw());
  openModal('Categories', host, { wide: true });
}

function askText(title, note, value = '') {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); close(); } };
    const form = h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); finish(form.v.value.trim()); } },
      note ? h('p', { class: 'lead' }, note) : null,
      h('input', { name: 'v', value, maxlength: '40', required: true, autofocus: true }),
      h('div', { class: 'actions' }, h('span', { class: 'grow' }),
        btn('', null, 'Cancel', () => finish(null)),
        h('button', { class: 'btn primary', type: 'submit' }, h('span', {}, 'Save'))));
    const close = openModal(title, form, { onClose: () => finish(null) });
  });
}

function spentByCategory(ym) {
  const m = new Map();
  for (const r of itemsOf('expenses')) {
    if (monthOf(r.data.date) !== ym) continue;
    const c = (r.data.category || '').trim() || 'No category';
    m.set(c, (m.get(c) || 0) + (Number(r.data.amount) || 0));
  }
  return m;
}
const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

/* ========================= view state ========================= */
const UI = {
  view: 'home', last: null, entering: false,
  month: monthOf(todayStr()), homeMonth: null, allMonths: false,
  sort: 'new', cat: '', q: '', back: 'home',
  selected: new Set(), modals: 0, pending: false, flash: null,
  me: localStorage.getItem('lv_name') || '',
};

/* ========================= theme + accent ========================= */
const isDark = () => document.documentElement.dataset.theme === 'dark';
function applyAppearance() {
  const root = document.documentElement;
  const pref = localStorage.getItem('lv_theme') || 'system';
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.density = localStorage.getItem('lv_density') || 'comfortable';
  const hex = S.settings.accent || '#2d7ff9';
  const vars = accentVars(hex, dark);
  root.setAttribute('style', vars);
  try { localStorage.setItem('lv_accentvars', vars); } catch { /* ignore */ }
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#0b0c0e' : '#f4f6f9';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if ((localStorage.getItem('lv_theme') || 'system') === 'system') { applyAppearance(); render(true); }
});

/* ========================= small building blocks ========================= */
const btn = (cls, ico, label, onclick, extra = {}) =>
  h('button', { type: 'button', class: 'btn ' + cls, onclick, ...extra }, ico && icon(ico, 16), label && h('span', {}, label));
const iconBtn = (ico, label, onclick, extra = {}) =>
  h('button', { type: 'button', class: 'iconbtn', 'aria-label': label, title: label, onclick, ...extra }, icon(ico, 18));

function toast(text, opts = {}) {
  const box = $('#toasts') || document.body.appendChild(h('div', { id: 'toasts', 'aria-live': 'polite' }));
  const t = h('div', { class: 'toast' + (opts.bad ? ' bad' : '') }, icon(opts.bad ? 'alert' : 'check', 16), h('span', {}, text));
  if (opts.undo) t.append(h('button', { onclick: () => { opts.undo(); t.remove(); } }, 'Undo'));
  box.append(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { t.classList.add('leaving'); setTimeout(() => t.remove(), 180); }, opts.undo ? 7000 : 3200);
}
function openModal(title, body, opts = {}) {
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    UI.modals--; document.removeEventListener('keydown', onKey);
    scrim.classList.add('closing');
    scrim.inert = true;                       // a closing dialog is no longer focusable or clickable
    scrim.setAttribute('aria-hidden', 'true');
    setTimeout(() => scrim.remove(), calm() ? 0 : 140);
    if (opts.onClose) opts.onClose();
    if (UI.pending && UI.modals === 0) render();
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && scrim === [...document.querySelectorAll('.scrim:not(.closing)')].pop()) { e.stopPropagation(); close(); }
  };
  const scrim = h('div', { class: 'scrim' + (opts.bare ? ' bare' : ''), onmousedown: (e) => { if (e.target === scrim) close(); } },
    h('div', { class: 'modal' + (opts.wide ? ' wide' : '') + (opts.bare ? ' bare' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      !opts.bare && h('div', { class: 'modal-h' }, h('h2', {}, title), iconBtn('x', 'Close', close)),
      body));
  document.body.append(scrim); UI.modals++;
  document.addEventListener('keydown', onKey);
  if (!opts.noFocus) {
    const first = scrim.querySelector('[autofocus], input:not([type=hidden]):not([type=file]), textarea, select');
    if (first) first.focus();
  }
  return close;
}
function confirmBox(text, okLabel = 'Yes', danger = true) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; resolve(v); close(); } };
    const close = openModal('Are you sure?', h('div', { class: 'form' },
      h('p', { class: 'lead' }, text),
      h('div', { class: 'actions' }, h('span', { class: 'grow' }),
        btn('', null, 'Cancel', () => finish(false)),
        btn(danger ? 'danger solid' : 'primary', null, okLabel, () => finish(true), { autofocus: true }))),
      { onClose: () => finish(false) });
  });
}
function errorText(e) {
  const map = {
    offline: 'No connection. Check it and try again.',
    wrong_password: 'That password is not right. Try again.',
    wrong_code: 'That setup code is not right.',
    recovery_failed: 'That did not match. Check you picked the right kind above, and that you pasted the whole thing.',
    weak_answer: 'Use an answer of at least 6 characters.',
    setup_code_missing: 'This site has no setup code yet. Ask whoever installed it.',
    weak_password: 'Use at least 10 characters.',
    already_set_up: 'A password already exists. Log in instead.',
    no_database: 'The database is not connected yet.',
    storage_failed: 'The file could not be stored. Try again.',
    record_too_large: 'That is too big to save. Shorten it and try again.',
  };
  if (e.code === 'too_many') return `Too many tries. Wait ${Math.ceil((e.body.retry || 60) / 60)} minutes.`;
  if (e.code === 'too_large') return `That file is too big. The limit is ${fileSize(e.body.limit || maxFileBytes())}.`;
  return map[e.code] || 'That did not work. Try again.';
}
function safeLink(url) {
  const u = String(url || '').trim();
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : 'https://' + u.replace(/^[a-z]+:\/*/i, '');
}
function inlineText(text) {
  const out = [];
  const re = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])|\*\*([^*]+)\*\*/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(h('a', { href: m[1], target: '_blank', rel: 'noopener noreferrer' }, m[1]));
    else out.push(h('strong', {}, m[2]));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
function rich(text) {
  const box = h('div', { class: 'col', style: { gap: '6px', maxWidth: '70ch' } });
  let ul = null;
  for (const line of String(text || '').split('\n')) {
    const bullet = /^\s*[-•*]\s+(.*)$/.exec(line);
    const head = /^#{1,3}\s+(.*)$/.exec(line);
    if (bullet) { if (!ul) { ul = h('ul', { style: { paddingLeft: '18px', listStyle: 'disc' } }); box.append(ul); } ul.append(h('li', {}, inlineText(bullet[1]))); continue; }
    ul = null;
    if (head) box.append(h('h3', {}, inlineText(head[1])));
    else if (line.trim()) box.append(h('p', {}, inlineText(line)));
    else box.append(h('div', { style: { height: '6px' } }));
  }
  return box;
}
function mark(text, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [String(text)];
  const esc = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return String(text).split(new RegExp(`(${esc})`, 'ig'))
    .map((p, i) => (i % 2 ? h('mark', { style: { background: 'var(--warn-weak)', color: 'var(--ink)', borderRadius: '3px' } }, p) : p));
}
const stampBy = () => (UI.me.trim() ? { by: UI.me.trim() } : {});
function countUp(el, value, format) {
  if (!UI.entering || calm() || !Math.abs(value)) { el.textContent = format(value); return el; }
  const t0 = performance.now(), dur = 620;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = format(k < 1 ? value * e : value);
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = format(0); requestAnimationFrame(step);
  return el;
}
const bigNum = (value, format, cls = '') => countUp(h('span', { class: cls }), value, format);

function emptyState(ico, title, text, label, onclick) {
  return h('div', { class: 'empty' },
    h('span', { class: 'empty-ico' }, icon(ico, 22)),
    h('h3', {}, title), text && h('p', {}, text),
    label && btn('primary', 'plus', label, onclick));
}
function meter(part, whole, extra = '') {
  const pct = whole > 0 ? (part / whole) * 100 : 0;
  const state = pct > 100 ? 'over' : pct >= 80 ? 'near' : '';
  return h('div', { class: `meter ${state} ${extra}`, role: 'progressbar',
    'aria-valuenow': Math.round(pct), 'aria-valuemin': '0', 'aria-valuemax': '100' },
    h('i', { style: { width: Math.min(100, pct) + '%' } }));
}
function deltaChip(now, before, goodWhenUp, label) {
  if (!before) return h('span', { class: 'delta flat' }, `no ${label} figure`);
  const pct = ((now - before) / before) * 100;
  const up = pct >= 0;
  const flat = Math.abs(pct) < 0.5;
  const tone = flat ? 'plain' : (up === goodWhenUp ? 'pos' : 'neg');
  return h('span', { class: 'delta' + (flat ? ' flat' : ''), 'data-tone': tone },
    !flat && icon(up ? 'up' : 'down', 12),
    flat ? 'about the same' : `${Math.abs(pct).toFixed(Math.abs(pct) < 10 ? 1 : 0)}%`);
}
function selectBox(id) {
  return h('input', { type: 'checkbox', 'aria-label': 'Select', checked: UI.selected.has(id),
    onclick: (e) => e.stopPropagation(),
    onchange: (e) => { e.target.checked ? UI.selected.add(id) : UI.selected.delete(id); render(true); } });
}

/* ========================= auth ========================= */
function authShell(...kids) { fill(document.body, h('div', { class: 'auth' }, h('div', { class: 'auth-wrap' }, kids)), h('div', { id: 'toasts' })); }
function lockup(appName) {
  // flat marks, no tile behind them — the same lockup every app in the group uses
  return h('div', { class: 'lockup' },
    h('span', { class: 'mk' }, lvMark(34, true)), h('span', {}, 'Level Up VFX'),
    h('span', { class: 'lnk' }, icon('link', 16)),
    h('span', { class: 'mk' }, accentMark(34)), h('span', {}, appName));
}
function passwordField(name, label, auto, extra) {
  const input = h('input', { type: 'password', name, required: true, autocomplete: auto,
    minlength: auto === 'current-password' ? null : 10, placeholder: auto === 'new-password' ? 'At least 10 characters' : 'Your team password' });
  const eye = h('button', { type: 'button', class: 'eye', 'aria-label': 'Show password', 'aria-pressed': 'false',
    onclick: () => {
      const on = input.type === 'password';
      input.type = on ? 'text' : 'password';
      eye.setAttribute('aria-pressed', String(on));
      eye.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
      fill(eye, icon(on ? 'eyeOff' : 'eye', 17));
    } }, icon('eye', 17));
  return h('div', { class: 'col', style: { gap: '5px' } },
    h('div', { class: 'lbl-row' }, h('span', {}, label), extra),
    h('div', { class: 'inputwrap' }, icon('lock', 17), input, eye));
}
function screenLogin(state) {
  const err = h('p', { class: 'field-err', role: 'alert', style: { textAlign: 'center' } });
  const form = h('form', { class: 'col', style: { gap: '14px' }, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const b = form.querySelector('button[type=submit]'); b.disabled = true;
    try { await api('POST', 'login', { password: form.password.value }); start(); }
    catch (ex) {
      err.textContent = errorText(ex); b.disabled = false;
      form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
      form.password.select();
    }
  } },
    passwordField('password', 'Password', 'current-password',
      h('button', { type: 'button', class: 'linkbtn', onclick: () => forgotHelp() }, 'Forgot password?')),
    err,
    h('button', { class: 'btn primary lg block', type: 'submit' }, h('span', {}, 'Log in'), icon('arrowR', 16)));
  authShell(
    lockup(state.siteName),
    h('div', { class: 'auth-card' },
      h('h1', {}, 'Connect to Level Up VFX'),
      h('p', { class: 'sub' }, 'To open ', h('b', {}, state.siteName), ', please log in:'),
      form),
    h('p', { class: 'auth-note' }, 'This place is private. One password is shared by the team — change it in settings when someone leaves.'));
  form.password.focus();
}
async function forgotHelp() {
  let st = { key: false, codes: 0, question: null, last: null };
  try { st = await api('GET', 'recovery-state'); } catch { /* show what we can */ }
  let last = null;
  try { last = st.last ? JSON.parse(st.last) : null; } catch { /* ignore */ }

  const ways = [];
  if (st.key) ways.push(['key', 'Owner key',
    'The RECOVERY_KEY (or SETUP_CODE) from your hosting settings. Whoever can open the Vercel dashboard can read it.']);
  if (st.codes) ways.push(['code', `One-time code (${st.codes} left)`,
    'One of the codes you saved when you set these up. Each one works once.']);
  if (st.question) ways.push(['answer', 'Security question', st.question]);

  if (!ways.length) {
    openModal('No way back in is set up', h('div', { class: 'form' },
      h('p', { class: 'lead' }, 'This site has no recovery set up yet, so the password cannot be reset from here.'),
      h('p', {}, 'Two ways out. Ask someone still logged in to open Settings → If you forget the password, '
        + 'and set up a key or codes. Or, if you run the deployment, add a RECOVERY_KEY to your hosting '
        + 'environment variables, redeploy, and come back to this screen.'),
      h('div', { class: 'actions' }, h('span', { class: 'grow' }), btn('primary', null, 'Close', () => close()))));
    return;
  }

  let how = ways[0][0];
  const err = h('p', { class: 'field-err', role: 'alert' });
  const hint = h('p', { class: 'hint' }, ways[0][2]);
  const picker = h('div', { class: 'segment' }, ways.map(([id, label, note]) =>
    h('button', { type: 'button', class: id === how ? 'on' : '', onclick: (e) => {
      how = id; hint.textContent = note;
      [...picker.children].forEach((c) => c.classList.toggle('on', c === e.currentTarget));
      form.value.focus();
    } }, label)));

  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    if (form.password.value !== form.again.value) { err.textContent = 'The two passwords are not the same.'; return; }
    const b = form.querySelector('button[type=submit]'); b.disabled = true;
    try {
      await api('POST', 'recover', { how, value: form.value.value, password: form.password.value });
      close(); toast('Password changed. Everyone else has been signed out.');
      start();
    } catch (ex) { err.textContent = errorText(ex); b.disabled = false; }
  } },
    ways.length > 1 ? picker : null,
    hint,
    h('label', { class: 'field' }, h('span', {}, 'Paste it here'),
      h('input', { name: 'value', required: true, autocomplete: 'off', autofocus: true })),
    passwordField('password', 'New password (10 or more characters)', 'new-password'),
    passwordField('again', 'New password once more', 'new-password'),
    h('p', { class: 'hint' }, 'Changing it this way signs everyone out, on every device.'),
    last && last.at ? h('p', { class: 'hint' },
      `Someone last reset the password this way on ${last.at.slice(0, 10)}.`) : null,
    err,
    h('div', { class: 'actions' }, h('span', { class: 'grow' }),
      btn('', null, 'Cancel', () => close()),
      h('button', { class: 'btn primary', type: 'submit' }, 'Set a new password')));

  openModal('Get back in', form);
  const close = () => $('.scrim')?.querySelector('.iconbtn')?.click();
}

// ---- If you forget the password ------------------------------------------
// Set up while you are still signed in. Each way works on its own, so losing
// one does not lock the team out.
function recoveryCard() {
  const row = (title, text, ...controls) => h('div', { class: 'setrow' },
    h('div', { class: 'settext' }, h('b', {}, title), text && h('small', {}, text)),
    h('div', { class: 'setctl' }, controls));
  const body = h('div', {});
  const paint = async () => {
    let st = { key: false, codes: 0, question: null };
    try { st = await api('GET', 'recovery-state'); } catch { /* offline */ }
    const dot = (on) => h('span', { class: 'rdot' + (on ? ' on' : '') });

    const codesBtn = btn('', 'key', st.codes ? 'Make new codes' : 'Make 10 codes', async () => {
      if (st.codes && !(await confirmBox(
        'Making new codes cancels the ones you already have. Carry on?', 'Make new codes', false))) return;
      const { codes } = await api('POST', 'recovery-codes');
      showCodes(codes);
      paint();
    });

    const qBtn = btn('', 'help', st.question ? 'Change question' : 'Set a question', () => askQuestion(paint));

    fill(body,
      row('Owner key', st.key
        ? 'Set. It is the RECOVERY_KEY (or SETUP_CODE) in your hosting settings — read it there any time.'
        : 'Not set. Add RECOVERY_KEY to your hosting environment variables and redeploy. This is the one that cannot be lost as long as you can open your hosting dashboard.',
        dot(st.key)),
      row('One-time codes', st.codes
        ? `${st.codes} left. Each works once to set a new password, then it is gone.`
        : 'None yet. Ten codes, shown once, to keep somewhere away from this site.',
        dot(st.codes > 0), codesBtn),
      row('Security question', st.question
        ? `Set: "${st.question}"`
        : 'Optional, and the weakest of the three — an answer someone could guess or look up is as good as the password. Use a long phrase only you know.',
        dot(!!st.question), qBtn,
        st.question ? btn('', 'trash', 'Remove', async () => {
          if (!(await confirmBox('Remove the security question?', 'Remove', true))) return;
          await api('POST', 'recovery-question', { question: '', answer: '' });
          toast('Question removed'); paint();
        }) : null));
  };
  paint();
  return h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'If you forget the password')),
    h('p', { class: 'hint', style: { padding: '0 var(--pad-card) 4px' } },
      'Any one of these sets a new password from the login screen. Set up more than one — '
      + 'each works on its own, so losing one does not lock the team out.'),
    body);
}

function showCodes(codes) {
  const text = codes.join('\n');
  openModal('Your ten codes', h('div', { class: 'form' },
    h('p', { class: 'lead' }, 'This is the only time these are shown. Save them somewhere that is not this site.'),
    h('pre', { class: 'codes' }, text),
    h('div', { class: 'actions' },
      btn('', 'copy', 'Copy', () => { navigator.clipboard?.writeText(text); toast('Copied'); }),
      btn('', 'download', 'Download', () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([
          `Expense Tracker recovery codes\nMade ${new Date().toLocaleString()}\n\n${text}\n\n`
          + 'Each code works once, on the login screen, under "Forgot password?".\n'],
          { type: 'text/plain' })), download: 'expense-tracker-recovery-codes.txt' });
        document.body.append(a); a.click(); a.remove();
      }),
      h('span', { class: 'grow' }),
      btn('primary', null, 'I have saved them', () => $('.scrim')?.querySelector('.iconbtn')?.click()))));
}

function askQuestion(done) {
  const err = h('p', { class: 'field-err', role: 'alert' });
  const form = h('form', { class: 'form', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    try {
      await api('POST', 'recovery-question', { question: form.q.value, answer: form.a.value });
      $('.scrim')?.querySelector('.iconbtn')?.click();
      toast('Question saved'); done();
    } catch (ex) { err.textContent = errorText(ex); }
  } },
    h('label', { class: 'field' }, h('span', {}, 'The question'),
      h('input', { name: 'q', required: true, maxlength: '140',
        placeholder: 'What did we call the first project we shipped together?' })),
    h('label', { class: 'field' }, h('span', {}, 'The answer (6 characters or more)'),
      h('input', { name: 'a', required: true, autocomplete: 'off',
        placeholder: 'Capitals and spaces do not matter' })),
    h('p', { class: 'hint' }, 'Pick something that is not on anyone\u2019s social media and not guessable in '
      + 'twenty tries. A short phrase beats a single word.'),
    err,
    h('div', { class: 'actions' }, h('span', { class: 'grow' }),
      btn('', null, 'Cancel', () => $('.scrim')?.querySelector('.iconbtn')?.click()),
      h('button', { class: 'btn primary', type: 'submit' }, 'Save')));
  openModal('Security question', form);
}

function screenSetup() {
  const code = (location.hash.match(/setup=([^&]+)/) || [])[1] || '';
  const err = h('p', { class: 'field-err', role: 'alert', style: { textAlign: 'center' } });
  const form = h('form', { class: 'col', style: { gap: '14px' }, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    if (form.password.value !== form.again.value) { err.textContent = 'The two passwords are not the same.'; return; }
    try {
      await api('POST', 'setup', { code: form.code.value, password: form.password.value });
      if (form.me.value.trim()) { UI.me = form.me.value.trim(); localStorage.setItem('lv_name', UI.me); }
      history.replaceState(null, '', location.pathname);
      start();
    } catch (ex) { err.textContent = errorText(ex); }
  } },
    h('label', { class: 'field' }, h('span', {}, 'Setup code'),
      h('input', { name: 'code', required: true, value: decodeURIComponent(code), autocomplete: 'off', placeholder: 'From your hosting settings' })),
    passwordField('password', 'Choose a team password', 'new-password'),
    passwordField('again', 'Type it once more', 'new-password'),
    h('label', { class: 'field' }, h('span', {}, 'Your name'),
      h('input', { name: 'me', maxlength: '30', autocomplete: 'name', placeholder: 'Shown next to what you add' })),
    err,
    h('button', { class: 'btn primary lg block', type: 'submit' }, h('span', {}, 'Create password and open'), icon('arrowR', 16)));
  authShell(lockup('Expense Tracker'),
    h('div', { class: 'auth-card' },
      h('h1', {}, 'Set up this app'),
      h('p', { class: 'sub' }, 'Pick a password only your team knows. A few words in a row are strong and easy to remember.'),
      form));
}
function screenProblem(title, text) {
  authShell(lockup('Expense Tracker'),
    h('div', { class: 'auth-card' },
      h('span', { class: 'empty-ico', style: { margin: '0 auto' } }, icon('alert', 22)),
      h('h1', {}, title), h('p', { class: 'sub' }, text),
      btn('primary lg block', 'refresh', 'Try again', () => location.reload())));
}
async function boot() {
  let state;
  try { state = await api('GET', 'state'); }
  catch (e) {
    hideSplash();
    if (e.code === 'no_database') return screenProblem('Almost ready', 'The site is online but its database is not connected yet. Once it is, this page will work.');
    return screenProblem('Cannot reach the site', 'Check your connection and try again.');
  }
  document.title = state.siteName;
  hideSplash();
  if (state.needsSetup) return screenSetup();
  if (!state.authed) return screenLogin(state);
  start();
}
function hideSplash() { const s = $('#splash'); if (s) { s.hidden = true; setTimeout(() => s.remove(), 300); } }

/* ========================= shell ========================= */
const clockText = () => {
  const d = new Date();
  return `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
async function start() {
  boardCache.clear();
  try { await loadAll(); }
  catch (e) { hideSplash(); if (e.status === 401) return boot(); return screenProblem('Cannot load your things', 'Try again in a moment.'); }
  applyAppearance();
  document.title = S.settings.siteName;
  hideSplash();

  const search = h('input', { id: 'search', type: 'search', placeholder: 'Search everything', 'aria-label': 'Search everything', autocomplete: 'off',
    oninput: () => {
      UI.q = search.value;
      if (UI.q.trim()) { if (UI.view !== 'search') UI.back = UI.view; UI.view = 'search'; }
      else UI.view = UI.back || 'home';
      render(true);
    } });
  fill(document.body,
    h('div', { class: 'app', id: 'app' },
      h('aside', { class: 'side', id: 'side' }),
      h('header', { class: 'topbar' },
        h('div', { class: 'brand-sm' },
          h('button', { class: 'iconbtn', 'aria-label': 'All tabs', onclick: () => openNavSheet() }, icon('menu', 19))),
        h('div', { class: 'search' }, icon('search', 16), search, h('kbd', {}, 'Ctrl K')),
        h('div', { class: 'topbar-end' },
          h('span', { class: 'clock', id: 'clock' }, icon('clock', 14), h('span', {}, clockText())),
          h('span', { class: 'savestate', id: 'savestate' }),
          btn('primary', 'plus', 'Add', () => addPicker(), { class: 'btn primary addbtn' }))),
      h('main', { class: 'app-main', id: 'main' }),
      h('nav', { class: 'dock', id: 'dock' })),
    h('div', { id: 'toasts', 'aria-live': 'polite' }));
  showStatus(S.saveState);
  const lastView = localStorage.getItem('lv_view');           // come back to the tab you left
  if (lastView && (sectionById(lastView) || ['home', 'trash', 'settings'].includes(lastView))) UI.view = lastView;
  render();
  if (!localStorage.getItem('lv_name')) askName();
}
setInterval(() => { const c = $('#clock span'); if (c) c.textContent = clockText(); }, 20000);

function go(view) {
  UI.view = view; UI.selected.clear(); UI.cat = ''; UI.q = '';
  try { localStorage.setItem('lv_view', view); } catch { /* storage blocked */ }
  const s = $('#search'); if (s) s.value = '';
  $('#side')?.classList.remove('open');
  render(true);
  $('#main')?.scrollTo({ top: 0 });
}
function navCount(s) {
  if (s.type === 'files') return filesOf(s.id).length;
  if (s.type === 'budget') return Object.keys(limits()).length;
  if (s.type === 'board') return boardNodes(s.id).filter((n) => n.data.type !== 'edge').length;
  return itemsOf(s.id).length;
}
function navBtn(id, ico, label, count) {
  return h('button', { class: 'nav' + (UI.view === id ? ' on' : ''), 'aria-current': UI.view === id ? 'page' : null,
    onclick: () => go(id) }, icon(ico, 18), h('span', { class: 'grow clip' }, label),
    count != null && count > 0 && h('span', { class: 'count' }, count));
}
const NAV_GROUPS = [
  { name: 'Money', hint: 'What came in and what went out' },
  { name: 'Plan', hint: 'What is coming and what you are working out' },
  { name: 'Library', hint: 'Things you keep and reuse' },
];
function navList() {
  const all = sections();
  const yours = all.filter((s) => s.custom);
  return [
    navBtn('home', 'home', 'Home'),
    NAV_GROUPS.map(({ name, hint }) => {
      const inGroup = all.filter((s) => s.group === name);
      if (!inGroup.length) return null;
      return [h('div', { class: 'navgroup', title: hint }, name),
        inGroup.map((s) => navBtn(s.id, s.icon, s.name, navCount(s)))];
    }),
    yours.length ? [h('div', { class: 'navgroup' }, 'Your tabs'),
      yours.map((s) => navBtn(s.id, s.icon, s.name, navCount(s)))] : null,
    h('button', { class: 'nav nav-add', onclick: () => newTabDialog() },
      icon('plus', 18), h('span', { class: 'grow' }, 'Add a tab')),
    h('div', { class: 'nav-sp' }),
    navBtn('trash', 'trash', 'Trash'),
    navBtn('settings', 'sliders', 'Settings'),
  ];
}
function renderNav() {
  fill($('#side'),
    h('div', { class: 'brand' },
      h('span', { class: 'mk' }, accentMark(26, UI.firstPaint !== false)),
      h('span', {}, S.settings.siteName)),
    navList());
  UI.firstPaint = false;
  const dockItems = [
    { id: 'home', icon: 'home', label: 'Home' },
    { id: 'expenses', icon: 'out', label: 'Money out' },
    { id: '__add', icon: 'plus', label: 'Add' },
    { id: 'board', icon: 'board', label: 'Board' },
    { id: '__more', icon: 'menu', label: 'All tabs' },
  ];
  const dock = $('#dock');
  const inner = h('div', { class: 'dock-inner' });
  dockItems.forEach((d) => {
    const on = UI.view === d.id;
    inner.append(h('button', { class: 'dock-btn' + (on ? ' on' : ''), 'aria-label': d.label,
      'aria-current': on ? 'page' : null,
      onclick: () => { d.id === '__add' ? addPicker() : d.id === '__more' ? openNavSheet() : go(d.id); } },
      h('span', { class: 'dock-ind' }, icon(d.icon, d.id === '__add' ? 21 : 19)),
      h('small', {}, d.label)));
  });
  fill(dock, inner);
}
function openNavSheet() {
  const side = $('#side');
  if (window.innerWidth >= 1024) { side.classList.remove('open'); return; }
  fill(side, h('div', { class: 'brand' }, h('span', { class: 'mk' }, accentMark(26)),
    h('span', {}, S.settings.siteName), iconBtn('x', 'Close', () => side.classList.remove('open'))), navList());
  side.classList.add('open');
}
function showStatus(s) {
  const el = $('#savestate'); if (!el) return;
  el.className = 'savestate ' + s;
  fill(el, h('i'), h('span', {}, s === 'saving' ? 'Saving' : s === 'failed' ? 'Not saved — retrying' : 'Saved'));
}
on('status', showStatus);
on('change', () => render());
on('signedOut', () => { toast('You were logged out. Log in again.', { bad: true }); setTimeout(boot, 800); });
on('conflict', (list) => toast(list.length
  ? 'A teammate changed the same thing. You are seeing the newest version.'
  : 'One change could not be saved.', { bad: true }));
window.addEventListener('beforeunload', (e) => { if (hasUnsaved()) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('focus', () => { flush(); sync(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
setInterval(() => { if (!document.hidden) sync(); }, 60000);
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search')?.focus(); }
});

function render(force) {
  const main = $('#main'); if (!main) return;
  const typing = main.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName || '');
  const inBoard = main.querySelector('.board')?.contains(document.activeElement);
  if (!force && (UI.modals > 0 || typing || inBoard)) { UI.pending = true; return; }
  UI.pending = false;
  const y = main.scrollTop;
  let sec = sectionById(UI.view);
  if (!sec && !['home', 'search', 'trash', 'settings'].includes(UI.view)) UI.view = 'home';
  UI.entering = UI.last !== UI.view; UI.last = UI.view;
  renderNav();
  sec = sectionById(UI.view);
  let view;
  if (UI.view === 'home') view = viewHome();
  else if (UI.view === 'search') view = viewSearch();
  else if (UI.view === 'trash') view = viewTrash();
  else if (UI.view === 'settings') view = viewSettings();
  else if (sec.type === 'money') view = viewMoney(sec);
  else if (sec.type === 'budget') view = viewBudget(sec);
  else if (sec.type === 'plans') view = viewPlans(sec);
  else if (sec.type === 'notes') view = viewNotes(sec);
  else if (sec.type === 'prompts') view = viewPrompts(sec);
  else if (sec.type === 'board') view = viewBoard(sec);
  else view = viewFiles(sec);
  if (UI.entering && !calm() && UI.view !== 'search') view.classList.add('enter');
  fill(main, view, bulkBar());
  if (!UI.entering) main.scrollTop = y;
  UI.entering = false; UI.flash = null;
}

function pageHead(sec, ...right) {
  return h('div', { class: 'phead' },
    h('div', { class: 'phead-t' },
      h('div', { class: 'col' },
        h('h1', {}, icon(sec.icon, 20), sec.name),
        sec.hint && h('p', { class: 'phead-sub' }, sec.hint))),
    h('div', { class: 'phead-a' }, right.filter(Boolean)));
}
function monthNav(value, onChange, { max, allowAll } = {}) {
  return h('div', { class: 'monthnav' },
    h('button', { class: 'iconbtn', 'aria-label': 'Previous month', onclick: () => onChange(shiftMonth(value, -1)) }, icon('chevL', 16)),
    h('b', {}, icon('calendar', 14), monthLabel(value)),
    h('button', { class: 'iconbtn', 'aria-label': 'Next month', disabled: max ? value >= max : false,
      onclick: () => onChange(shiftMonth(value, 1)) }, icon('chevR', 16)));
}
function bulkBar() {
  const n = UI.selected.size;
  if (!n) return null;
  const ids = [...UI.selected];
  return h('div', { class: 'bulk' },
    h('strong', {}, `${n} selected`),
    btn('', 'move', 'Move', () => moveDialog(ids)),
    btn('danger', 'trash', 'Delete', () => { trashItems(ids); UI.selected.clear(); render(true); }),
    btn('', null, 'Cancel', () => { UI.selected.clear(); render(true); }));
}
function catChips(list) {
  const cats = [...new Set(list.map((r) => (r.data.category || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (!cats.length) return null;
  if (UI.cat && !cats.includes(UI.cat)) UI.cat = '';
  return h('div', { class: 'chips scroll' },
    h('button', { class: 'chip' + (UI.cat ? '' : ' on'), onclick: () => { UI.cat = ''; render(true); } }, 'All'),
    cats.map((c) => h('button', { class: 'chip' + (UI.cat === c ? ' on' : ''), onclick: () => { UI.cat = c; render(true); } }, c)));
}

/* ========================= delete / move ========================= */
function trashItems(ids) {
  const done = [];
  for (const id of ids) {
    const r = S.records.get(id); if (!r || r.deleted) continue;
    setDeleted(id, 1); done.push(id);
    if (r.kind === 'item') for (const fid of r.data.files || []) {
      const f = S.records.get(fid);
      if (f && !f.deleted && !f.data.section) { put({ ...f, data: { ...f.data, trashedWith: id }, deleted: 1 }); done.push(fid); }
    }
  }
  if (!done.length) return;
  render(true);
  toast(ids.length === 1 ? 'Moved to trash' : `${ids.length} moved to trash`,
    { undo: () => { done.forEach((id) => setDeleted(id, 0)); render(true); } });
}
function moveDialog(ids) {
  const recs = ids.map((id) => S.records.get(id)).filter(Boolean);
  if (!recs.length) return;
  const isFile = recs[0].kind === 'file';
  const from = recs[0].data.section;
  const targets = sections().filter((s) =>
    (isFile ? s.type === 'files' : !['files', 'budget', 'board'].includes(s.type)) && s.id !== from);
  const close = openModal(recs.length === 1 ? 'Move to another tab' : `Move ${recs.length} things`,
    h('div', { class: 'form' },
      targets.length
        ? h('p', { class: 'hint' }, 'Nothing is lost when you move something.')
        : h('p', { class: 'hint' }, 'There is no other tab of this kind yet. Add one from the sidebar.'),
      h('div', { class: 'col', style: { gap: '6px' } }, targets.map((s) =>
        h('button', { class: 'nav', onclick: () => {
          recs.forEach((r) => {
            const changes = { section: s.id };
            if (s.type === 'money' && !r.data.date) changes.date = todayStr();
            patch(r.id, changes);
          });
          UI.selected.clear(); close(); render(true);
          toast(`Moved to ${s.name}`, { undo: () => { recs.forEach((r) => patch(r.id, { section: r.data.section })); render(true); } });
        } }, icon(s.icon, 18), h('span', { class: 'grow' }, s.name))))), { noFocus: true });
}

/* ========================= add ========================= */
function addPicker() {
  const close = openModal('What do you want to add?', h('div', { class: 'form' },
    h('div', { class: 'col', style: { gap: '6px' } }, sections().filter((s) => s.type !== 'budget').map((s) =>
      h('button', { class: 'nav', onclick: () => { close(); addTo(s); } },
        icon(s.icon, 18),
        h('span', { class: 'grow col', style: { alignItems: 'flex-start' } },
          h('b', {}, s.custom ? s.name : s.one[0].toUpperCase() + s.one.slice(1)),
          !s.custom && h('small', { class: 'faint' }, `goes to ${s.name}`)),
        icon('chevR', 15))))), { noFocus: true });
}
function addTo(sec) {
  if (sec.type === 'files') { if (UI.view !== sec.id) go(sec.id); pickFiles(sec.id); }
  else if (sec.type === 'board') go(sec.id);
  else itemForm(sec);
}

/* ========================= attachments ========================= */
function attachments(ids) {
  const box = h('div', { class: 'attach' });
  const draw = () => fill(box,
    ids.map((id) => S.records.get(id)).filter(Boolean).map((f) =>
      h('div', { class: 'attach-item' },
        isPicture(f) ? h('img', { src: thumbUrl(f), alt: f.data.name, onclick: () => lightbox(f, []) })
                     : h('a', { class: 'filechip', href: fileUrl(f, 1) }, icon('file', 15), h('span', { class: 'clip' }, f.data.name)),
        h('button', { type: 'button', class: 'x', 'aria-label': 'Remove', onclick: () => { ids.splice(ids.indexOf(f.id), 1); draw(); } }, icon('x', 11)))),
    h('label', { class: 'attach-add' }, icon('clip', 16), 'Add a picture or file',
      h('input', { type: 'file', multiple: true, hidden: true, onchange: (e) => add([...e.target.files]) })));
  const add = async (files) => {
    for (const f of files) {
      try { const rec = await uploadFile(f, { section: '', ...stampBy() }); ids.push(rec.id); draw(); }
      catch (e) { toast(errorText(e), { bad: true }); }
    }
  };
  box.addFiles = add;
  draw();
  return box;
}

/* ========================= the add / edit form ========================= */
function itemForm(sec, rec) {
  const d = rec ? { ...rec.data } : { section: sec.id };
  const files = [...(d.files || [])];
  const type = sec.type;
  const f = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
  const known = catalog();
  const cats = h('datalist', { id: 'catlist' }, known.map((c) => h('option', { value: c })));
  const catField = () => f('Category', h('input', { name: 'category', value: d.category || '', list: 'catlist',
    maxlength: '40', placeholder: type === 'money' ? 'Rent, Tools, Client work' : 'Marketing, Ideas' }));
  const att = attachments(files);
  let fields, versionBox = null;

  if (type === 'money') {
    fields = [
      f(`How much${cur() ? ' (' + cur() + ')' : ''}`, h('input', { name: 'amount', type: 'number', step: 'any', min: '0',
        required: true, inputmode: 'decimal', value: d.amount ?? '', placeholder: '0',
        style: { fontSize: '24px', fontWeight: '650', height: '52px' } })),
      f('What was it?', h('input', { name: 'title', required: true, maxlength: '140', value: d.title || '',
        placeholder: sec.id === 'income' ? 'Payment from a client' : 'Internet bill' })),
      h('div', { class: 'grid2' },
        f('Date', h('input', { name: 'date', type: 'date', required: true, value: d.date || todayStr() })),
        f('Time', h('input', { name: 'time', type: 'time', value: d.time ?? (rec ? '' : nowTime()) }))),
      h('details', { class: 'more', open: Boolean(d.category || d.note || files.length) },
        h('summary', {}, 'More details'), catField(),
        f('Note', h('textarea', { name: 'note', rows: '2', value: d.note || '' })), att),
    ];
  } else if (type === 'plans') {
    fields = [
      f('What do you want to buy?', h('input', { name: 'title', required: true, maxlength: '140', value: d.title || '' })),
      h('div', { class: 'grid2' },
        f(`Price${cur() ? ' (' + cur() + ')' : ''}`, h('input', { name: 'amount', type: 'number', step: 'any', min: '0', inputmode: 'decimal', value: d.amount ?? '' })),
        f('When do you plan to buy it?', h('input', { name: 'month', type: 'month', value: d.month || monthOf(todayStr()) }))),
      f('What do you get from it?', h('textarea', { name: 'benefit', rows: '2', value: d.benefit || '',
        placeholder: 'Free delivery, 2 extra seats, saves 3 hours a week' })),
      h('details', { class: 'more', open: Boolean(d.link || d.note || d.category || files.length) },
        h('summary', {}, 'More details'),
        f('Link', h('input', { name: 'link', value: d.link || '', placeholder: 'https://', inputmode: 'url' })),
        catField(), f('Note', h('textarea', { name: 'note', rows: '2', value: d.note || '' })), att),
    ];
  } else if (type === 'prompts') {
    const curLabel = currentVersionLabel(rec);
    const suggested = rec ? nextVersionLabel(rec) : 'v1';
    const asNew = h('input', { type: 'checkbox', name: 'asnew', checked: Boolean(rec) });
    const vName = h('input', { name: 'version', maxlength: '24', value: rec ? suggested : 'v1', placeholder: 'v2' });
    const sync = () => { vName.disabled = rec ? !asNew.checked : false; if (!asNew.checked && rec) vName.value = curLabel; else if (rec) vName.value = suggested; };
    asNew.addEventListener('change', sync);
    fields = [
      f('Name of the prompt', h('input', { name: 'title', required: true, maxlength: '140', value: d.title || '',
        placeholder: 'Write a friendly follow-up email' })),
      h('div', { class: 'grid2' },
        catField(),
        f('When to use it', h('input', { name: 'note', maxlength: '200', value: d.note || '', placeholder: 'First contact with a new client' }))),
      f('The prompt', h('textarea', { name: 'body', rows: '11', required: true, class: 'mono', value: d.body || '',
        placeholder: 'Paste or type the prompt here.\nWrite {{topic}} where you want a blank to fill in each time.' })),
      rec
        ? h('div', { class: 'col', style: { gap: '8px' } },
            h('label', { class: 'row', style: { gap: '9px' } }, asNew,
              h('span', { class: 'col' }, h('b', { style: { fontSize: '13.5px' } }, 'Save this as a new version'),
                h('small', { class: 'faint' }, `Keeps ${curLabel || 'the current text'} in the history so you can go back to it.`))),
            h('div', { class: 'grid2' }, f('Version name', vName), h('div')))
        : h('div', { class: 'grid2' }, f('Version name', vName), h('div')),
    ];
    if (rec) { sync(); }
    versionBox = () => ({ asnew: asNew.checked, label: vName.value });
  } else {
    fields = [
      f('Title', h('input', { name: 'title', required: true, maxlength: '140', value: d.title || '' })),
      f('Write anything', h('textarea', { name: 'body', rows: '10', value: d.body || '',
        placeholder: 'Text, links, lists. Start a line with - to make a list.' })),
      catField(), att,
    ];
  }

  const form = h('form', { class: 'form', onsubmit: (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form).entries());
    let data = { ...d, ...v, files };
    delete data.asnew;
    for (const k of ['title', 'category', 'note', 'link', 'version']) if (typeof data[k] === 'string') data[k] = data[k].trim();
    if ('amount' in v) data.amount = v.amount === '' ? null : Math.round(Number(v.amount) * 100) / 100;
    if (data.link) data.link = safeLink(data.link);
    if (type === 'prompts' && rec) {
      const vb = versionBox();
      if (vb.asnew && (v.body || '') !== (d.body || '')) data = withNewVersion(rec, { label: vb.label || nextVersionLabel(rec), body: v.body, note: data.note });
      else data.version = (vb.label || currentVersionLabel(rec)).trim();
      data.title = v.title.trim(); data.category = (v.category || '').trim(); data.files = files;
      noteCat(data.category);
    }
    if (!rec) {
      data.createdAt = new Date().toISOString();
      Object.assign(data, stampBy());
      if (type === 'plans') data.status = 'want';
      if (type === 'prompts') { data.version = (v.version || 'v1').trim(); data.versionAt = data.createdAt; data.versions = []; }
    }
    const saved = put({ id: rec ? rec.id : newId('itm'), kind: 'item', data, deleted: 0 });
    if (type === 'money' && data.date) UI.month = monthOf(data.date);
    UI.flash = saved.id;
    close();
    if (UI.view !== sec.id && UI.view !== 'search') UI.view = sec.id;
    render(true);
    toast(rec ? 'Changes saved' : `Saved to ${sec.name}`);
  } },
    cats, fields,
    h('div', { class: 'actions' },
      rec && btn('danger quiet', 'trash', 'Delete', () => { close(); trashItems([rec.id]); }),
      rec && type !== 'prompts' && btn('quiet', 'move', 'Move', () => { close(); moveDialog([rec.id]); }),
      h('span', { class: 'grow' }),
      btn('', null, 'Cancel', () => close()),
      h('button', { type: 'submit', class: 'btn primary' }, icon('check', 16), h('span', {}, rec ? 'Save changes' : 'Save'))));

  form.addEventListener('paste', (e) => {
    const imgs = [...(e.clipboardData?.files || [])];
    if (imgs.length && type !== 'prompts') {
      e.preventDefault(); e.stopPropagation();
      form.querySelector('details.more')?.setAttribute('open', '');
      att.addFiles(imgs);
    }
  });
  const close = openModal(rec ? `Edit ${sec.custom ? 'item' : sec.one}` : `Add ${sec.custom ? 'to ' + sec.name : sec.one}`,
    form, { wide: type === 'notes' || type === 'prompts' });
}
function openRecord(rec) {
  if (rec.kind === 'file') return lightbox(rec, []);
  const sec = sectionById(rec.data.section) || BUILTIN[5];
  if (sec.type === 'notes') return noteReader(rec, sec);
  if (sec.type === 'prompts') return promptReader(rec, sec);
  itemForm(sec, rec);
}

/* ========================= HOME ========================= */
function needsYou(ym) {
  const out = [];
  const lim = limits(), spent = spentByCategory(ym);
  for (const [c, cap] of Object.entries(lim)) {
    const used = spent.get(c) || 0;
    if (used > cap) out.push({ tone: 'neg', icon: 'alert', title: `${c} is over budget`, note: `${fmt(used - cap)} past the ${fmt(cap)} limit`, go: 'budget' });
    else if (cap > 0 && used / cap >= 0.85) out.push({ tone: 'warn', icon: 'pie', title: `${c} is nearly used up`, note: `${fmt(cap - used)} left of ${fmt(cap)}`, go: 'budget' });
  }
  const nowM = monthOf(todayStr());
  for (const r of itemsOf('plans')) {
    if (r.data.status === 'bought') continue;
    if (r.data.month && r.data.month < nowM) out.push({ tone: 'neg', icon: 'cart', title: `${r.data.title} is overdue`, note: `Planned for ${monthLabel(r.data.month)}`, rec: r });
    else if (r.data.month === nowM) out.push({ tone: 'warn', icon: 'cart', title: `Buy ${r.data.title}`, note: `Planned for this month${r.data.amount != null ? ', ' + fmt(r.data.amount) : ''}`, rec: r });
  }
  const topCat = [...spent.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topCat && topCat[0] !== 'No category' && !(topCat[0] in lim))
    out.push({ tone: 'info', icon: 'target', title: `No budget for ${topCat[0]}`, note: `Your biggest spend this month, ${fmt(topCat[1])}`, go: 'budget' });
  const order = { neg: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
function insightFor(ym) {
  const nowIn = sum(itemsOf('income').filter((r) => monthOf(r.data.date) === ym));
  const nowOut = sum(itemsOf('expenses').filter((r) => monthOf(r.data.date) === ym));
  const prevOut = sum(itemsOf('expenses').filter((r) => monthOf(r.data.date) === shiftMonth(ym, -1)));
  const spent = spentByCategory(ym);
  const top = [...spent.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!nowOut && !nowIn) return null;
  const parts = [];
  if (prevOut && nowOut) {
    const diff = nowOut - prevOut;
    const pct = Math.abs(diff / prevOut) * 100;
    if (pct >= 5) parts.push(`You spent ${fmt(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than in ${monthLabel(shiftMonth(ym, -1), true)}`);
  }
  if (top && top[1] > 0) parts.push(`${top[0]} is the biggest cost at ${fmt(top[1])}`);
  const [y, m] = ym.split('-').map(Number);
  const isNow = ym === monthOf(todayStr());
  if (isNow && nowOut > 0) {
    const dayNow = Number(todayStr().slice(8));
    // a projection is an estimate, so round it to the nearest hundred rather than to the paisa
    const pace = Math.round((nowOut / dayNow) * daysInMonth(ym) / 100) * 100;
    parts.push(`at this pace the month lands near ${fmt(pace)}`);
  }
  if (!parts.length) return null;
  return parts.join('. ') + '.';
}
function viewHome() {
  const today = todayStr(), nowM = monthOf(today);
  const ym = UI.homeMonth || nowM, prevM = shiftMonth(ym, -1);
  const prevShort = monthLabel(prevM, true).split(' ')[0];
  const inM = (id, m) => sum(itemsOf(id).filter((r) => monthOf(r.data.date) === m));
  const tin = inM('income', ym), tout = inM('expenses', ym), left = tin - tout;
  const pin = inM('income', prevM), pout = inM('expenses', prevM);
  const plans = itemsOf('plans').filter((r) => r.data.status !== 'bought');
  const plansM = plans.filter((r) => (r.data.month || '') === ym);
  const attention = needsYou(ym);
  const lim = limits(), spent = spentByCategory(ym);
  const limTotal = Object.values(lim).reduce((t, v) => t + v, 0);
  const inBudget = Object.keys(lim).reduce((t, c) => t + (spent.get(c) || 0), 0);
  const dim = daysInMonth(ym);
  const daysLeft = ym === nowM ? dim - Number(today.slice(8)) + 1 : 0;
  const hello = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

  /* --- 2. status strip --- */
  const statCell = (label, value, tone) =>
    h('div', { class: 'statcell' }, h('b', { 'data-tone': tone || 'plain' },
      tone && tone !== 'plain' ? h('i', { class: 'dot' }) : null, value), h('span', {}, label));
  const strip = h('div', { class: 'statstrip' },
    statCell(ym === nowM ? 'This month so far' : monthLabel(ym), left >= 0 ? 'In the black' : 'Spending more', left >= 0 ? 'pos' : 'neg'),
    statCell(ym === nowM ? 'Left in the month' : 'Days in the month', ym === nowM ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}` : `${dim} days`),
    statCell(limTotal ? `Budget used of ${fmt(limTotal)}` : 'No budgets set yet',
      limTotal ? `${Math.round((inBudget / limTotal) * 100)}%` : 'Set one',
      limTotal && inBudget > limTotal ? 'neg' : limTotal && inBudget / limTotal > 0.85 ? 'warn' : 'plain'),
    statCell('Needs you', attention.length ? `${attention.length} ${attention.length === 1 ? 'thing' : 'things'}` : 'Nothing', attention.length ? 'warn' : 'pos'));

  /* --- 3-6. KPI row --- */
  // the whole card opens the tab, so the corner arrow can step aside on a phone
  const kpi = (tone, ico, label, value, prefix, foot, view) =>
    h('article', { class: 'kpi tapcard', 'data-tone': tone, tabindex: '0', role: 'link',
      'aria-label': `Open ${label}`,
      onclick: () => { UI.month = ym; UI.allMonths = false; go(view); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); UI.month = ym; UI.allMonths = false; go(view); } } },
      h('div', { class: 'kpi-top' },
        h('span', { class: 'kpi-label' }, icon(ico, 16), label),
        h('button', { class: 'gotobtn', tabindex: '-1', 'aria-hidden': 'true', onclick: () => { UI.month = ym; UI.allMonths = false; go(view); } }, icon('arrowR', 15))),
      h('span', { class: 'kpi-val' }, prefix, bigNum(value, fmt)),
      h('div', { class: 'kpi-foot' }, foot));
  const kpis = h('div', { class: 'kpis' },
    // The hero is the app's identity card, so it stays in the accent whatever the
    // numbers say. Red is an alarm, and "no income typed in yet" is not an alarm —
    // painting the biggest card on the page blood-red for it was the wrong call.
    h('article', { class: 'kpi hero' },
      h('div', { class: 'kpi-top' },
        h('span', { class: 'kpi-label' }, left < 0 ? 'Spent more than came in' : 'Left over'),
        h('span', { class: 'hero-tag' }, monthLabel(ym, true))),
      h('span', { class: 'kpi-val' }, bigNum(Math.abs(left), fmt)),
      h('div', { class: 'splitbar', title: `In ${fmt(tin)}, out ${fmt(tout)}` },
        h('i', { style: { flex: String(Math.max(tin, 1)) } }),
        h('i', { class: 'b', style: { flex: String(Math.max(tout, 1)) } })),
      h('div', { class: 'split-legend' }, h('span', {}, `In ${fmt(tin)}`), h('span', {}, `Out ${fmt(tout)}`))),
    kpi('pos', 'in', 'Money in', tin, '+ ', [deltaChip(tin, pin, true, prevShort), h('span', {}, `vs ${prevShort}`)], 'income'),
    kpi('neg', 'out', 'Money out', tout, '− ', [deltaChip(tout, pout, false, prevShort), h('span', {}, `vs ${prevShort}`)], 'expenses'),
    kpi('plain', 'cart', 'To buy', sum(plansM), '', [h('span', {}, `${plansM.length} this month, ${plans.length} open`)], 'plans'));

  /* --- 7. money flow --- */
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(ym, i - 5));
  const series = months.map((m) => ({ m, a: inM('income', m), b: inM('expenses', m) }));
  const top = Math.max(1, ...series.flatMap((s) => [s.a, s.b]));
  const nice = (() => { const raw = top / 4, p = Math.pow(10, Math.floor(Math.log10(raw)));
    return [1, 1.25, 1.5, 2, 2.5, 5, 10].find((k) => k * p >= raw) * p * 4; })();
  const withData = series.filter((s) => s.a || s.b).length;
  const flowCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'Money flow'),
      h('div', { class: 'legend' },
        h('span', {}, h('i', { style: { background: 'var(--accent)' } }), 'In'),
        h('span', {}, h('i', { style: { background: 'var(--flow-out)' } }), 'Out'))),
    withData === 0
      ? emptyState('chart', 'No months with money yet', 'Add money in or money out and six months of history appear here.', 'Add money out', () => itemForm(sectionById('expenses')))
      : h('div', { class: 'flow' },
          h('div', { class: 'flow-y' }, [1, .75, .5, .25, 0].map((k) => h('span', {}, compact(Math.round(nice * k))))),
          h('div', { class: 'flow-plot' },
            h('div', { class: 'flow-grid' }, [0, 1, 2, 3, 4].map(() => h('i'))),
            series.map((s, i) => h('button', { class: 'flow-col' + (s.m === ym ? ' now' : '') + (!s.a && !s.b ? ' blank' : ''), style: { '--i': String(i) },
              'aria-label': `${monthLabel(s.m)}: in ${fmt(s.a)}, out ${fmt(s.b)}`,
              onclick: () => { UI.homeMonth = s.m === nowM ? null : s.m; render(true); } },
              h('span', { class: 'tip' }, h('b', {}, monthLabel(s.m)),
                h('span', {}, h('i', { class: 'dot', style: { background: 'var(--accent)' } }), `In ${fmt(s.a)}`),
                h('span', {}, h('i', { class: 'dot', style: { background: 'var(--flow-out)' } }), `Out ${fmt(s.b)}`)),
              h('span', { class: 'flow-bars' },
                h('i', { class: 'in', style: { height: Math.max(s.a ? 3 : 0, (s.a / nice) * 100) + '%' } }),
                h('i', { class: 'out', style: { height: Math.max(s.b ? 3 : 0, (s.b / nice) * 100) + '%' } })),
              h('small', {}, monthLabel(s.m, true).split(' ')[0]))))));

  /* --- 8. where the money went --- */
  const entries = [...spent.entries()].sort((a, b) => b[1] - a[1]);
  const topCats = entries.slice(0, 5);
  const rest = entries.slice(5).reduce((t, x) => t + x[1], 0);
  const CAT = catColors(S.settings.accent || '#2d7ff9',
    document.documentElement.dataset.theme === 'dark');
  const parts = topCats.map(([label, value], i) => ({ label, value, color: CAT[i] }));
  if (rest) parts.push({ label: 'Everything else', value: rest, color: CAT[5] });
  const R = 54, CIRC = 2 * Math.PI * R;
  let off = 0;
  const donutSvg = svgEl('svg', { viewBox: '0 0 132 132', role: 'img', 'aria-label': 'Spending by category' });
  donutSvg.append(svgEl('circle', { cx: 66, cy: 66, r: R, class: 'track' }));
  parts.forEach((p, i) => {
    const len = tout > 0 ? (p.value / tout) * CIRC : 0;
    const gap = parts.length > 1 ? Math.min(4, len * .25) : 0;
    const c = svgEl('circle', { cx: 66, cy: 66, r: R, class: 'seg', stroke: p.color,
      'stroke-dasharray': `${Math.max(0, len - gap)} ${CIRC}`, 'stroke-dashoffset': String(-off) });
    c.style.setProperty('--circ', CIRC); c.style.setProperty('--i', String(i));
    const t = svgEl('title'); t.textContent = `${p.label}: ${fmt(p.value)}`; c.append(t);
    donutSvg.append(c); off += len;
  });
  const biggestOne = itemsOf('expenses').filter((r) => monthOf(r.data.date) === ym)
    .sort((a, b) => (Number(b.data.amount) || 0) - (Number(a.data.amount) || 0))[0];
  const breakdownCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'Where the money went'),
      h('button', { class: 'gotobtn', 'aria-label': 'Open Money out', onclick: () => { UI.month = ym; go('expenses'); } }, icon('arrowR', 15))),
    parts.length
      ? h('div', { class: 'breakdown' },
          h('div', { class: 'donut' }, donutSvg,
            h('div', { class: 'donut-mid' }, h('small', {}, 'Spent'), h('b', {}, fmt(tout)))),
          h('ul', { class: 'ranked' }, parts.map((p) => h('li', {},
            h('i', { class: 'dot', style: { background: p.color } }),
            h('span', { class: 'clip' }, p.label),
            h('b', {}, fmt(p.value)),
            h('em', {}, tout ? Math.round((p.value / tout) * 100) + '%' : '0%')))))
      : emptyState('pie', 'No spending yet', 'Give each cost a category and this shows where it goes.'),
    biggestOne && h('div', { class: 'card-foot' }, icon('receipt', 14),
      h('span', { class: 'clip' }, `Biggest single cost: ${biggestOne.data.title}`),
      h('b', { class: 'amt' }, fmt(biggestOne.data.amount))));

  /* --- 8b. pace: how this month is running against the last one --- */
  const dimP = daysInMonth(prevM);
  const runUp = (month, days) => {
    const per = Array(days + 1).fill(0);
    itemsOf('expenses').forEach((r) => {
      if (monthOf(r.data.date) !== month) return;
      const d = Number(String(r.data.date).slice(8, 10));
      if (d >= 1 && d <= days) per[d] += Number(r.data.amount) || 0;
    });
    let t = 0; return per.map((v) => (t += v));
  };
  const curve = runUp(ym, dim);
  const prevCurve = runUp(prevM, dimP);
  const dayCap = ym === nowM ? Number(todayStr().slice(8, 10)) : dim;
  // Only this month is drawn. Last month is still worked out, because the line
  // underneath says how far ahead or behind you are, but drawing it crossed the
  // chart with a second line that did not earn its space.
  // The budget joins the scale only when it is close enough to the real
  // spending to be useful; a cap many times larger would flatten the curve.
  const dataTop = Math.max(1, curve[dayCap] || 0);
  const paceTop = dataTop * 1.14;
  const px = (d, days) => (d / days) * 100;
  const py = (v) => 100 - (v / paceTop) * 100;
  const lineOf = (arr, days, upto) =>
    smoothLine(arr.slice(0, upto + 1).map((v, d) => [px(d, days), py(v)]));
  const paceSvg = svgEl('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none',
    class: 'spark', role: 'img',
    'aria-label': `Running total for ${monthLabel(ym)}` });
  [25, 50, 75].forEach((y) => paceSvg.append(svgEl('line', { x1: 0, x2: 100, y1: y, y2: y, class: 'spark-grid' })));
  // The fill fades downward instead of sitting as a solid block, so the shape
  // reads as a curve rather than a cut-out. There is no dashed budget rail any
  // more: a straight dotted diagonal across a curved chart was the harshest
  // line on the page, and the budget is already spelled out underneath.
  const fadeId = 'pacefade';
  const defs = svgEl('defs');
  const grad = svgEl('linearGradient', { id: fadeId, x1: '0', y1: '0', x2: '0', y2: '1' });
  grad.append(svgEl('stop', { offset: '0', 'stop-color': 'var(--accent)', 'stop-opacity': '.34' }));
  grad.append(svgEl('stop', { offset: '1', 'stop-color': 'var(--accent)', 'stop-opacity': '0' }));
  defs.append(grad); paceSvg.append(defs);
  const area = lineOf(curve, dim, dayCap) + ` L${px(dayCap, dim).toFixed(2)} 100 L0 100 Z`;
  const fillPath = svgEl('path', { d: area, class: 'spark-fill' });
  fillPath.setAttribute('fill', `url(#${fadeId})`);
  paceSvg.append(fillPath);
  paceSvg.append(svgEl('path', { d: lineOf(curve, dim, dayCap), class: 'spark-line' }));
  // a soft dot where the line stops, so it ends on a point rather than a cliff
  paceSvg.append(svgEl('circle', { cx: px(dayCap, dim).toFixed(2), cy: py(curve[dayCap] || 0).toFixed(2),
    r: '1.4', class: 'spark-dot' }));
  const samePoint = prevCurve[Math.min(dayCap, dimP)] || 0;
  const aheadBy = (curve[dayCap] || 0) - samePoint;
  const paceCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'How the month is running'),
      limTotal > 0 ? h('span', { class: 'muted small' }, `Budget ${fmt(limTotal)}`) : null),
    curve[dayCap] > 0
      ? [h('div', { class: 'sparkwrap' }, paceSvg,
          h('div', { class: 'spark-x' }, h('span', {}, '1'),
            h('span', {}, String(Math.round(dim / 2))), h('span', {}, String(dim)))),
         h('div', { class: 'card-foot' }, icon(aheadBy > 0 ? 'up' : 'down', 14),
           h('span', { class: 'grow' }, samePoint === 0
             ? `Day ${dayCap} of ${dim}`
             : `${fmt(Math.abs(aheadBy))} ${aheadBy > 0 ? 'more' : 'less'} than ${prevShort} had by day ${dayCap}`),
           h('b', { class: 'amt' }, fmt(curve[dayCap] || 0)))]
      : emptyState('chart', 'Nothing to compare yet', 'Once there is spending in two months, this shows whether you are ahead or behind.'));

  /* --- 8c. what changed since last month --- */
  const prevSpent = new Map();
  itemsOf('expenses').forEach((r) => {
    if (monthOf(r.data.date) !== prevM) return;
    const c = r.data.category || 'Uncategorised';
    prevSpent.set(c, (prevSpent.get(c) || 0) + (Number(r.data.amount) || 0));
  });
  const changes = [...new Set([...spent.keys(), ...prevSpent.keys()])]
    .map((c) => ({ c, now: spent.get(c) || 0, was: prevSpent.get(c) || 0 }))
    .map((x) => ({ ...x, diff: x.now - x.was }))
    .filter((x) => x.diff !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 6);
  const maxDiff = Math.max(1, ...changes.map((x) => Math.abs(x.diff)));
  const changeCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, `What changed since ${prevShort}`)),
    changes.length
      ? h('ul', { class: 'changes' }, changes.map((x) => h('li', {},
          h('span', { class: 'clip change-l' }, x.c),
          h('span', { class: 'change-bar' },
            h('i', { class: x.diff > 0 ? 'up' : 'down',
              style: { width: (Math.abs(x.diff) / maxDiff) * 100 + '%' } })),
          h('b', { class: 'amt ' + (x.diff > 0 ? 'neg' : 'pos') },
            `${x.diff > 0 ? '+' : '−'}${fmt(Math.abs(x.diff))}`))))
      : emptyState('chart', 'Nothing to compare', `Spending in ${prevShort} and ${monthLabel(ym, true).split(' ')[0]} lines up side by side here.`),
    changes.length ? h('div', { class: 'card-foot' }, icon('chart', 14),
      h('span', { class: 'grow' }, tout > pout ? `You are spending more than in ${prevShort}` : `You are spending less than in ${prevShort}`),
      h('b', { class: 'amt ' + (tout > pout ? 'neg' : 'pos') },
        `${tout > pout ? '+' : '−'}${fmt(Math.abs(tout - pout))}`)) : null);

  /* --- 8d. by the numbers --- */
  const monthExp = itemsOf('expenses').filter((r) => monthOf(r.data.date) === ym);
  const monthInc = itemsOf('income').filter((r) => monthOf(r.data.date) === ym);
  const spentDays = new Set(monthExp.map((r) => String(r.data.date).slice(0, 10))).size;
  const quietDays = Math.max(0, dayCap - spentDays);
  const avgDay = dayCap ? tout / dayCap : 0;
  const numbersCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'By the numbers')),
    h('div', { class: 'numgrid' },
      h('div', {}, h('b', {}, fmt(Math.round(avgDay))), h('span', {}, 'Average a day')),
      h('div', {}, h('b', {}, String(monthExp.length + monthInc.length)), h('span', {}, 'Entries this month')),
      h('div', {}, h('b', {}, String(quietDays)), h('span', {}, quietDays === 1 ? 'Day with nothing spent' : 'Days with nothing spent')),
      h('div', {}, h('b', {}, String(spent.size)), h('span', {}, spent.size === 1 ? 'Category used' : 'Categories used'))));

  /* --- 9. spending calendar --- */
  const [yy, mm] = ym.split('-').map(Number);
  const firstDow = (new Date(yy, mm - 1, 1).getDay() + 6) % 7;
  const perDay = Array(dim + 1).fill(0);
  itemsOf('expenses').forEach((r) => {
    if (monthOf(r.data.date) !== ym) return;
    const dd = Number(String(r.data.date).slice(8, 10));
    if (dd >= 1 && dd <= dim) perDay[dd] += Number(r.data.amount) || 0;
  });
  const maxDay = Math.max(1, ...perDay);
  const lvl = (v) => (!v ? 0 : v / maxDay > .75 ? 4 : v / maxDay > .5 ? 3 : v / maxDay > .25 ? 2 : 1);
  const dowNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const dowTotals = Array(7).fill(0);
  for (let d = 1; d <= dim; d++) dowTotals[(new Date(yy, mm - 1, d).getDay() + 6) % 7] += perDay[d];
  const bestDow = dowTotals.indexOf(Math.max(...dowTotals));
  const heaviestDow = dowTotals[bestDow] > 0 ? { name: dowNames[bestDow], total: dowTotals[bestDow] } : null;
  // the current month stops at the end of this week: empty future rows are wasted space
  let lastDay = dim;
  if (ym === today.slice(0, 7)) {
    const cell = firstDow + (Number(today.slice(8, 10)) - 1);
    lastDay = Math.min(dim, (Math.floor(cell / 7) * 7 + 6) - firstDow + 1);
  }
  const heatCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'Spending by day')),
    h('div', { class: 'heat' },
      h('div', { class: 'heat-grid' }, ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => h('span', { class: 'hh' }, d))),
      h('div', { class: 'heat-grid' },
        Array.from({ length: firstDow }, () => h('span')),
        Array.from({ length: lastDay }, (_, i) => {
          const day = i + 1, v = perDay[day];
          const ds = `${ym}-${String(day).padStart(2, '0')}`;
          return h('button', { class: 'heat-cell' + (ds === today ? ' today' : ''), 'data-lv': String(lvl(v)),
            style: { '--i': String(i) }, title: `${day} ${monthLabel(ym)}: ${fmt(v)}`,
            'aria-label': `${day} ${monthLabel(ym)}, ${fmt(v)}`,
            onclick: () => { UI.month = ym; UI.allMonths = false; go('expenses'); } });
        })),
      h('div', { class: 'heat-scale' }, h('span', {}, 'Less'),
        [0, 1, 2, 3, 4].map((l) => h('i', { class: 'heat-cell', 'data-lv': String(l), style: { width: '12px', height: '12px' } })),
        h('span', {}, 'More')),
      h('div', { class: 'card-foot' }, icon('calendar', 14),
        h('span', { class: 'grow' }, heaviestDow ? `${heaviestDow.name} costs the most` : 'No spending yet this month'),
        h('b', { class: 'amt' }, heaviestDow ? fmt(heaviestDow.total) : fmt(0)))));

  /* --- 10. budget use --- */
  const budgetRows = Object.entries(lim).map(([c, cap]) => ({ c, cap, used: spent.get(c) || 0 }))
    .sort((a, b) => (b.used / b.cap) - (a.used / a.cap));
  const budgetCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'Budget use'),
      h('button', { class: 'gotobtn', 'aria-label': 'Open Budget', onclick: () => { UI.month = ym; go('budget'); } }, icon('arrowR', 15))),
    budgetRows.length
      ? h('div', { class: 'meters' }, budgetRows.slice(0, 6).map(({ c, cap, used }) =>
          h('div', { class: 'meter-row' },
            h('div', { class: 'meter-top' }, h('b', { class: 'clip' }, c),
              h('span', {}, used > cap ? `${fmt(used - cap)} over` : `${fmt(cap - used)} left`)),
            meter(used, cap))))
      : emptyState('target', 'No budgets yet', 'Set a monthly limit per category and track it here.', 'Set a budget', () => go('budget')),
    budgetRows.length ? h('div', { class: 'card-foot' }, icon('target', 14),
      h('span', { class: 'grow' }, budgetRows.length > 6 ? `${budgetRows.length - 6} more, and ` : '',
        limTotal - inBudget >= 0 ? `${fmt(limTotal - inBudget)} left in total` : `${fmt(inBudget - limTotal)} over in total`),
      btn('sm quiet', 'plus', 'Add', () => go('budget'))) : null);

  /* --- 11. needs you --- */
  const needsCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'Needs you'),
      attention.length ? h('span', { class: 'pill', 'data-tone': 'warn' }, attention.length) : null),
    attention.length
      ? h('ul', { class: 'rows linky' }, attention.slice(0, 6).map((a) =>
          h('li', { onclick: () => (a.rec ? openRecord(a.rec) : go(a.go)) },
            h('span', { class: 'dirdot', 'data-tone': a.tone }, icon(a.icon, 14)),
            h('span', { class: 'rowmain' }, h('b', { class: 'clip' }, a.title), h('small', { class: 'clip' }, a.note)),
            icon('chevR', 15))))
      : emptyState('check', 'Nothing needs you', 'No budget is over, and nothing is overdue.'),
    attention.length > 6 ? h('div', { class: 'card-foot' }, `and ${attention.length - 6} more`) : null);

  /* --- 12. recent money --- */
  const recent = [...itemsOf('income'), ...itemsOf('expenses')].sort(byWhen).slice(0, 7);
  const recentCard = h('section', { class: 'card flush' },
    h('div', { class: 'card-h' }, h('h2', {}, 'Latest money in and out'),
      btn('sm quiet', null, 'See all', () => go('expenses'))),
    recent.length
      ? h('table', { class: 'tbl rwd rwd4' },
          h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'What'), h('th', {}, 'Category'), h('th', { class: 'c-amt' }, 'Amount'))),
          h('tbody', {}, recent.map((r) => {
            const inc = r.data.section === 'income';
            return h('tr', { class: 'clickable', onclick: () => openRecord(r) },
              h('td', { class: 'c-when' }, shortDate(r.data.date), r.data.time && h('small', {}, timeLabel(r.data.time))),
              h('td', {}, h('span', { class: 'row' },
                h('span', { class: 'dirdot', 'data-tone': inc ? 'pos' : 'neg' }, icon(inc ? 'in' : 'out', 13)),
                h('span', { class: 'clip' }, r.data.title || 'Untitled'))),
              h('td', {}, r.data.category ? h('span', { class: 'tag' }, r.data.category) : h('span', { class: 'faint' }, '—')),
              h('td', { class: 'c-amt ' + (inc ? 'pos' : 'neg') }, (inc ? '+ ' : '− ') + fmt(r.data.amount)));
          })))
      : emptyState('receipt', 'No money rows yet', 'Record the first payment or bill and it shows up here.', 'Add money out', () => itemForm(sectionById('expenses'))));

  /* --- 13. upcoming --- */
  const upcoming = [...plans].sort((a, b) => String(a.data.month || '9').localeCompare(String(b.data.month || '9'))).slice(0, 6);
  const duePill = (r) => {
    if (!r.data.month) return h('span', { class: 'pill' }, 'No month');
    if (r.data.month < nowM) return h('span', { class: 'pill', 'data-tone': 'neg' }, 'Overdue');
    if (r.data.month === nowM) return h('span', { class: 'pill', 'data-tone': 'warn' }, 'This month');
    return h('span', { class: 'pill' }, monthLabel(r.data.month, true));
  };
  const upcomingCard = h('section', { class: 'card' },
    h('div', { class: 'card-h' }, h('h2', {}, 'Next things to buy'),
      h('button', { class: 'gotobtn', 'aria-label': 'Open Want to buy', onclick: () => go('plans') }, icon('arrowR', 15))),
    upcoming.length
      ? h('ul', { class: 'rows linky' }, upcoming.map((r) => h('li', { onclick: () => openRecord(r) },
          h('span', { class: 'rowmain' },
            h('b', { class: 'clip' }, r.data.title || 'Untitled'),
            h('small', { class: 'row' }, duePill(r), r.data.benefit ? h('span', { class: 'clip' }, r.data.benefit) : null)),
          r.data.amount != null && h('span', { class: 'amt' }, fmt(r.data.amount)))))
      : emptyState('cart', 'Nothing planned', 'Add what you intend to buy and it lines up here by month.', 'Add something', () => itemForm(sectionById('plans'))),
    plans.length ? h('div', { class: 'card-foot' }, icon('cart', 14),
      h('span', { class: 'grow' }, plans.length > 6 ? `${plans.length - 6} more on the list` : 'Everything on the list'),
      h('b', { class: 'amt' }, fmt(sum(plans)))) : null);

  const insight = insightFor(ym);

  return h('div', { class: 'page' },
    h('div', { class: 'phead' },
      h('div', { class: 'col' },
        h('h1', {}, `${hello}${UI.me.trim() ? ', ' + UI.me.trim() : ''}`),
        h('p', { class: 'phead-sub' }, ym === nowM ? `Here is where ${monthLabel(ym)} stands today.` : `You are looking back at ${monthLabel(ym)}.`)),
      h('div', { class: 'phead-a' },
        monthNav(ym, (m) => { UI.homeMonth = m === nowM ? null : m; render(true); }, { max: nowM }))),
    strip,
    kpis,
    h('div', { class: 'grid-a' }, flowCard, breakdownCard),
    h('div', { class: 'grid-a' }, paceCard,
      h('div', { class: 'col', style: { gap: 'var(--gap)' } }, changeCard, numbersCard)),
    h('div', { class: 'grid-a' }, heatCard, budgetCard),
    h('div', { class: 'grid-a' }, recentCard,
      h('div', { class: 'col', style: { gap: 'var(--gap)' } }, needsCard, upcomingCard)),
    insight && h('p', { class: 'insight' }, icon('bulb', 17), h('span', {}, insight)));
}

/* ========================= MONEY ========================= */
function viewMoney(sec) {
  const all = itemsOf(sec.id);
  const ym = UI.month;
  const sign = sec.id === 'income' ? '+ ' : sec.id === 'expenses' ? '− ' : '';
  const tone = sec.id === 'income' ? 'pos' : sec.id === 'expenses' ? 'neg' : 'accent';
  let list = UI.allMonths ? all : all.filter((r) => monthOf(r.data.date) === ym);
  const chips = catChips(list);
  if (UI.cat) list = list.filter((r) => (r.data.category || '') === UI.cat);
  const total = sum(list);
  const prev = sum(all.filter((r) => monthOf(r.data.date) === shiftMonth(ym, -1)));
  const lim = limits();
  const inBudget = sec.id === 'expenses' ? sum(list.filter((r) => (r.data.category || '') in lim)) : 0;
  const limTotal = sec.id === 'expenses' ? Object.values(lim).reduce((t, v) => t + v, 0) : 0;

  const known = catalog();
  const quick = h('form', { class: 'quick', onsubmit: (e) => {
    e.preventDefault();
    const amount = Math.round(Number(quick.amount.value) * 100) / 100;
    if (!quick.title.value.trim() || !(amount >= 0) || quick.amount.value === '') return;
    const date = quick.date.value || todayStr();
    const rec = put({ id: newId('itm'), kind: 'item', data: { section: sec.id, title: quick.title.value.trim(),
      amount, date, time: date === todayStr() ? nowTime() : '', category: (noteCat(quick.category.value), quick.category.value.trim()),
      createdAt: new Date().toISOString(), ...stampBy() } });
    UI.month = monthOf(date); UI.flash = rec.id;
    render(true); toast(`Saved to ${sec.name}`);
    $('.quick input[name=amount]')?.focus();
  } },
    h('input', { name: 'amount', type: 'number', step: 'any', min: '0', inputmode: 'decimal', required: true,
      placeholder: `Amount${cur() ? ' (' + cur() + ')' : ''}`, 'aria-label': 'Amount' }),
    h('input', { name: 'title', maxlength: '140', required: true, placeholder: 'What was it?', 'aria-label': 'What was it?' }),
    h('input', { name: 'category', maxlength: '40', list: 'quickcats', placeholder: 'Category', 'aria-label': 'Category' }),
    h('datalist', { id: 'quickcats' }, known.map((c) => h('option', { value: c }))),
    h('input', { name: 'date', type: 'date', 'aria-label': 'Date',
      value: UI.allMonths || ym === monthOf(todayStr()) ? todayStr() : ym + '-01' }),
    h('button', { class: 'btn primary', type: 'submit' }, icon('plus', 16), h('span', {}, 'Add')));

  let chart = null;
  if (list.length && !UI.allMonths) {
    const dim = daysInMonth(ym);
    const totals = Array(dim).fill(0);
    list.forEach((r) => { const d = Number(String(r.data.date).slice(8, 10)); if (d >= 1 && d <= dim) totals[d - 1] += Number(r.data.amount) || 0; });
    const mx = Math.max(1, ...totals);
    const todayD = ym === monthOf(todayStr()) ? Number(todayStr().slice(8)) : 0;
    chart = h('div', { class: 'daybars', 'data-tone': tone },
      totals.map((t, i) => h('div', { class: 'daybar', style: { '--i': String(i) }, title: `${i + 1} ${monthLabel(ym)}: ${fmt(t)}` },
        h('i', { class: t ? '' : 'zero', style: { height: t ? Math.max(6, (t / mx) * 100) + '%' : '3px' } }),
        (i === 0 || (i + 1) % 5 === 0) && h('small', {}, String(i + 1)),
        i + 1 === todayD && h('small', { style: { color: 'var(--accent)', fontWeight: '700' } }, '•'))));
  }

  const row = (r) => h('tr', { class: 'clickable' + (UI.flash === r.id ? ' flash' : ''), onclick: () => itemForm(sec, r) },
    h('td', { class: 'c-pick' }, selectBox(r.id)),
    h('td', {}, h('span', { class: 'col' },
      h('b', { class: 'clip' }, r.data.title || 'Untitled', (r.data.files || []).length ? icon('clip', 13) : null),
      r.data.note && h('small', { class: 'faint clip' }, r.data.note))),
    h('td', {}, r.data.category ? h('span', { class: 'tag' }, r.data.category) : h('span', { class: 'faint' }, '—')),
    h('td', { class: 'c-when' }, [UI.allMonths || UI.sort.startsWith('amt') ? shortDate(r.data.date) : '', timeLabel(r.data.time), r.data.by].filter(Boolean).join(', ') || '—'),
    h('td', { class: 'c-amt' }, sign + fmt(r.data.amount)));

  let body;
  if (!list.length) {
    body = emptyState(sec.icon,
      all.length ? (UI.allMonths ? 'Nothing matches' : `Nothing in ${monthLabel(ym)}`) : `No ${sec.custom ? 'rows' : sec.one} yet`,
      all.length ? 'Try another month with the arrows, or add something above.' : 'Fill in the boxes above and press Add.');
  } else if (UI.sort.startsWith('amt')) {
    const sorted = [...list].sort((a, b) => (UI.sort === 'amt-hi' ? 1 : -1) * ((Number(b.data.amount) || 0) - (Number(a.data.amount) || 0)));
    body = h('table', { class: 'tbl rwd rwd5' }, h('tbody', {}, sorted.map(row)));
  } else {
    const dir = UI.sort === 'old' ? 1 : -1;
    const days = [...new Set(list.map((r) => r.data.date || ''))].sort((a, b) => dir * a.localeCompare(b));
    body = h('table', { class: 'tbl rwd rwd5' }, days.map((day) => {
      const rows = list.filter((r) => (r.data.date || '') === day).sort(byWhen);
      return h('tbody', {},
        h('tr', { class: 'daysep' },
          h('th', { colspan: '4' }, UI.allMonths ? `${dayLabel(day)} ${day.slice(0, 4)}` : dayLabel(day)),
          h('th', { class: 'c-amt' }, sign + fmt(sum(rows)))),
        rows.map(row));
    }));
  }
  const diff = total - prev;

  return h('div', { class: 'page' },
    pageHead(sec, btn('', 'pie', 'Categories', manageCats),
      list.length > 0 && btn('', 'download', 'Download for Excel', () => downloadCsv(sec, list))),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, `Add ${sec.custom ? 'a row' : sec.one}`),
        h('button', { class: 'linkbtn', onclick: () => itemForm(sec) }, 'More details')),
      quick),
    h('div', { class: 'toolbar' },
      monthNav(ym, (m) => { UI.month = m; render(true); }),
      h('button', { class: 'chip' + (!UI.allMonths && ym === monthOf(todayStr()) ? ' on' : ''),
        onclick: () => { UI.allMonths = false; UI.month = monthOf(todayStr()); render(true); } }, 'This month'),
      h('button', { class: 'chip' + (UI.allMonths ? ' on' : ''),
        onclick: () => { UI.allMonths = !UI.allMonths; render(true); } }, 'All months'),
      h('span', { class: 'grow' }),
      h('label', { class: 'row', style: { gap: '7px', fontSize: '13px', color: 'var(--muted)' } }, 'Order',
        h('select', { value: UI.sort, style: { width: 'auto', minHeight: '34px' }, onchange: (e) => { UI.sort = e.target.value; render(true); } },
          h('option', { value: 'new' }, 'Newest day first'),
          h('option', { value: 'old' }, 'Oldest day first'),
          h('option', { value: 'amt-hi' }, 'Biggest amount first'),
          h('option', { value: 'amt-lo' }, 'Smallest amount first')))),
    h('section', { class: 'card' },
      h('div', { class: 'totalcard' },
        h('div', { class: 'tc-main', 'data-tone': tone },
          h('span', { class: 'kpi-label' }, `Total ${UI.allMonths ? 'of everything' : 'in ' + monthLabel(ym)}${UI.cat ? ', ' + UI.cat : ''}`),
          h('span', { class: 'tc-val' }, sign, bigNum(total, fmt)),
          h('small', { class: 'muted' }, `${list.length} ${list.length === 1 ? 'row' : 'rows'}`
            + (!UI.allMonths && !UI.cat && prev ? `, ${diff >= 0 ? 'up' : 'down'} ${fmt(Math.abs(diff))} on ${monthLabel(shiftMonth(ym, -1), true)}` : '')),
          limTotal > 0 && !UI.allMonths && !UI.cat && h('div', { class: 'col', style: { gap: '5px', marginTop: '8px' } },
            h('div', { class: 'meter-top' }, h('b', {}, 'Budgets used'), h('span', {}, `${fmt(inBudget)} of ${fmt(limTotal)}`)),
            meter(inBudget, limTotal))),
        chart)),
    chips,
    h('section', { class: 'card flush' }, body));
}
function downloadCsv(sec, list) {
  const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = [['Date', 'Time', 'What', 'Category', 'Amount', 'Note', 'Added by'],
    ...[...list].sort((a, b) => stampOf(a).localeCompare(stampOf(b)))
      .map((r) => [r.data.date, r.data.time, r.data.title, r.data.category, Number(r.data.amount) || 0, r.data.note, r.data.by])];
  const csv = '﻿' + rows.map((r) => r.map((v, i) => (i === 4 && typeof v === 'number' ? v : cell(v))).join(',')).join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })),
    download: `${sec.name} ${UI.allMonths ? 'all' : UI.month}.csv` });
  document.body.append(a); a.click(); a.remove();
}

/* ========================= BUDGET ========================= */
function viewBudget(sec) {
  const ym = UI.month, nowM = monthOf(todayStr());
  const lim = limits(), spent = spentByCategory(ym);
  const limited = Object.keys(lim).sort((a, b) => a.localeCompare(b));
  const loose = [...spent.keys()].filter((c) => !(c in lim)).sort((a, b) => spent.get(b) - spent.get(a));
  const limTotal = limited.reduce((t, c) => t + lim[c], 0);
  const usedTotal = limited.reduce((t, c) => t + (spent.get(c) || 0), 0);
  const spentAll = [...spent.values()].reduce((t, v) => t + v, 0);
  const dim = daysInMonth(ym);
  const daysLeft = ym === nowM ? dim - Number(todayStr().slice(8)) + 1 : 0;
  const leftAll = limTotal - usedTotal;

  const add = h('form', { class: 'quick budget', onsubmit: (e) => {
    e.preventDefault();
    const c = add.category.value.trim(), a = Math.round(Number(add.amount.value) * 100) / 100;
    if (!c || !(a > 0)) return;
    setLimit(c, a); noteCat(c); UI.flash = c; add.reset(); render(true); toast(`Budget set for ${c}`);
  } },
    h('input', { name: 'category', required: true, maxlength: '40', list: 'bcats', 'aria-label': 'Category',
      placeholder: 'Category, for example Rent' }),
    h('datalist', { id: 'bcats' }, catalog().filter((c) => !(c in lim)).map((c) => h('option', { value: c }))),
    h('input', { name: 'amount', type: 'number', min: '0', step: 'any', required: true, inputmode: 'decimal',
      'aria-label': 'Monthly limit', placeholder: `Most per month${cur() ? ' (' + cur() + ')' : ''}` }),
    h('button', { class: 'btn primary', type: 'submit' }, icon('plus', 16), h('span', {}, 'Set budget')));

  const line = (c) => {
    const used = spent.get(c) || 0, cap = lim[c], rest = cap - used;
    const edit = h('input', { type: 'number', min: '0', step: 'any', value: cap, 'aria-label': `Monthly limit for ${c}`,
      style: { width: '112px', minHeight: '32px', fontWeight: '650' },
      onclick: (e) => e.stopPropagation(),
      onchange: () => { const v = Math.round(Number(edit.value) * 100) / 100; if (v > 0) { setLimit(c, v); render(true); toast(`Budget changed for ${c}`); } else edit.value = cap; } });
    return h('div', { class: 'meter-row' + (UI.flash === c ? ' flashed' : '') },
      h('div', { class: 'row', style: { flexWrap: 'wrap' } },
        h('b', { style: { fontSize: '13.5px' } }, c),
        h('span', { class: 'pill', 'data-tone': rest < 0 ? 'neg' : rest / cap <= .2 ? 'warn' : 'pos' },
          rest < 0 ? `${fmt(-rest)} over` : `${fmt(rest)} left`),
        h('span', { class: 'grow' }),
        h('span', { class: 'muted small' }, `${fmt(used)} of`), edit,
        iconBtn('trash', `Remove the budget for ${c}`, async () => {
          if (await confirmBox(`Remove the monthly budget for ${c}? Your spending rows stay as they are.`, 'Remove budget')) { setLimit(c, null); render(true); }
        })),
      meter(used, cap));
  };

  return h('div', { class: 'page' },
    pageHead(sec, btn('', 'pie', 'Categories', manageCats)),
    h('div', { class: 'toolbar' },
      monthNav(ym, (m) => { UI.month = m; render(true); }),
      h('button', { class: 'chip' + (ym === nowM ? ' on' : ''), onclick: () => { UI.month = nowM; render(true); } }, 'This month')),
    h('div', { class: 'kpis' },
      h('article', { class: 'kpi hero' + (leftAll < 0 ? ' bad' : '') },
        h('div', { class: 'kpi-top' },
          h('span', { class: 'kpi-label' }, leftAll < 0 ? 'Over budget by' : 'Left to spend'),
          h('span', { class: 'hero-tag' }, monthLabel(ym, true))),
        h('span', { class: 'kpi-val' }, bigNum(Math.abs(leftAll), fmt)),
        meter(usedTotal, limTotal, 'on-hero'),
        h('div', { class: 'split-legend' }, h('span', {}, `${fmt(usedTotal)} used`), h('span', {}, `of ${fmt(limTotal)}`))),
      h('article', { class: 'kpi', 'data-tone': 'neg' },
        h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label' }, icon('out', 16), 'Spent in total')),
        h('span', { class: 'kpi-val' }, bigNum(spentAll, fmt)),
        h('div', { class: 'kpi-foot' }, spentAll - usedTotal > 0
          ? `${fmt(spentAll - usedTotal)} of it sits outside a budget` : 'All of it is inside a budget')),
      h('article', { class: 'kpi', 'data-tone': 'accent' },
        h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label' }, icon('calendar', 16), ym === nowM ? 'Safe to spend per day' : 'Days in the month')),
        h('span', { class: 'kpi-val' }, ym === nowM ? bigNum(Math.max(0, leftAll) / Math.max(1, daysLeft), fmt) : String(dim)),
        h('div', { class: 'kpi-foot' }, ym === nowM ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left in ${monthLabel(ym, true)}` : 'Limits repeat every month')),
      h('article', { class: 'kpi', 'data-tone': 'warn' },
        h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label' }, icon('target', 16), 'Categories watched')),
        h('span', { class: 'kpi-val' }, String(limited.length)),
        h('div', { class: 'kpi-foot' }, loose.length ? `${loose.length} spending without a limit` : 'Everything has a limit'))),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'Set a monthly budget')),
      add,
      h('p', { class: 'hint' }, 'A budget follows the category you give a Money out row. Set it once and it counts every month.')),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'Your budgets')),
      limited.length ? h('div', { class: 'meters' }, limited.map(line))
        : emptyState('pie', 'No budgets yet', 'Pick a category above, type the most you want to spend on it each month, and press Set budget.')),
    loose.length > 0 && h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, `Spent in ${monthLabel(ym)} without a budget`)),
      h('ul', { class: 'rows' }, loose.map((c) => h('li', {},
        h('span', { class: 'dirdot', 'data-tone': 'plain' }, icon('tag', 13)),
        h('span', { class: 'rowmain' }, h('b', {}, c)),
        h('span', { class: 'amt' }, fmt(spent.get(c))),
        c !== 'No category' && btn('sm', 'plus', 'Set a limit', () => { add.category.value = c; add.amount.focus(); }))))));
}

/* ========================= WANT TO BUY ========================= */
function viewPlans(sec) {
  const all = itemsOf(sec.id);
  const want = all.filter((r) => r.data.status !== 'bought');
  const bought = all.filter((r) => r.data.status === 'bought').sort((a, b) => String(b.data.boughtAt || '').localeCompare(String(a.data.boughtAt || '')));
  const months = [...new Set(want.map((r) => r.data.month || ''))].sort((a, b) => (a || '9999').localeCompare(b || '9999'));
  const nowM = monthOf(todayStr());
  const card = (r) => h('article', { class: 'plan' + (r.data.status === 'bought' ? ' done' : '') + (UI.selected.has(r.id) ? ' sel' : '') + (UI.flash === r.id ? ' flashed' : ''),
    onclick: () => itemForm(sec, r) },
    h('div', { class: 'row', style: { alignItems: 'flex-start' } },
      selectBox(r.id),
      h('h3', { class: 'grow' }, r.data.title || 'Untitled'),
      r.data.amount != null && h('span', { class: 'amt' }, fmt(r.data.amount))),
    r.data.benefit && h('p', { class: 'benefit' }, icon('gift', 15), h('span', {}, r.data.benefit)),
    r.data.note && h('p', { class: 'small muted clip2' }, r.data.note),
    h('div', { class: 'row', style: { flexWrap: 'wrap' } },
      // a date is not a warning: only a month that has already passed is
      r.data.month && h('span', { class: 'pill', 'data-tone': r.data.status === 'bought' ? 'plain' : r.data.month < nowM ? 'neg' : 'plain' },
        r.data.status === 'bought' ? 'Bought' : r.data.month < nowM ? 'Overdue' : monthLabel(r.data.month, true)),
      r.data.category && h('span', { class: 'tag' }, r.data.category),
      r.data.link && h('a', { href: safeLink(r.data.link), target: '_blank', rel: 'noopener noreferrer', class: 'row small',
        onclick: (e) => e.stopPropagation() }, icon('link', 13), 'Link'),
      h('span', { class: 'grow' }),
      r.data.status === 'bought'
        ? h('span', { class: 'pill', 'data-tone': 'pos' }, icon('check', 12), shortDate(r.data.boughtAt))
        : btn('sm quiet-pos', 'check', 'We bought it', (e) => { e.stopPropagation(); markBought(r); })));
  return h('div', { class: 'page' },
    pageHead(sec, btn('primary', 'plus', 'Add something to buy', () => itemForm(sec))),
    all.length > 0 && h('div', { class: 'kpis' },
      h('article', { class: 'kpi', 'data-tone': 'plain' },
        h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label' }, icon('cart', 16), 'Still to buy')),
        h('span', { class: 'kpi-val' }, bigNum(sum(want), fmt)),
        h('div', { class: 'kpi-foot' }, `${want.length} ${want.length === 1 ? 'thing' : 'things'} open`)),
      h('article', { class: 'kpi', 'data-tone': 'plain' },
        h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label' }, icon('calendar', 16), 'Planned this month')),
        h('span', { class: 'kpi-val' }, bigNum(sum(want.filter((r) => r.data.month === nowM)), fmt)),
        h('div', { class: 'kpi-foot' }, monthLabel(nowM)),
      ),
      h('article', { class: 'kpi', 'data-tone': toneIf(sum(want.filter((r) => r.data.month && r.data.month < nowM)), 'neg') },
        h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label' }, icon('alert', 16), 'Overdue')),
        h('span', { class: 'kpi-val' }, bigNum(sum(want.filter((r) => r.data.month && r.data.month < nowM)), fmt)),
        h('div', { class: 'kpi-foot' }, `${want.filter((r) => r.data.month && r.data.month < nowM).length} past their month`)),
      h('article', { class: 'kpi', 'data-tone': toneIf(sum(bought), 'pos') },
        h('div', { class: 'kpi-top' }, h('span', { class: 'kpi-label' }, icon('check', 16), 'Already bought')),
        h('span', { class: 'kpi-val' }, bigNum(sum(bought), fmt)),
        h('div', { class: 'kpi-foot' }, `${bought.length} ${bought.length === 1 ? 'thing' : 'things'}`))),
    !all.length && h('section', { class: 'card' }, emptyState('cart', 'Nothing on the list yet',
      'Add what your team plans to buy, when, and what you get from it.', 'Add the first one', () => itemForm(sec))),
    months.map((m) => {
      const rows = want.filter((r) => (r.data.month || '') === m).sort(byNewest);
      return h('section', { class: 'col', style: { gap: '10px' } },
        h('div', { class: 'card-h' },
          h('h2', {}, m ? monthLabel(m) : 'No month chosen'),
          h('span', { class: 'amt muted' }, `Planned ${fmt(sum(rows))}`)),
        h('div', { class: 'cards' }, rows.map(card)));
    }),
    bought.length > 0 && h('details', { class: 'col', style: { gap: '10px' }, open: !want.length },
      h('summary', { style: { cursor: 'pointer', fontWeight: '650' } }, `Already bought (${bought.length})`),
      h('div', { class: 'cards' }, bought.map(card))));
}
function markBought(r) {
  const exp = { id: newId('itm'), kind: 'item', data: { section: 'expenses', title: r.data.title,
    amount: r.data.amount ?? 0, date: todayStr(), time: nowTime(), category: r.data.category || 'Purchases',
    note: r.data.benefit ? 'Benefit: ' + r.data.benefit : '', createdAt: new Date().toISOString(), fromPlan: r.id, ...stampBy() } };
  patch(r.id, { status: 'bought', boughtAt: todayStr() });
  if (r.data.amount) put(exp);
  UI.flash = r.id; render(true);
  toast(r.data.amount ? 'Marked as bought and added to Money out' : 'Marked as bought',
    { undo: () => { patch(r.id, { status: 'want', boughtAt: null }); if (r.data.amount) setDeleted(exp.id, 1); render(true); } });
}

/* ========================= NOTES ========================= */
function viewNotes(sec) {
  const all = itemsOf(sec.id);
  const chips = catChips(all);
  const list = (UI.cat ? all.filter((r) => (r.data.category || '') === UI.cat) : all)
    .sort((a, b) => Number(Boolean(b.data.pinned)) - Number(Boolean(a.data.pinned)) || byNewest(a, b));
  return h('div', { class: 'page' },
    pageHead(sec, btn('primary', 'plus', 'Add a note', () => itemForm(sec))),
    chips,
    !all.length
      ? h('section', { class: 'card' }, emptyState(sec.icon, 'No notes yet',
          'Write down research, ideas and links. You can paste screenshots straight into a note.', 'Write the first note', () => itemForm(sec)))
      : h('div', { class: 'cards' }, list.map((r) => {
          const pics = (r.data.files || []).map((id) => S.records.get(id)).filter((f) => f && isPicture(f)).slice(0, 3);
          return h('article', { class: 'note' + (UI.selected.has(r.id) ? ' sel' : '') + (UI.flash === r.id ? ' flashed' : ''),
            onclick: () => noteReader(r, sec) },
            h('div', { class: 'row', style: { alignItems: 'flex-start' } },
              selectBox(r.id), h('h3', { class: 'grow' }, r.data.title || 'Untitled'), star(r)),
            pics.length > 0 && h('div', { class: 'notepics' }, pics.map((f) => h('img', { src: thumbUrl(f), alt: '', loading: 'lazy' }))),
            r.data.body && h('p', { class: 'small muted', style: { whiteSpace: 'pre-wrap', maxHeight: '88px', overflow: 'hidden' } }, r.data.body.slice(0, 240)),
            h('div', { class: 'row' }, r.data.category && h('span', { class: 'tag' }, r.data.category),
              h('span', { class: 'grow' }),
              h('small', { class: 'faint' }, [r.data.by, shortDate(r.data.createdAt)].filter(Boolean).join(', '))));
        })));
}
function star(r) {
  return h('button', { class: 'star' + (r.data.pinned ? ' on' : ''), 'aria-pressed': String(Boolean(r.data.pinned)),
    title: r.data.pinned ? 'Remove from favourites' : 'Keep at the top', 'aria-label': 'Favourite',
    onclick: (e) => { e.stopPropagation(); patch(r.id, { pinned: !r.data.pinned }); UI.flash = r.id; render(true); } }, icon('star', 17));
}
function noteReader(rec, sec) {
  const files = (rec.data.files || []).map((id) => S.records.get(id)).filter(Boolean);
  const pics = files.filter(isPicture);
  const close = openModal(rec.data.title || 'Note', h('div', { class: 'form' },
    rec.data.category && h('div', {}, h('span', { class: 'tag' }, rec.data.category)),
    rich(rec.data.body),
    pics.length > 0 && h('div', { class: 'gallery' }, pics.map((f) =>
      h('img', { src: thumbUrl(f), alt: f.data.name, style: { width: '100%', height: '110px', objectFit: 'cover', borderRadius: '10px', cursor: 'zoom-in' },
        onclick: () => lightbox(f, pics) }))),
    files.filter((f) => !isPicture(f)).map((f) => h('a', { class: 'filechip', href: fileUrl(f, 1) }, icon('file', 15), f.data.name)),
    h('div', { class: 'actions' },
      btn('quiet', 'copy', 'Copy text', async () => toast((await copyText(`${rec.data.title}\n\n${rec.data.body || ''}`)) ? 'Copied' : 'Could not copy')),
      h('span', { class: 'grow' }),
      btn('', null, 'Close', () => close()),
      btn('primary', 'edit', 'Edit', () => { close(); itemForm(sec, rec); }))), { wide: true, noFocus: true });
}

/* ========================= AI PROMPTS (with versions) ========================= */
const feedUrl = () => (S.feed && S.feed.on ? `${location.origin}/api/feed/${S.feed.token}` : '');
function viewPrompts(sec) {
  const all = itemsOf(sec.id);
  const chips = catChips(all);
  const list = (UI.cat ? all.filter((r) => (r.data.category || '') === UI.cat) : all)
    .sort((a, b) => Number(Boolean(b.data.pinned)) - Number(Boolean(a.data.pinned)) || String(a.data.title).localeCompare(String(b.data.title)));
  const url = feedUrl();
  const saveFeed = async (body, msg) => {
    try { const r = await api('POST', 'settings', body); S.feed = r.feed; render(true); toast(msg); }
    catch (e) { toast(errorText(e), { bad: true }); }
  };
  const aiCard = h('section', { class: 'card ai-card' },
    h('div', { class: 'row', style: { alignItems: 'flex-start', gap: '12px' } },
      h('span', { class: 'empty-ico', style: { flex: 'none' } }, icon('bot', 20)),
      h('div', { class: 'col', style: { gap: '2px' } },
        h('h2', {}, 'One link for your AI'),
        h('p', { class: 'small muted' }, 'Give this to Claude, ChatGPT or any assistant. It reads every prompt here, picks the right one and adapts it, so you never paste prompts again.'))),
    url ? [
      h('div', { class: 'linkbox' },
        h('input', { readOnly: true, value: url, 'aria-label': 'AI link', onfocus: (e) => e.target.select() }),
        btn('primary', 'copy', 'Copy link', async () => toast((await copyText(url)) ? 'Link copied' : 'Could not copy'))),
      h('div', { class: 'row', style: { flexWrap: 'wrap' } },
        btn('', 'chat', 'Copy a ready message', async () => toast((await copyText(
          `My prompt library is at this link:\n${url}\n\nOpen it, pick the prompt that best fits my task, adapt it to what I need, and tell me which one you used.\n\nMy task: `))
          ? 'Message copied. Paste it into your AI and add your task.' : 'Could not copy')),
        h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, icon('eye', 16), h('span', {}, 'See what the AI sees')),
        btn('quiet', 'refresh', 'New link', async () => {
          if (await confirmBox('The old link stops working everywhere you used it. Make a new one?', 'Make a new link', false)) saveFeed({ newFeedLink: true }, 'New link made');
        }),
        btn('quiet', null, 'Switch off', () => saveFeed({ feedOn: false }, 'AI link switched off'))),
      h('p', { class: 'warnline' }, icon('alert', 15),
        h('span', {}, 'Anyone with this link can read your prompts, and only the prompts. Keep passwords and client details out of them.')),
    ] : h('div', { class: 'row' }, h('span', { class: 'muted' }, 'The AI link is switched off.'),
        btn('primary', null, 'Switch on', () => saveFeed({ feedOn: true }, 'AI link switched on'))));

  return h('div', { class: 'page' },
    pageHead(sec, btn('primary', 'plus', 'Add a prompt', () => itemForm(sec))),
    aiCard, chips,
    !all.length
      ? h('section', { class: 'card' }, emptyState('spark', 'No prompts yet',
          'Save your best prompts once. Each one keeps its older versions, so you can always go back.', 'Add the first prompt', () => itemForm(sec)))
      : h('div', { class: 'pcards' }, list.map((r) => promptCard(r, sec))));
}
function promptCard(rec, sec) {
  const d = rec.data;
  const vs = versionsOf(rec);
  const label = currentVersionLabel(rec);
  const copyBtn = btn('sm primary', 'copy', 'Copy', () => copyPrompt(d.body || '', copyBtn));
  return h('article', { class: 'pcard' + (UI.selected.has(rec.id) ? ' sel' : '') + (UI.flash === rec.id ? ' flashed' : '') },
    h('div', { class: 'pcard-top' },
      selectBox(rec.id),
      h('h3', {}, d.title || 'Untitled'),
      label ? h('span', { class: 'vbadge', title: 'Current version' }, label) : null,
      star(rec)),
    d.note && h('p', { class: 'small muted clip2' }, d.note),
    h('pre', { class: 'ptext mono', onclick: () => promptReader(rec, sec) }, d.body || ''),
    h('div', { class: 'row', style: { flexWrap: 'wrap' } },
      d.category && h('span', { class: 'tag' }, d.category),
      vs.length ? h('button', { class: 'pill', 'data-tone': 'plain', onclick: () => promptReader(rec, sec, true) },
        icon('history', 12), `${vs.length} older`) : null,
      h('span', { class: 'grow' }),
      btn('sm quiet', 'edit', 'Edit', () => itemForm(sec, rec)),
      copyBtn));
}
function copyPrompt(text, button) {
  const blanks = [...new Set([...text.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]))];
  const done = async (t) => {
    const ok = await copyText(t);
    toast(ok ? 'Copied. Paste it into your AI.' : 'Could not copy', { bad: !ok });
    if (ok && button && button.isConnected) {
      const old = [...button.childNodes];
      fill(button, icon('check', 16), h('span', {}, 'Copied'));
      button.classList.add('pos', 'solid');
      setTimeout(() => { if (button.isConnected) { fill(button, old); button.classList.remove('pos', 'solid'); } }, 1400);
    }
  };
  if (!blanks.length) return done(text);
  const form = h('form', { class: 'form', onsubmit: (e) => {
    e.preventDefault();
    let out = text;
    blanks.forEach((b, i) => {
      const v = form.elements['b' + i].value;
      if (v) out = out.replace(new RegExp(`\\{\\{\\s*${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'g'), () => v);
    });
    close(); done(out);
  } },
    h('p', { class: 'hint' }, 'This prompt has blanks. Fill them in, or leave them empty to copy it as it is.'),
    blanks.map((b, i) => h('label', { class: 'field' }, h('span', {}, b), h('input', { name: 'b' + i }))),
    h('div', { class: 'actions' }, h('span', { class: 'grow' }),
      h('button', { class: 'btn primary', type: 'submit' }, icon('copy', 16), h('span', {}, 'Copy prompt'))));
  const close = openModal('Fill in the blanks', form);
}
function promptReader(rec, sec, openHistory) {
  const d = rec.data;
  const vs = versionsOf(rec);
  const label = currentVersionLabel(rec);
  const body = h('div', { class: 'form' });
  const draw = () => {
    const cur2 = S.records.get(rec.id) || rec;
    const vlist = versionsOf(cur2);
    fill(body,
      h('div', { class: 'row', style: { flexWrap: 'wrap' } },
        currentVersionLabel(cur2) ? h('span', { class: 'vbadge' }, currentVersionLabel(cur2)) : null,
        cur2.data.category && h('span', { class: 'tag' }, cur2.data.category),
        cur2.data.versionAt && h('span', { class: 'small faint' }, 'Saved ' + shortDate(cur2.data.versionAt))),
      cur2.data.note && h('p', { class: 'muted' }, cur2.data.note),
      h('pre', { class: 'mono', style: { background: 'var(--card-2)', border: '1px solid var(--line-soft)',
        borderRadius: 'var(--r-ctl)', padding: '12px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '0' } },
        cur2.data.body || ''),
      h('div', { class: 'actions' },
        btn('primary', 'copy', 'Copy this version', (e) => copyPrompt(cur2.data.body || '', e.currentTarget)),
        btn('', 'edit', 'Edit', () => { close(); itemForm(sec, cur2); }),
        h('span', { class: 'grow' }),
        btn('', null, 'Close', () => close())),
      h('div', { class: 'col', style: { gap: '9px' } },
        h('div', { class: 'card-h' },
          h('h2', {}, icon('history', 16), 'Version history'),
          h('span', { class: 'small faint' }, vlist.length ? `${vlist.length} older` : 'No older versions yet')),
        vlist.length
          ? h('div', { class: 'vlist' }, vlist.map((v, i) => h('div', { class: 'vrow' },
              h('span', { class: 'vbadge old' }, v.label || `Earlier ${vlist.length - i}`),
              h('span', { class: 'vmeta' },
                h('b', { class: 'clip' }, (v.body || '').trim().split('\n')[0].slice(0, 70) || 'Empty'),
                h('small', {}, 'Saved ' + shortDate(v.savedAt))),
              iconBtn('eye', 'Look at this version', () => showVersion(cur2, v)),
              iconBtn('copy', 'Copy this version', async () => toast((await copyText(v.body || '')) ? 'Copied' : 'Could not copy')),
              btn('sm', 'restore', 'Restore', async () => {
                if (!(await confirmBox(`Make ${v.label || 'this version'} the one in use? The version you have now is kept in the history.`, 'Restore it', false))) return;
                const next = withNewVersion(S.records.get(rec.id), { label: v.label || 'Restored', body: v.body, note: v.note });
                put({ ...S.records.get(rec.id), data: next });
                UI.flash = rec.id; draw(); render(true); toast('Restored');
              }))))
          : h('p', { class: 'hint' }, 'When you edit this prompt and tick “Save as a new version”, the text you have now is kept here so you can go back to it.')));
  };
  draw();
  const close = openModal(d.title || 'Prompt', body, { wide: true, noFocus: true });
  if (openHistory) setTimeout(() => body.querySelector('.vlist')?.scrollIntoView({ block: 'nearest' }), 40);
}
function showVersion(rec, v) {
  openModal(`${rec.data.title} — ${v.label || 'earlier version'}`, h('div', { class: 'form' },
    h('p', { class: 'hint' }, 'Saved ' + shortDate(v.savedAt)),
    h('pre', { class: 'mono', style: { background: 'var(--card-2)', border: '1px solid var(--line-soft)',
      borderRadius: 'var(--r-ctl)', padding: '12px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '0' } }, v.body || ''),
    h('div', { class: 'actions' }, h('span', { class: 'grow' }),
      btn('primary', 'copy', 'Copy', (e) => copyPrompt(v.body || '', e.currentTarget)))), { wide: true, noFocus: true });
}

/* ========================= FILES ========================= */
let uploading = 0;
async function addFiles(files, section) {
  if (!files.length) return;
  uploading += files.length; render(true);
  let ok = 0, last = null;
  for (const f of files) {
    try { last = await uploadFile(f, { section, ...stampBy() }); ok++; }
    catch (e) { toast(`${f.name || 'File'}: ${errorText(e)}`, { bad: true }); }
    uploading--;
  }
  if (last) UI.flash = last.id;
  render(true);
  if (ok) toast(ok === 1 ? `Saved to ${sectionById(section)?.name || 'Pictures & files'}` : `${ok} files saved`);
}
function pickFiles(section) {
  const input = h('input', { type: 'file', multiple: true, hidden: true,
    onchange: () => { addFiles([...input.files], section); input.remove(); } });
  document.body.append(input); input.click();
}
function viewFiles(sec) {
  const list = filesOf(sec.id).sort(byNewest);
  const pics = list.filter(isPicture);
  const drop = h('div', { class: 'drop' + (uploading ? ' over' : ''), onclick: () => pickFiles(sec.id),
    ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); },
    ondragleave: () => drop.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files], sec.id); } },
    h('span', { class: 'drop-ico' }, icon('inbox', 20)),
    h('b', {}, uploading ? `Uploading ${uploading}…` : 'Drop pictures or files here'),
    h('span', { class: 'small muted' }, 'or click to choose, or press Ctrl+V to paste a screenshot'),
    h('span', { class: 'small faint' }, `Big pictures are shrunk for you. Other files up to ${fileSize(maxFileBytes())}.`));
  return h('div', { class: 'page' },
    pageHead(sec, btn('primary', 'plus', 'Add pictures or files', () => pickFiles(sec.id))),
    drop,
    list.length
      ? h('div', { class: 'gallery' }, list.map((f) => h('figure', { class: 'shot' + (UI.selected.has(f.id) ? ' sel' : '') + (UI.flash === f.id ? ' flashed' : ''),
          onclick: () => lightbox(f, pics) },
          selectBox(f.id),
          isPicture(f) ? h('img', { src: thumbUrl(f), alt: f.data.name, loading: 'lazy' })
                       : h('div', { class: 'doc' }, icon('file', 26), h('b', {}, (f.data.name.split('.').pop() || '').slice(0, 5).toUpperCase())),
          h('figcaption', {}, f.data.name))))
      : h('section', { class: 'card' }, emptyState('image', 'Nothing here yet', 'Drop a receipt or screenshot above to keep it with everything else.')));
}
function lightbox(rec, list) {
  let i = Math.max(0, list.findIndex((f) => f.id === rec.id));
  const stage = h('div', { class: 'lb' });
  const draw = () => {
    const f = list.length ? list[i] : rec;
    const name = h('input', { class: 'grow', value: f.data.name, 'aria-label': 'Name', style: { maxWidth: '260px' },
      onchange: () => { if (name.value.trim()) patch(f.id, { name: name.value.trim() }); } });
    fill(stage,
      h('div', { class: 'lb-stage' },
        list.length > 1 && h('button', { class: 'lb-nav', 'aria-label': 'Previous', onclick: () => { i = (i - 1 + list.length) % list.length; draw(); } }, icon('chevL', 22)),
        isPicture(f) ? h('img', { src: fileUrl(f), alt: f.data.name })
                     : h('div', { class: 'doc', style: { width: 'min(400px,80vw)', height: '280px', borderRadius: '14px', color: '#fff', background: '#1b2026' } },
                         icon('file', 44), h('b', {}, f.data.name)),
        list.length > 1 && h('button', { class: 'lb-nav', 'aria-label': 'Next', onclick: () => { i = (i + 1) % list.length; draw(); } }, icon('chevR', 22))),
      h('div', { class: 'lb-bar' }, name,
        h('small', { class: 'muted' }, [fileSize(f.data.size || 0), f.data.w && `${f.data.w}×${f.data.h}`, f.data.by, shortDate(f.data.createdAt)].filter(Boolean).join(', ')),
        h('span', { class: 'grow' }),
        h('a', { class: 'btn', href: fileUrl(f, 1) }, icon('download', 16), h('span', {}, 'Download')),
        f.data.section && btn('', 'move', 'Move', () => { close(); moveDialog([f.id]); }),
        f.data.section && btn('danger', 'trash', 'Delete', () => { close(); trashItems([f.id]); }),
        btn('', null, 'Close', () => close())));
  };
  draw();
  const key = (e) => {
    if (!list.length || /INPUT/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { i = (i + 1) % list.length; draw(); }
    if (e.key === 'ArrowLeft') { i = (i - 1 + list.length) % list.length; draw(); }
  };
  document.addEventListener('keydown', key);
  const close = openModal('Picture', stage, { bare: true, noFocus: true,
    onClose: () => { document.removeEventListener('keydown', key); render(true); } });
}
document.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (!files.length || UI.modals > 0 || !$('#main')) return;
  if ($('#main').querySelector('.board')) return;   // the board handles its own paste
  e.preventDefault();
  const sec = sectionById(UI.view);
  addFiles(files, sec && sec.type === 'files' ? sec.id : 'files');
});
document.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.files?.length || e.defaultPrevented || UI.modals > 0 || !$('#main')) return;
  e.preventDefault();
  const sec = sectionById(UI.view);
  addFiles([...e.dataTransfer.files], sec && sec.type === 'files' ? sec.id : 'files');
});

/* ========================= BOARD ========================= */
/* The board keeps its own tool, selection and zoom, so it is built once per tab and
   reused across re-renders instead of being thrown away and rebuilt. */
const boardCache = new Map();
function viewBoard(sec) {
  const cached = boardCache.get(sec.id);
  if (cached) { cached.redraw(); return h('div', { class: 'page flush' }, cached); }
  const board = renderBoard(sec, {
    me: UI.me,
    toast,
    upload: (f) => uploadFile(f, { section: '', ...stampBy() }),
    openPicker: (onPick) => {
      const choices = [...itemsOf('plans'), ...itemsOf('research'), ...itemsOf('expenses').slice(0, 40)];
      const close = openModal('Link something you already saved', h('div', { class: 'form' },
        choices.length
          ? h('ul', { class: 'rows linky' }, choices.slice(0, 60).map((r) => {
              const s = sectionById(r.data.section);
              return h('li', { onclick: () => { close(); onPick(r); } },
                icon(s ? s.icon : 'file', 17),
                h('span', { class: 'rowmain' }, h('b', { class: 'clip' }, r.data.title || 'Untitled'),
                  h('small', {}, s ? s.name : '')),
                r.data.amount != null && h('span', { class: 'amt' }, fmt(r.data.amount)));
            }))
          : h('p', { class: 'hint' }, 'Nothing to link yet. Add something to Want to buy or Notes first.')), { noFocus: true });
    },
  });
  boardCache.set(sec.id, board);
  return h('div', { class: 'page flush' }, board);
}

/* ========================= SEARCH ========================= */
function viewSearch() {
  const q = UI.q.trim();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const textOf = (r) => (r.kind === 'file'
    ? [r.data.name, r.data.by]
    : [r.data.title, r.data.note, r.data.body, r.data.category, r.data.benefit, r.data.link, r.data.amount, r.data.date, r.data.by, r.data.version])
    .filter((v) => v != null).join(' ').toLowerCase();
  const hits = [...live('item'), ...live('file').filter((r) => r.data.section)]
    .filter((r) => { const t = textOf(r); return words.every((w) => t.includes(w)); });
  const groups = sections().map((s) => ({ s, rows: hits.filter((r) => r.data.section === s.id).sort(byNewest) }))
    .filter((g) => g.rows.length);
  return h('div', { class: 'page' },
    h('div', { class: 'phead' }, h('div', { class: 'col' },
      h('h1', {}, icon('search', 19), `Results for “${q}”`),
      h('p', { class: 'phead-sub' }, hits.length === 1 ? '1 thing found' : `${hits.length} things found`))),
    !hits.length
      ? h('section', { class: 'card' }, emptyState('search', 'Nothing found', 'Try a shorter word, or check the spelling.'))
      : groups.map((g) => h('section', { class: 'card' },
          h('div', { class: 'card-h' }, h('h2', {}, icon(g.s.icon, 16), `${g.s.name} (${g.rows.length})`)),
          h('ul', { class: 'rows linky' }, g.rows.slice(0, 40).map((r) => {
            const title = r.kind === 'file' ? r.data.name : r.data.title || 'Untitled';
            const extra = r.kind === 'file' ? fileSize(r.data.size || 0)
              : (r.data.note || r.data.benefit || r.data.body || '').replace(/\s+/g, ' ').slice(0, 90);
            return h('li', { onclick: () => openRecord(r) },
              r.kind === 'file' && isPicture(r)
                ? h('img', { src: thumbUrl(r), alt: '', style: { width: '30px', height: '30px', borderRadius: '8px', objectFit: 'cover' } })
                : h('span', { class: 'dirdot', 'data-tone': 'plain' }, icon(g.s.icon, 14)),
              h('span', { class: 'rowmain' },
                h('b', { class: 'clip' }, mark(title, q)),
                h('small', { class: 'clip' }, [r.data.date && shortDate(r.data.date), extra].filter(Boolean).join(', '))),
              r.data.amount != null && h('span', { class: 'amt' }, fmt(r.data.amount)));
          })))));
}

/* ========================= TRASH ========================= */
function viewTrash() {
  const list = [...S.records.values()]
    .filter((r) => r.deleted && r.kind !== 'section' && !r.data.trashedWith && !String(r.data.section || '').startsWith('_'))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const withKids = (r) => [r.id, ...[...S.records.values()].filter((f) => f.deleted && f.data.trashedWith === r.id).map((f) => f.id)];
  const purge = async (ids) => {
    try {
      await flush();
      const res = await api('POST', 'purge', { ids });
      res.removed.forEach((id) => S.records.delete(id));
      render(true); toast('Deleted for good');
    } catch (e) { toast(errorText(e), { bad: true }); }
  };
  return h('div', { class: 'page' },
    pageHead({ icon: 'trash', name: 'Trash', hint: 'Deleted things wait here for 30 days, then go for good.' },
      list.length > 0 && btn('danger', 'trash', 'Empty the trash', async () => {
        if (await confirmBox(`Delete all ${list.length} things for good? This cannot be undone.`, 'Delete for good')) purge(list.flatMap(withKids));
      })),
    !list.length
      ? h('section', { class: 'card' }, emptyState('check', 'The trash is empty', 'Deleted things come here first, so nothing is lost by accident.'))
      : h('section', { class: 'card flush' }, h('ul', { class: 'rows' }, list.map((r) => {
          const sec = sectionById(r.data.section) || { icon: 'clip', name: r.kind === 'board' ? 'Board' : 'Attachment' };
          return h('li', { style: { paddingInline: 'var(--pad-card)' } },
            h('span', { class: 'dirdot', 'data-tone': 'plain' }, icon(sec.icon, 14)),
            h('span', { class: 'rowmain' },
              h('b', { class: 'clip' }, r.kind === 'file' ? r.data.name : r.data.title || r.data.text || 'Untitled'),
              h('small', {}, `From ${sec.name}, deleted ${shortDate(r.updatedAt)}`)),
            btn('sm', 'undo', 'Put back', () => {
              withKids(r).forEach((id) => {
                const x = S.records.get(id);
                if (x.data.trashedWith) put({ ...x, data: { ...x.data, trashedWith: null }, deleted: 0 });
                else setDeleted(id, 0);
              });
              render(true); toast(`Put back in ${sec.name}`);
            }),
            btn('sm danger quiet', null, 'Delete for good', async () => {
              if (await confirmBox('Delete this for good? This cannot be undone.', 'Delete for good')) purge(withKids(r));
            }));
        }))));
}

/* ========================= SETTINGS ========================= */
function askName() {
  const form = h('form', { class: 'form', onsubmit: (e) => {
    e.preventDefault();
    UI.me = form.me.value.trim();
    localStorage.setItem('lv_name', UI.me || ' ');
    close(); render(true);
  } },
    h('p', { class: 'hint' }, 'So your team can see who added what. Asked once on this device.'),
    h('label', { class: 'field' }, h('span', {}, 'Your name'), h('input', { name: 'me', maxlength: '30', autocomplete: 'name' })),
    h('div', { class: 'actions' }, h('span', { class: 'grow' }), h('button', { class: 'btn primary', type: 'submit' }, 'Continue')));
  const close = openModal('What is your name?', form,
    { onClose: () => { if (!localStorage.getItem('lv_name')) localStorage.setItem('lv_name', ' '); } });
}
function newTabDialog(existing) {
  let type = existing ? existing.type : 'notes';
  let ico = existing ? existing.icon : 'folder';
  const kinds = h('div', { class: 'col', style: { gap: '6px' } });
  const icons = h('div', { class: 'iconpick' });
  const draw = () => {
    fill(kinds, TAB_KINDS.map((k) => h('button', { type: 'button', class: 'nav' + (type === k.type ? ' on' : ''),
      onclick: () => { type = k.type; draw(); } }, icon(k.icon, 18),
      h('span', { class: 'grow col', style: { alignItems: 'flex-start' } },
        h('b', {}, k.title), h('small', { style: { opacity: .8 } }, k.text)))));
    fill(icons, TAB_ICONS.map((n) => h('button', { type: 'button', class: ico === n ? 'on' : '', 'aria-label': n,
      onclick: () => { ico = n; draw(); } }, icon(n, 18))));
  };
  draw();
  const form = h('form', { class: 'form', onsubmit: (e) => {
    e.preventDefault();
    const name = form.name.value.trim(); if (!name) return;
    const id = existing ? existing.id : newId('tab');
    const old = existing ? S.records.get(existing.id).data : { order: Date.now(), createdAt: new Date().toISOString() };
    put({ id, kind: 'section', data: { ...old, name, icon: ico, type: existing ? existing.type : type } });
    close(); if (!existing) UI.view = id;
    render(true); toast(existing ? 'Tab changed' : `Tab “${name}” added`);
  } },
    h('label', { class: 'field' }, h('span', {}, 'Name of the tab'),
      h('input', { name: 'name', required: true, maxlength: '28', value: existing ? existing.name : '', placeholder: 'Clients, Suppliers, Ideas' })),
    !existing && h('div', { class: 'field' }, h('span', {}, 'What will you keep in it?'), kinds),
    h('div', { class: 'field' }, h('span', {}, 'Pick an icon'), icons),
    h('div', { class: 'actions' }, h('span', { class: 'grow' }),
      btn('', null, 'Cancel', () => close()),
      h('button', { class: 'btn primary', type: 'submit' }, existing ? 'Save' : 'Add tab')));
  const close = openModal(existing ? 'Change tab' : 'Add a new tab', form);
}
function viewSettings() {
  const row = (title, text, ...controls) => h('div', { class: 'setrow' },
    h('div', { class: 'settext' }, h('b', {}, title), text && h('small', {}, text)),
    h('div', { class: 'setctl' }, controls));
  const saveSetting = async (body, msg) => {
    try {
      const r = await api('POST', 'settings', body);
      S.settings = { ...S.settings, ...r.settings }; S.feed = r.feed;
      document.title = S.settings.siteName;
      applyAppearance(); render(true); toast(msg);
    } catch (e) { toast(errorText(e), { bad: true }); }
  };
  const theme = localStorage.getItem('lv_theme') || 'system';
  const density = localStorage.getItem('lv_density') || 'comfortable';
  const custom = sections().filter((s) => s.custom);
  const accent = S.settings.accent || '#2d7ff9';

  /* accent picker with a live contrast report */
  const hexInput = h('input', { type: 'text', value: accent, maxlength: '7', class: 'short', 'aria-label': 'Accent colour as hex' });
  const colorInput = h('input', { type: 'color', value: accent, 'aria-label': 'Pick an accent colour', style: { width: '52px' } });
  const report = h('p', { class: 'small' });
  const checkAccent = (hex, commit) => {
    const c = oklch(hex);
    if (!c) { report.textContent = 'That is not a colour code. Use something like #2d7ff9.'; report.style.color = 'var(--neg)'; return; }
    const warn = [];
    if (isPurple(hex)) warn.push('purple shades read as a template default — pick a blue, teal, green or warm tone instead');
    const onWhite = contrast(hex, '#ffffff'), onDark = contrast(hex, '#0b0c0e');
    const best = Math.max(onWhite, onDark);
    report.style.color = warn.length ? 'var(--warn)' : 'var(--muted)';
    report.textContent = `Hue ${Math.round(c.h)}°. Contrast against white ${onWhite.toFixed(2)}:1, against the dark background ${onDark.toFixed(2)}:1.`
      + (best < 3 ? ' Too faint for buttons — pick a deeper tone.' : '')
      + (warn.length ? ' ' + warn[0] + '.' : '');
    if (commit) saveSetting({ accent: hex }, 'Accent colour saved');
  };
  checkAccent(accent, false);
  hexInput.addEventListener('input', () => { const v = hexInput.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { const hex = v.startsWith('#') ? v : '#' + v; colorInput.value = hex; checkAccent(hex, false); } });
  hexInput.addEventListener('change', () => { const v = hexInput.value.trim(); const hex = v.startsWith('#') ? v : '#' + v; if (/^#[0-9a-f]{6}$/i.test(hex)) checkAccent(hex, true); });
  colorInput.addEventListener('input', () => { hexInput.value = colorInput.value; checkAccent(colorInput.value, false); });
  colorInput.addEventListener('change', () => checkAccent(colorInput.value, true));

  const backups = h('div', { class: 'chips' }, h('span', { class: 'small muted' }, 'Loading…'));
  api('GET', 'backups').then((r) => fill(backups, r.backups.length
    ? r.backups.map((b) => h('a', { class: 'chip', href: `/api/backups/${b.day}` }, icon('download', 14), shortDate(b.day)))
    : h('span', { class: 'small muted' }, 'The first copy is made the day after you add something.')))
    .catch(() => fill(backups, h('span', { class: 'small muted' }, 'Could not load.')));

  const pwErr = h('p', { class: 'field-err' });
  const pwForm = h('form', { class: 'col', style: { gap: '12px', maxWidth: '420px' }, onsubmit: async (e) => {
    e.preventDefault(); pwErr.textContent = '';
    if (pwForm.next.value !== pwForm.again.value) { pwErr.textContent = 'The two new passwords are not the same.'; return; }
    try { await api('POST', 'password', { current: pwForm.current.value, next: pwForm.next.value }); pwForm.reset(); toast('Password changed. Other devices were logged out.'); }
    catch (ex) { pwErr.textContent = errorText(ex); }
  } },
    passwordField('current', 'Current password', 'current-password'),
    passwordField('next', 'New password', 'new-password'),
    passwordField('again', 'New password once more', 'new-password'),
    pwErr, h('div', {}, h('button', { class: 'btn primary', type: 'submit' }, 'Change password')));

  const restore = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const file = restore.files[0]; restore.value = ''; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'teamhub' || !Array.isArray(data.records)) throw new Error('bad');
      if (!(await confirmBox(`Bring back ${data.records.length} things from this backup? Things that still exist are replaced by the backup's version.`, 'Bring back', false))) return;
      await flush();
      for (let i = 0; i < data.records.length; i += 150) {
        await api('POST', 'save', { force: true, records: data.records.slice(i, i + 150).map((r) => ({ id: r.id, kind: r.kind, data: r.data, deleted: r.deleted })) });
      }
      await loadAll(); render(true); toast('Backup brought back');
    } catch { toast('That file is not a backup from this app.', { bad: true }); }
  } });

  return h('div', { class: 'page narrow' },
    pageHead({ icon: 'sliders', name: 'Settings', hint: '' }),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'You')),
      row('Your name', 'Shown next to what you add.',
        h('input', { value: UI.me.trim(), maxlength: '30', 'aria-label': 'Your name',
          onchange: (e) => { UI.me = e.target.value.trim(); localStorage.setItem('lv_name', UI.me || ' '); render(true); toast('Name saved'); } })),
      row('Colours', 'Light, dark, or the same as your device.',
        h('div', { class: 'segment' }, [['light', 'sun', 'Light'], ['dark', 'moon', 'Dark'], ['system', 'monitor', 'System']].map(([v, ic, lb]) =>
          h('button', { type: 'button', class: theme === v ? 'on' : '', onclick: () => { localStorage.setItem('lv_theme', v); applyAppearance(); render(true); } },
            icon(ic, 15), lb)))),
      row('Density', 'How tight the spacing is on a big screen.',
        h('div', { class: 'segment' }, [['comfortable', 'Comfortable'], ['compact', 'Compact']].map(([v, lb]) =>
          h('button', { type: 'button', class: density === v ? 'on' : '', onclick: () => { localStorage.setItem('lv_density', v); applyAppearance(); render(true); } }, lb))))),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, icon('palette', 16), 'Accent colour')),
      h('p', { class: 'hint' }, 'One colour runs through buttons, the active tab, charts and the logo. Everything else stays neutral.'),
      h('div', { class: 'swatches' }, ACCENTS.map((a) =>
        h('button', { class: 'swatch' + (a.hex.toLowerCase() === accent.toLowerCase() ? ' on' : ''), style: { background: a.hex },
          title: a.name, 'aria-label': a.name,
          onclick: () => { hexInput.value = a.hex; colorInput.value = a.hex; checkAccent(a.hex, true); } },
          a.hex.toLowerCase() === accent.toLowerCase() ? icon('check', 15) : null))),
      row('Your own colour', 'Any colour code works. The check below keeps text readable.', colorInput, hexInput),
      report),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'This app')),
      row('Name of the app', 'Shown in the sidebar and on the login page.',
        h('input', { value: S.settings.siteName, maxlength: '40', 'aria-label': 'App name',
          onchange: (e) => saveSetting({ siteName: e.target.value }, 'Name saved') })),
      row('Money sign', 'Shown before every amount.',
        h('input', { value: S.settings.currency, maxlength: '6', class: 'short', 'aria-label': 'Money sign',
          onchange: (e) => saveSetting({ currency: e.target.value }, 'Money sign saved') }))),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'Your own tabs')),
      custom.length
        ? custom.map((s) => row(s.name, TAB_KINDS.find((k) => k.type === s.type)?.title,
            btn('sm', 'edit', 'Rename', () => newTabDialog(s)),
            btn('sm danger quiet', 'trash', 'Remove', async () => {
              const n = navCount(s);
              if (n) return toast(`This tab still holds ${n} ${n === 1 ? 'thing' : 'things'}. Move or delete them first.`, { bad: true });
              if (await confirmBox(`Remove the tab “${s.name}”?`, 'Remove tab')) { setDeleted(s.id, 1); render(true); }
            })))
        : h('p', { class: 'hint' }, 'You have not added any tabs of your own yet.'),
      h('div', {}, btn('', 'plus', 'Add a tab', () => newTabDialog()))),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'Safety copies')),
      row('Download everything now', 'One file with every row, note and prompt.',
        h('a', { class: 'btn', href: '/api/export' }, icon('download', 16), h('span', {}, 'Download backup'))),
      row('Automatic daily copies', 'Made on every day the app is used. The last 14 are kept.', backups),
      row('Bring back from a file', 'Use a backup you downloaded here before.', restore,
        btn('', 'undo', 'Choose a file', () => restore.click()))),
    // Which build is actually live. The answer to "did my deploy go through?"
    // should be on the screen, not guessed at from the colours.
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'This install')),
      row('Version running', 'If this does not match what you just deployed, the page is still the old one: reload once.',
        h('span', { class: 'pill', 'data-tone': 'plain', id: 'buildtag' }, BUILD))),
    recoveryCard(),
    h('section', { class: 'card' },
      h('div', { class: 'card-h' }, h('h2', {}, 'Password and sign-in')),
      pwForm,
      row('Log out', 'On this device only.',
        btn('', 'logout', 'Log out', async () => { await flush(); await api('POST', 'logout'); boot(); })),
      row('Log out everywhere', 'Use this if a phone or laptop is lost.',
        btn('danger quiet', null, 'Log out everywhere', async () => {
          if (await confirmBox('Log out every device except this one?', 'Log out everywhere')) {
            await api('POST', 'signout-everywhere'); toast('All other devices were logged out');
          }
        }))));
}

boot();
