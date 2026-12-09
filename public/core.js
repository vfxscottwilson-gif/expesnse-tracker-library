export const BUILD = 'V8';
/* Shared building blocks: DOM, icons, logo, colour maths, server calls, the store, uploads. */

// ---------- DOM (never innerHTML with user text) ----------
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  let value;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'value') value = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, val] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, val) : (el.style[p] = val);
    } else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (typeof v === 'boolean') el[k] = v;
    else el.setAttribute(k, v);
  }
  append(el, kids);
  if (value !== undefined) el.value = value;
  return el;
}
function append(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
}
export function fill(el, ...kids) { el.replaceChildren(); append(el, kids); return el; }
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- icons: one set, 24px grid, currentColor, outline ----------
const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  home:'M3 10.6 12 3.4l9 7.2|M5.4 9.4V20h13.2V9.4|M9.8 20v-5.6h4.4V20',
  in:'M12 3.6v11.2|M7.4 10.2 12 14.8l4.6-4.6|M4 20.4h16',
  out:'M12 14.8V3.6|M7.4 8.2 12 3.6l4.6 4.6|M4 20.4h16',
  pie:'M12 3.2a8.8 8.8 0 1 0 8.8 8.8H12z|M15.4 3.9A8.8 8.8 0 0 1 20.1 8.6h-4.7z',
  cart:'M2.8 4.2h2.4l2.1 10.1h10.1L19.6 7H6.6|M9.2 19.2a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 1 0-2.2 0|M15.8 19.2a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 1 0-2.2 0',
  note:'M6 3.2h8.6L19 7.6v13.2H6z|M14 3.4v4.4h4.6|M9 13h6.2|M9 16.8h4.4',
  image:'M3.6 5h16.8v14H3.6z|M3.6 16.2 8.4 11.4l3.9 3.9 2.9-2.9 5.2 5.2|M8.2 9.4a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  spark:'M11 3.2 13 9l5.8 2-5.8 2-2 5.8-2-5.8L3.2 11 9 9z|M18.4 15.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  board:'M3.4 4.6h17.2v12.2H3.4z|M8.4 8.4h3.4v4.6H8.4z|M14.4 8.4h2.4v2.6h-2.4z|M12 16.8v3|M9 19.8h6',
  search:'M11 4.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 1 0 0-13.6|M19.8 19.8l-3.9-3.9',
  plus:'M12 5.2v13.6|M5.2 12h13.6', x:'M6.3 6.3 17.7 17.7|M17.7 6.3 6.3 17.7',
  check:'M5 12.4 9.6 17 19 7.6', minus:'M5.2 12h13.6',
  chevL:'M14.6 5.4 8 12l6.6 6.6', chevR:'M9.4 5.4 16 12l-6.6 6.6',
  chevD:'M5.6 9.2 12 15.4l6.4-6.2', chevU:'M5.6 14.8 12 8.6l6.4 6.2',
  arrowUR:'M7.4 16.6 16.6 7.4|M9.4 7.4h7.2v7.2',
  arrowR:'M4.6 12h14.2|M13.4 6.4 19 12l-5.6 5.6',
  up:'M12 18.8V5.4|M6.4 11 12 5.4 17.6 11', down:'M12 5.2v13.4|M6.4 13 12 18.6 17.6 13',
  download:'M12 3.8v10.8|M7.4 10.6 12 15.2l4.6-4.6|M4.6 19.8h14.8',
  upload:'M12 15.2V4.4|M7.4 9 12 4.4 16.6 9|M4.6 19.8h14.8',
  move:'M4 12h13.4|M12.6 6.4 18.6 12l-6 5.6',
  edit:'M4 20h4.2L19.4 8.8l-4.2-4.2L4 15.8z|M13.4 6.4l4.2 4.2',
  copy:'M8.6 8.6h11.2v11.2H8.6z|M15.4 8.4V4.2H4.2v11.2h4.2',
  key:'M15.3 3.8a5 5 0 1 0-4.1 8.6L4 19.6v2.6h3.4v-2.2h2.2v-2.2h2.2l1.6-1.6a5 5 0 0 0 1.9-12.4|M16.6 7.8v.1',
  help:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M9.3 9.3a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.8-2.7 2.8|M12 17v.1',
  link:'M10.4 7.6H9.2a4.4 4.4 0 0 0 0 8.8h1.2|M13.6 7.6h1.2a4.4 4.4 0 0 1 0 8.8h-1.2|M8.9 12h6.2',
  linkDiag:'M10 14.2a4.1 4.1 0 0 0 5.8 0l3-3a4.1 4.1 0 0 0-5.8-5.8l-1 1|M14 9.8a4.1 4.1 0 0 0-5.8 0l-3 3a4.1 4.1 0 0 0 5.8 5.8l1-1',
  gift:'M4.2 11h15.6v9H4.2z|M3 7h18v4H3z|M12 7v13|M12 7c-1.5-4-6.2-3.6-5.2 0|M12 7c1.5-4 6.2-3.6 5.2 0',
  clip:'M19.8 11.6 12.6 18.8a4.9 4.9 0 0 1-7-7l7.4-7.3a3.3 3.3 0 0 1 4.7 4.7L10.3 16.6a1.7 1.7 0 0 1-2.4-2.4l6.6-6.6',
  file:'M6 3.2h8.6L19 7.6v13.2H6z|M14 3.4v4.4h4.6',
  folder:'M3.2 5.8h6.2l2 2.6h9.4v11.4H3.2z',
  menu:'M4 7h16|M4 12h16|M4 17h16',
  undo:'M9 6 4.2 10.8 9 15.6|M4.2 10.8h9.4a5.6 5.6 0 0 1 0 11.2h-2.2',
  redo:'M15 6l4.8 4.8L15 15.6|M19.8 10.8h-9.4a5.6 5.6 0 0 0 0 11.2h2.2',
  star:'M12 3.6 14.6 9l5.9.8-4.3 4.1 1 5.8L12 17l-5.2 2.7 1-5.8L3.5 9.8 9.4 9z',
  eye:'M2.6 12S6.2 5.8 12 5.8 21.4 12 21.4 12 17.8 18.2 12 18.2 2.6 12 2.6 12z|M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5',
  eyeOff:'M4 4l16 16|M9.9 5.9A8.5 8.5 0 0 1 12 5.8c5.8 0 9.4 6.2 9.4 6.2a16 16 0 0 1-3 3.6|M6.5 7.9A15.6 15.6 0 0 0 2.6 12S6.2 18.2 12 18.2a8.7 8.7 0 0 0 3.3-.6|M10.3 10.4a2.5 2.5 0 0 0 3.4 3.4',
  refresh:'M20 11a8 8 0 0 0-14.4-4L4 9|M4 4.4V9h4.6|M4 13a8 8 0 0 0 14.4 4L20 15|M20 19.6V15h-4.6',
  chat:'M4 5h16v11H9l-5 4z', bot:'M6 8.2h12v10H6z|M12 4.2v4|M9.4 12.4v1.6|M14.6 12.4v1.6|M3 12v3|M21 12v3',
  alert:'M12 4 2.6 20h18.8z|M12 10.2v4.4|M12 17.4v.1',
  lock:'M6 10.8h12v9.4H6z|M8.6 10.8V8a3.4 3.4 0 0 1 6.8 0v2.8',
  mail:'M3.4 5.6h17.2v12.8H3.4z|M3.4 6.4 12 12.6l8.6-6.2',
  calendar:'M4 6h16v14H4z|M4 10h16|M8 3.2v5|M16 3.2v5',
  clock:'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 1 0 0-17.6|M12 7v5.2l3.4 2',
  users:'M9 11a3.4 3.4 0 1 0 0-6.8A3.4 3.4 0 0 0 9 11|M2.6 20c.5-3.9 3-5.9 6.4-5.9s5.9 2 6.4 5.9|M16 4.4a3.4 3.4 0 0 1 0 6.4|M17.9 14.4c2 .8 3.2 2.6 3.5 5.6',
  box:'M3.6 8 12 3.6 20.4 8v8L12 20.4 3.6 16z|M3.6 8 12 12.4 20.4 8|M12 12.4v8',
  tag:'M3.4 12V4h8l9.2 9.2-8 8z|M7.6 8.4v.1',
  target:'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 1 0 0-17.6|M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8|M12 11.9v.2',
  bulb:'M9.2 18h5.6|M10.2 20.8h3.6|M8.6 14.4a5.8 5.8 0 1 1 6.8 0c-.8.7-1 1.5-1 2.4h-4.8c0-.9-.2-1.7-1-2.4z',
  phone:'M5.2 4.2h3.8l1.5 4.4-2 1.5a11.8 11.8 0 0 0 5.4 5.4l1.5-2 4.4 1.5v3.8c0 1-1 1.5-2 1.4C10.4 19.6 4.4 13.6 3.8 6.2c-.1-1 .4-2 1.4-2z',
  bank:'M3 9.4 12 4l9 5.4|M4 10h16|M6.4 10v7.6|M10.1 10v7.6|M13.9 10v7.6|M17.6 10v7.6|M3 19.8h18',
  book:'M5 4.2h13v15.6H5z|M9 4.4v15.4|M12 8.6h3',
  chart:'M4 20V4.4|M4 20h16|M8 16.4v-3.8|M12 16.4V8.6|M16 16.4v-5.8',
  receipt:'M6 3.2h12v17.6l-3-1.9-3 1.9-3-1.9-3 1.9z|M9 8.4h6|M9 12.4h6',
  sun:'M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 1 0 0-7.6|M12 2.6v1.8|M12 19.6v1.8|M2.6 12h1.8|M19.6 12h1.8|M5.4 5.4l1.3 1.3|M17.3 17.3l1.3 1.3|M5.4 18.6l1.3-1.3|M17.3 6.7l1.3-1.3',
  moon:'M20.2 14.6A8.4 8.4 0 1 1 9.6 4.2a7 7 0 0 0 10.6 10.4z',
  monitor:'M3.4 5h17.2v11H3.4z|M8.6 20h6.8|M12 16.2V20',
  inbox:'M4 13.2 6.4 5h11.2L20 13.2v6.2H4z|M4 13.4h4.8l1 2.4h4.4l1-2.4H20',
  logout:'M10 4.2H5v15.6h5|M14.4 8.2 18.4 12l-4 3.8|M18.2 12H9.2',
  wallet:'M4 7.2h13.6a2 2 0 0 1 2 2v9.2H4z|M4 7.2V5h12.2v2.2|M15.6 13.4v.1',
  trash:'M4 7h16|M9.4 7V4.2h5.2V7|M6 7l1 13h10l1-13|M10.2 11v5|M13.8 11v5',
  sliders:'M4 6.4h8.6|M16.6 6.4h3.4|M4 12h3|M11 12h9|M4 17.6h10.8|M18.8 17.6h1.2|M14.6 4.4v4|M9 10v4|M16.8 15.6v4',
  grid:'M4 4h7v7H4z|M13 4h7v7h-7z|M4 13h7v7H4z|M13 13h7v7h-7z',
  layers:'M12 3.6 3.6 8 12 12.4 20.4 8z|M3.6 12.4 12 16.8l8.4-4.4|M3.6 16.6 12 21l8.4-4.4',
  sticky:'M4.4 4.4h15.2v10.2l-5 5H4.4z|M19.4 14.4h-5v5',
  square:'M4.4 4.4h15.2v15.2H4.4z', circle:'M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 1 0 0-16.8',
  arrow:'M4 18 20 6|M12.6 6H20v7.4', textT:'M5 5.4h14|M12 5.6v13|M9 18.6h6',
  frame:'M7 3.4v17.2|M17 3.4v17.2|M3.4 7h17.2|M3.4 17h17.2',
  hand:'M8 12V6.6a1.4 1.4 0 0 1 2.8 0V12|M10.8 11V5.4a1.4 1.4 0 0 1 2.8 0V11|M13.6 11.4V7a1.4 1.4 0 0 1 2.8 0v6.4|M16.4 10.4a1.4 1.4 0 0 1 2.8 0v4c0 3.4-2.4 6-6 6-3 0-4.2-1.2-5.6-3L5 13.6a1.5 1.5 0 0 1 2.4-1.8L8 12.6',
  zoomIn:'M10.8 4a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 1 0 0-13.6|M19.8 19.8l-4-4|M8.2 10.8h5.2|M10.8 8.2v5.2',
  zoomOut:'M10.8 4a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 1 0 0-13.6|M19.8 19.8l-4-4|M8.2 10.8h5.2',
  fit:'M4 8.4V4h4.4|M19.6 8.4V4h-4.4|M4 15.6V20h4.4|M19.6 15.6V20h-4.4',
  dupe:'M8.6 8.6h11.2v11.2H8.6z|M15.4 8.4V4.2H4.2v11.2h4.2|M11.4 12h5.6|M14.2 9.2v5.6',
  palette:'M12 3.4a8.6 8.6 0 1 0 0 17.2c1.2 0 1.8-.8 1.8-1.7 0-1.4-1.3-1.8-1.3-3 0-.9.7-1.6 1.6-1.6h1.6a4.9 4.9 0 0 0 4.9-4.9c0-3.4-3.8-6-8.6-6|M7.4 11.4v.1|M10 7.8v.1|M14.6 7.6v.1',
  history:'M3.6 11.6a8.4 8.4 0 1 1 2.6 6|M3.4 20v-4.6h4.6|M12 7.6V12l3.2 1.9',
  restore:'M9 6 4.2 10.8 9 15.6|M4.2 10.8h9.4a5.6 5.6 0 0 1 0 11.2h-2.2|M14 3.6h6|M17 1.4v4.4',
  info:'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 1 0 0-17.6|M12 11v5.4|M12 7.8v.1',
  filter:'M3.6 5.4h16.8l-6.6 7.6v5.4l-3.6 2v-7.4z',
  dots:'M6 12v.1|M12 12v.1|M18 12v.1',
  external:'M14 4h6v6|M20 4l-8.4 8.4|M18 14v5.6H4.4V6h5.6',
};
export const ICON_NAMES = Object.keys(ICONS);
export function icon(name, size = 18, cls = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'ico ' + cls); s.setAttribute('aria-hidden', 'true');
  for (const d of (ICONS[name] || ICONS.folder).split('|')) {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p);
  }
  return s;
}
export function svgEl(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  return e;
}

// ---------- the app mark ----------
// A traced vector of the supplied artwork: three figures, the middle one with
// its arms over the other two. Rendered against the original it matches 99% of
// the pixels. Drawn on a 47.3 x 61 grid, sized by height everywhere.
const MARK_D = ''
  + 'M22.5 60.7C21.5 60.1 21.2 60.0 21.0 60.0C20.9 60.0 20.4 59.5 19.8 58.9'
  + 'C17.9 56.9 17.9 56.9 17.9 47.6C17.9 36.9 17.9 37.0 20.8 34.6C21.7 33.9 26.1 33.8 26.7 34.4'
  + 'C26.9 34.6 27.3 34.8 27.6 35.0C28.3 35.3 29.0 36.4 29.6 38.0C30.2 39.7 30.3 53.9 29.7 56.1'
  + 'C29.1 58.0 27.8 59.8 26.5 60.1C26.1 60.1 25.6 60.4 25.4 60.5C24.7 61.0 23.1 61.0 22.5 60.7Z'
  + 'M6.3 51.2C6.3 51.2 5.8 51.1 5.4 51.1C4.9 51.0 4.4 50.9 4.2 50.7C3.9 50.6 3.5 50.3 3.2 50.1'
  + 'C2.7 49.8 2.2 49.3 1.6 48.4C1.5 48.2 1.3 47.8 1.3 47.4C1.2 47.0 1.0 46.5 0.9 46.2'
  + 'C0.6 45.6 0.5 38.7 0.8 37.9C0.9 37.7 1.1 37.1 1.3 36.5C1.6 35.4 2.0 34.9 3.4 33.6'
  + 'C3.9 33.2 4.1 33.1 4.9 33.0C5.3 32.9 6.4 32.7 7.2 32.5C8.1 32.3 9.2 32.1 9.8 32.0'
  + 'C10.7 32.0 11.0 31.9 11.3 31.7C11.5 31.5 12.0 31.3 12.3 31.1C13.5 30.5 16.2 27.9 16.4 27.1'
  + 'C16.5 26.8 16.7 26.4 16.9 26.1C17.3 25.5 17.4 25.1 17.5 23.7C17.5 23.1 17.6 22.3 17.7 22.1'
  + 'C17.8 21.8 18.0 21.0 18.2 20.3C18.3 19.6 18.5 18.9 18.6 18.7C19.2 17.8 19.8 17.2 20.1 17.0'
  + 'C20.2 17.0 20.6 16.7 20.8 16.5C21.2 16.2 21.4 16.1 22.2 16.0C22.7 15.9 23.3 15.8 23.4 15.7'
  + 'C23.7 15.6 24.1 15.6 25.0 15.9C25.2 15.9 25.7 16.0 25.9 16.0C26.2 16.0 26.6 16.2 27.1 16.5'
  + 'C27.5 16.8 27.9 17.0 27.9 17.0C28.1 17.0 29.3 18.7 29.4 19.2C29.5 19.4 29.7 20.0 29.9 20.4'
  + 'C30.2 21.1 30.3 21.3 30.3 22.1C30.3 23.9 30.5 25.2 30.9 26.0C31.1 26.4 31.3 26.9 31.4 27.2'
  + 'C31.7 28.1 33.4 30.1 34.9 31.1C35.2 31.4 35.5 31.7 35.6 31.7C35.6 31.8 35.9 31.9 36.3 32.0'
  + 'C36.7 32.1 37.3 32.4 37.8 32.6C38.5 33.0 38.6 33.0 40.2 33.0C42.0 33.0 42.5 33.1 42.9 33.6'
  + 'C43.1 33.8 43.4 33.9 43.6 33.9C44.3 34.1 46.2 36.3 46.3 37.0C46.4 37.3 46.4 37.8 46.5 38.3'
  + 'C46.9 41.0 46.6 47.3 46.0 48.0C45.9 48.2 45.6 48.6 45.5 49.0C45.3 49.4 45.0 49.7 44.8 49.9'
  + 'C44.5 50.0 44.1 50.3 43.8 50.5C42.9 51.1 41.4 51.3 39.5 51.1C38.8 51.1 38.2 51.0 38.1 51.0'
  + 'C37.7 51.0 35.5 49.0 35.4 48.4C35.3 48.2 35.1 47.8 34.9 47.5C34.5 46.9 34.5 46.9 34.4 41.8'
  + 'C34.3 36.7 34.3 36.7 33.9 36.0C33.7 35.6 33.5 35.0 33.4 34.7C33.3 34.4 33.1 33.8 32.8 33.5'
  + 'C32.6 33.2 32.4 32.8 32.4 32.8C32.4 32.4 30.1 30.3 29.3 30.0C28.9 29.8 28.5 29.6 28.5 29.5'
  + 'C28.5 29.3 27.8 29.0 26.8 28.9C26.3 28.9 25.6 28.8 25.3 28.6C24.6 28.3 23.0 28.3 22.0 28.6'
  + 'C21.6 28.8 20.9 28.9 20.4 29.0C19.9 29.0 19.5 29.1 19.2 29.3C19.0 29.5 18.6 29.7 18.3 29.9'
  + 'C17.7 30.2 16.8 31.0 16.0 31.9C15.6 32.2 15.1 32.7 14.9 33.0C14.6 33.3 14.4 33.5 14.3 33.9'
  + 'C14.3 34.2 14.1 34.5 14.0 34.7C13.4 35.4 13.4 35.6 13.3 40.8C13.2 46.3 12.9 47.9 11.7 49.1'
  + 'C11.5 49.3 11.3 49.6 11.3 49.6C11.3 49.7 10.6 50.3 9.8 50.8C9.6 50.9 9.2 51.0 8.9 51.0'
  + 'C8.0 51.2 6.5 51.2 6.3 51.2Z'
  + 'M5.1 27.8C4.8 27.7 4.6 27.6 4.6 27.5C4.6 27.4 4.4 27.3 4.2 27.2C0.3 25.4 0.0 19.0 3.8 16.9'
  + 'C4.2 16.7 4.7 16.5 4.8 16.3C5.4 15.9 8.6 15.9 9.1 16.3C9.3 16.5 9.7 16.7 10.0 16.9'
  + 'C13.9 18.9 13.8 24.9 9.8 27.2C9.6 27.3 9.3 27.5 9.1 27.7C8.7 28.0 5.8 28.1 5.1 27.8Z'
  + 'M40.4 27.8C40.2 27.8 39.9 27.6 39.6 27.4C39.4 27.2 38.9 27.1 38.5 27.0'
  + 'C37.7 26.9 37.8 26.9 36.2 25.4C34.9 24.1 34.4 21.7 35.0 20.1C35.2 19.6 35.4 19.1 35.4 19.0'
  + 'C35.4 18.7 36.7 17.2 37.1 16.9C37.4 16.7 37.8 16.4 38.0 16.3C38.9 15.7 42.9 15.8 43.6 16.4'
  + 'C43.8 16.5 44.2 16.8 44.5 17.0C46.7 18.3 47.3 22.6 45.6 25.1C45.0 26.0 43.8 27.0 43.3 27.0'
  + 'C43.1 27.0 42.6 27.2 42.2 27.4C41.4 27.7 40.9 27.9 40.4 27.8Z'
  + 'M23.0 12.1C22.0 12.0 21.5 11.9 21.3 11.8C20.0 11.0 19.6 10.6 19.3 10.2'
  + 'C19.2 10.0 19.0 9.7 18.8 9.5C18.7 9.3 18.5 8.8 18.4 8.5C18.3 8.1 18.2 7.5 18.1 7.1'
  + 'C17.5 5.0 19.5 1.3 21.4 1.0C21.7 0.9 22.2 0.7 22.5 0.5C23.3 0.0 23.8 0.0 26.2 0.8'
  + 'C26.9 1.1 27.2 1.2 27.3 1.5C27.4 1.6 27.6 1.9 27.9 2.0C30.0 3.1 30.6 8.0 28.8 9.9'
  + 'C28.5 10.1 28.2 10.5 28.1 10.6C27.9 10.8 27.7 11.0 27.5 11.2C27.3 11.3 26.9 11.5 26.7 11.7'
  + 'C26.4 11.9 26.0 12.0 25.5 12.1C25.1 12.1 24.6 12.2 24.5 12.2C24.4 12.2 23.7 12.2 23.0 12.1Z';
export const MARK_RATIO = 47.3 / 61;
const markSvg = (height, extra = {}) => svgEl('svg', {
  viewBox: '0 0 47.3 61', height, width: +(height * MARK_RATIO).toFixed(2),
  'aria-hidden': 'true', class: 'lvmark', ...extra });

// white (or currentColor) on a tile: the sidebar, the splash, the app icon
export function logoMark(size = 24, animate = false) {
  const s = markSvg(size, { class: 'lvmark' + (animate && !calm() ? ' mark-in' : '') });
  s.append(svgEl('path', { d: MARK_D, 'fill-rule': 'evenodd', fill: 'currentColor' }));
  return s;
}

let uid = 0;
const ramp = (id, x1, y1, x2, y2, stops) => {
  const g = svgEl('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1, y1, x2, y2 });
  stops.forEach(([o, c]) => g.append(svgEl('stop', { offset: String(o), 'stop-color': c })));
  return g;
};

// the same mark filled with tints, tones and shades of whatever accent is set
export function accentMark(height = 30, animate = false) {
  const n = ++uid;
  const base = (getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#2d7ff9').trim();
  const o = oklch(base) || oklch('#2d7ff9');
  // a wide enough spread that the shape reads as lit from the top left
  const tint = fromOklch(Math.min(.90, o.l + .27), o.c * .52, o.h);   // lightest, top left
  const tone = fromOklch(Math.min(.86, o.l + .12), o.c * .84, o.h);
  const mid = fromOklch(o.l, o.c, o.h);
  const shade = fromOklch(Math.max(.26, o.l - .24), o.c * .92, o.h);  // deepest, bottom right
  const s = markSvg(height, { class: 'lvmark' + (animate && !calm() ? ' mark-in' : '') });
  const defs = svgEl('defs');
  // the same 22 degrees the parent mark uses, so the two read as a pair
  defs.append(ramp(`ap${n}`, 4, 2, 44, 58, [[0, tint], [.3, tone], [.62, mid], [1, shade]]));
  s.append(defs, svgEl('path', { d: MARK_D, 'fill-rule': 'evenodd', fill: `url(#ap${n})` }));
  return s;
}

// ---------- Level Up VFX parent mark ----------

// Two offset sheets, traced from the supplied artwork: the front sheet carries a
// folded edge along its leading sides, and casts a soft shadow on the one behind.
// Measured against the original PNG, the mean colour error is about 2%.
const LV_FRONT = 'M0 39.92A13 13 0 0 1 23.51 32.27L125.51 172.28A13 13 0 0 1 128 179.93L128 396.68'
  + 'A13 13 0 0 1 104.49 404.33L2.49 264.32A13 13 0 0 1 0 256.67Z';
const LV_BACK = 'M89 39.92A13 13 0 0 1 112.51 32.27L214.51 172.28A13 13 0 0 1 217 179.93L217 396.68'
  + 'A13 13 0 0 1 193.49 404.33L91.49 264.32A13 13 0 0 1 89 256.67Z';
const LV_FACE = 'M12 55.21A10 10 0 0 1 30.08 49.32L148.08 211.27A10 10 0 0 1 150 217.16L150 436.09'
  + 'A10 10 0 0 1 131.92 441.98L13.92 280.03A10 10 0 0 1 12 274.14Z';
const LV_RAMP = [[0, '#c4b8ff'], [.235, '#a592ff'], [.425, '#8870f9'],
  [.62, '#7a62ea'], [.81, '#715ad9'], [1, '#6a55cc']];
// height sets the size; the artwork is 217 x 437
export const LV_RATIO = 217 / 437;
// Recolour a ramp to the accent, keeping each stop's lightness and relative
// chroma. That is what preserves the depth: only the hue moves.
function restop(stops, hue, chroma) {
  const ref = 0.17;                               // the artwork's own chroma
  return stops.map(([o, hex]) => {
    const c = oklch(hex);
    return [o, c ? fromOklch(c.l, Math.min(0.33, c.c * (chroma / ref)), hue) : hex];
  });
}
export function lvMark(height = 28, tinted = false) {
  const n = ++uid;
  let frontRamp = LV_RAMP;
  let backRamp = [[0, '#ded6ff'], [.773, '#af9eff'], [1, '#af9eff']];
  if (tinted) {
    const base = (getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#2d7ff9').trim();
    const o = oklch(base) || oklch('#2d7ff9');
    frontRamp = restop(frontRamp, o.h, o.c);
    backRamp = restop(backRamp, o.h, o.c);
  }
  const s = svgEl('svg', { viewBox: '0 0 217 437', height, width: (height * LV_RATIO).toFixed(2),
    class: 'lvmark', role: 'img', 'aria-label': 'Level Up VFX' });
  const defs = svgEl('defs');
  defs.append(
    ramp(`lvf${n}`, 50.6, 20.7, 216.2, 88.6, frontRamp),        // the lit face
    ramp(`lve${n}`, 9.9, 4.1, 175.5, 71.9, frontRamp),          // the folded edge: same ramp, 44 units earlier
    ramp(`lvb${n}`, 50.8, 44.3, 339.6, 295.9, backRamp));       // the sheet behind
  const clipBack = svgEl('clipPath', { id: `lvcb${n}` }); clipBack.append(svgEl('path', { d: LV_BACK }));
  const clipFront = svgEl('clipPath', { id: `lvcf${n}` }); clipFront.append(svgEl('path', { d: LV_FRONT }));
  const blur = svgEl('filter', { id: `lvs${n}`, x: '-40%', y: '-40%', width: '200%', height: '200%' });
  blur.append(svgEl('feGaussianBlur', { stdDeviation: '9' }));
  defs.append(clipBack, clipFront, blur);
  const shade = svgEl('g', { 'clip-path': `url(#lvcb${n})` });
  shade.append(svgEl('path', { d: LV_FRONT, filter: `url(#lvs${n})`, fill: '#2a1a6b',
    'fill-opacity': '.6', transform: 'translate(9,8)' }));
  const face = svgEl('g', { 'clip-path': `url(#lvcf${n})` });
  face.append(svgEl('path', { d: LV_FACE, fill: `url(#lvf${n})` }));
  s.append(defs, svgEl('path', { d: LV_BACK, fill: `url(#lvb${n})` }), shade,
    svgEl('path', { d: LV_FRONT, fill: `url(#lve${n})` }), face);
  return s;
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));
// Fritsch-Carlson monotone cubic. A plain spline through a running total can
// bulge above or dip below points it has already passed, which would draw money
// that was never spent; this one stays inside the data while losing the corners.
export function smoothLine(pts) {
  const n = pts.length;
  if (n < 2) return pts.length ? `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}` : '';
  const dx = [], m = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    m[i] = dx[i] === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx[i];
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) { t[i] = 0; continue; }
    const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1];
    t[i] = (w1 + w2) / (w1 / m[i - 1] + w2 / m[i]);
  }
  t[n - 1] = m[n - 2];
  let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${(pts[i][0] + h).toFixed(2)} ${(pts[i][1] + h * t[i]).toFixed(2)}`
      + ` ${(pts[i + 1][0] - h).toFixed(2)} ${(pts[i + 1][1] - h * t[i + 1]).toFixed(2)}`
      + ` ${pts[i + 1][0].toFixed(2)} ${pts[i + 1][1].toFixed(2)}`;
  }
  return d;
}

export function hexToRgb(hex) {
  const m = String(hex).trim().replace('#', '');
  const s = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  if (!/^[0-9a-f]{6}$/i.test(s)) return null;
  return [parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255];
}
export const rgbToHex = (r, g, b) =>
  '#' + [r, g, b].map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('');
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
function rgbToOklab([r, g, b]) {
  const R = toLin(r), G = toLin(g), B = toLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
          1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
          0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function oklabToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [toSrgb(clamp01(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
          toSrgb(clamp01(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
          toSrgb(clamp01(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s))];
}
export function oklch(hex) {
  const rgb = hexToRgb(hex); if (!rgb) return null;
  const [L, a, b] = rgbToOklab(rgb);
  return { l: L, c: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 };
}
export function fromOklch(l, c, hdeg) {
  const r = hdeg * Math.PI / 180;
  return rgbToHex(...oklabToRgb([clamp01(l), Math.cos(r) * c, Math.sin(r) * c]));
}
export function luminance(hex) {
  const rgb = hexToRgb(hex); if (!rgb) return 0;
  const [r, g, b] = rgb.map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const l1 = luminance(a), l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
export const PURPLE_RANGE = [272, 335];
export const isPurple = (hex) => { const c = oklch(hex); return !!c && c.c > 0.035 && c.h >= PURPLE_RANGE[0] && c.h <= PURPLE_RANGE[1]; };

/* Builds the whole accent ramp from one hex. Returns a CSS declaration string. */
// ---------- category colours ----------
// Analogous, not a rainbow: the accent's hue rotated a little either side and
// stepped through lightness. Six categories stay apart from each other without
// any of them leaving the family the rest of the screen belongs to.
export function catColors(hex, dark) {
  const o = oklch(hex) || oklch('#2d7ff9');
  const ls = dark ? [.70, .58, .80, .47, .66, .40] : [.58, .48, .68, .40, .55, .34];
  // Rotating both ways off a blue accent walks straight into the purple band,
  // and purple is the one family this app never shows. So the fan turns away
  // from purple instead of through it: the direction is chosen first, and the
  // six steps then spread out along the safe side.
  const [lo, hi] = PURPLE_RANGE;
  const gap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const near = Math.min(gap(o.h, lo), gap(o.h, hi)) < 70 || (o.h > lo && o.h < hi);
  const turns = near
    ? (gap(o.h, lo) <= gap(o.h, hi) ? [0, -20, -40, -60, -80, -100] : [0, 20, 40, 60, 80, 100])
    : [0, 26, -24, 48, -46, 0];
  return turns.map((dh, i) => {
    const chroma = i === 5 && !near ? Math.min(.035, o.c * .25) : Math.max(.07, Math.min(.17, o.c));
    return fromOklch(ls[i], chroma, (o.h + dh + 360) % 360);
  });
}

// ---------- dark surfaces, derived from the accent ----------
// Every reference the brief pointed at is one hue stepped through lightness,
// never a neutral black with coloured things dropped on it. So the dark
// surfaces carry the accent's own hue at a whisper of its chroma: the screen
// reads as one family, and changing the accent moves the whole set together.
// `warmth` is how much of that hue to let through, 0 being neutral grey.
export function darkSurfaces(hex, warmth = 0.12) {
  const o = oklch(hex) || oklch('#2d7ff9');
  const c = Math.min(0.038, o.c * 0.17) * warmth;
  const at = (l, k = 1) => fromOklch(l, c * k, o.h);
  return {
    bg: at(0.185), bgTop: at(0.205), bgDeep: at(0.165),
    card: at(0.225), card2: at(0.262), inset: at(0.300),
    line: at(0.335, 1.05), lineSoft: at(0.278, 1.05),
    glow: at(0.300),
  };
}

export function accentVars(hex, dark) {
  const base = oklch(hex) || oklch('#2d7ff9');
  const { c, h } = base;
  let l = base.l;
  // keep the accent usable as a button fill in both themes
  if (!dark && l > 0.78) l = 0.72;
  if (dark && l < 0.5) l = 0.62;
  // The button label sits on a gradient, so it has to clear 4.5:1 against the
  // weakest stop, not just the middle one. A light accent takes near-black text
  // and the ramp is pulled up; anything else takes white and the ramp is pulled
  // down until even the lightest stop carries it.
  const wantWhite = l <= 0.72;
  const ink = wantWhite ? '#ffffff' : '#0f1621';
  const stops = (shift) => [
    [Math.min(0.97, l + 0.1 + shift), c * 0.9],
    [Math.min(0.97, Math.max(0.1, l + shift)), c],
    [Math.max(0.34, l - 0.06 + shift), c * 0.97],
  ];
  let shift = 0;
  for (let i = 0; i < 70; i++) {
    const worst = Math.min(...stops(shift).map(([lv, ch]) => contrast(fromOklch(lv, ch, h), ink)));
    if (worst >= 4.5) break;
    shift += wantWhite ? -0.01 : 0.01;
  }
  const [[liteL, liteC], [midL, midC], [deepL, deepC]] = stops(shift);
  l = midL;
  const accent = fromOklch(midL, midC, h);
  const deep = fromOklch(deepL, deepC, h);
  const lite = fromOklch(liteL, liteC, h);
  // the hero card carries white text, so darken its gradient until that text passes 5.2:1
  let hl = l;
  while (hl > 0.2 && contrast(fromOklch(hl, c, h), '#ffffff') < 5.2) hl -= 0.01;
  const heroTop = fromOklch(hl, c, h);
  // The dark end of a gradient should still be a colour. Dropping it toward
  // black makes the ramp read as harsh and the card as a hole in the page, so
  // the fall is shallow and the floor stays well clear of black.
  const heroMid = fromOklch(Math.max(0.42, hl - 0.05), c * 0.97, h);
  const heroEnd = fromOklch(Math.max(0.38, hl - 0.105), c * 0.88, h);
  const weak = dark ? fromOklch(0.24, Math.min(c, 0.07), h) : fromOklch(0.95, Math.min(c, 0.055), h);
  const line = dark ? fromOklch(0.36, Math.min(c, 0.08), h) : fromOklch(0.85, Math.min(c, 0.08), h);
  const rgb = hexToRgb(accent).map((v) => Math.round(v * 255));
  // If the accent lands in the same family as "positive", the two greens stop
  // telling you anything apart. Lightness has to do the work the hue no longer
  // can, so positive is moved until it is clearly a different value from the
  // accent — away from the page's surface, so it still reads.
  const posBase = oklch(dark ? '#58c89a' : '#0a7a57');
  const onSurface = dark ? '#1f1f23' : '#ffffff';
  let posOut = null;
  if (Math.abs(((posBase.h - h + 540) % 360) - 180) < 28) {
    const step = dark ? 0.008 : -0.008;            // dark lifts to a mint, light deepens
    let lv = posBase.l;
    for (let i = 0; i < 70 && lv > 0.2 && lv < 0.95; i++) {
      const c = fromOklch(lv, posBase.c * 0.95, posBase.h);
      if (contrast(c, accent) >= 1.95 && contrast(c, onSurface) >= 4.6) { posOut = c; break; }
      lv += step;
    }
  }

  return [
    `--accent:${accent}`, `--accent-ink:${ink}`, `--accent-deep:${deep}`,
    `--accent-weak:${weak}`, `--accent-line:${line}`,
    `--accent-soft:rgba(${rgb[0]},${rgb[1]},${rgb[2]},${dark ? 0.18 : 0.13})`,
    `--btn:linear-gradient(180deg,${lite} 0%,${accent} 48%,${deep} 100%)`,
    `--hero:linear-gradient(152deg,${heroTop} 0%,${heroMid} 38%,${heroEnd} 100%)`,
    ...(posOut ? [`--pos:${posOut}`] : []),
    ...(dark ? (() => {
      const w = Number(localStorage.getItem('lv_warmth') ?? 0.12);
      const d = darkSurfaces(hex, w);
      // Lifting the surfaces off black costs contrast, so the ink has to come
      // up with them. Each step is raised until it clears its bar against the
      // brightest point of the background wash — the hardest case there is for
      // pale text, and the one a card's translucency lets through.
      const o2 = oklch(hex) || oklch('#2d7ff9');
      const inkAt = (need, startL) => {
        let l = startL;
        for (let i = 0; i < 80 && l < 0.995; i++) {
          const c = fromOklch(l, Math.min(0.02, o2.c * 0.09), o2.h);
          // whichever surface is genuinely brightest, whatever the warmth
          if (Math.min(contrast(c, d.glow), contrast(c, d.inset), contrast(c, d.card2)) >= need) return c;
          l += 0.006;
        }
        return fromOklch(0.985, 0, o2.h);
      };
      const ink = inkAt(12, 0.90), ink2 = inkAt(7.5, 0.78);
      const muted = inkAt(5.4, 0.62), faint = inkAt(4.9, 0.58);
      return [
        `--ink:${ink}`, `--ink-2:${ink2}`, `--muted:${muted}`, `--faint:${faint}`,
        `--bg:${d.bg}`, `--card:${d.card}`, `--card-2:${d.card2}`, `--inset:${d.inset}`,
        `--line:${d.line}`, `--line-soft:${d.lineSoft}`,
        // The field stays flat and quiet. Gradient is spent where it earns its
        // keep — the hero card and the chart — not spread across the page.
        `--bg-wash:linear-gradient(178deg,${d.bgTop} 0%,${d.bg} 58%,${d.bgDeep} 100%)`,
      ];
    })() : ['--bg-wash:none']),
  ].join(';');
}
export const ACCENTS = [
  { id: 'emerald', name: 'Emerald',     hex: '#2d7ff9' },
  { id: 'forest',  name: 'Forest',      hex: '#1f9c6b' },
  { id: 'ledger',  name: 'Ledger blue', hex: '#2d7ff9' },
  { id: 'deep',    name: 'Deep blue',   hex: '#1d4ed8' },
  { id: 'teal',    name: 'Teal',        hex: '#0d8e9e' },
  { id: 'evergreen', name: 'Evergreen', hex: '#12805c' },
  { id: 'slate',   name: 'Slate',       hex: '#4a6076' },
  { id: 'sunset',  name: 'Sunset',      hex: '#d4691a' },
  { id: 'clay',    name: 'Clay',        hex: '#b1453c' },
  { id: 'ink',     name: 'Graphite',    hex: '#2f3337' },
];

// ---------- formatting ----------
const pad = (n) => String(n).padStart(2, '0');
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const monthOf = (dateStr) => String(dateStr || '').slice(0, 7);
export function shiftMonth(ym, by) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function monthLabel(ym, short) {
  if (!ym) return 'No date';
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: short ? 'short' : 'long', year: 'numeric' });
}
export function dayLabel(dateStr) {
  if (!dateStr) return 'No date';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const label = dt.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return dateStr === todayStr() ? `Today, ${label}` : label;
}
export function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  if (Number.isNaN(+d)) return '';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
export function timeLabel(t) {
  if (!t) return '';
  const [hh, mm] = String(t).split(':').map(Number);
  if (Number.isNaN(hh)) return '';
  return new Date(2000, 0, 1, hh, mm || 0).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function money(n, currency) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const s = Math.abs(v).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${v < 0 ? '−' : ''}${currency ? currency + ' ' : ''}${s}`;
}
export function compact(v) {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(a % 1e6 ? 1 : 0) + 'M';
  if (a >= 1e3) return (v / 1e3).toFixed(a % 1e3 ? 1 : 0) + 'k';
  return String(Math.round(v));
}
export function fileSize(n) {
  if (n > 1048576) return (n / 1048576).toFixed(1) + ' MB';
  return Math.max(1, Math.round(n / 1024)) + ' KB';
}
export function newId(prefix) {
  const a = crypto.getRandomValues(new Uint8Array(12));
  return `${prefix}_${Array.from(a, (b) => (b % 36).toString(36)).join('')}`;
}

// ---------- prompt versions ----------
/* A prompt holds its current body plus `versions`: older snapshots, newest first. */
export function versionsOf(rec) { return Array.isArray(rec?.data?.versions) ? rec.data.versions : []; }
export function currentVersionLabel(rec) { return String(rec?.data?.version || '').trim(); }
export function nextVersionLabel(rec) {
  const cur = currentVersionLabel(rec);
  const m = /^(.*?)(\d+)(\D*)$/.exec(cur);
  if (m) return `${m[1]}${Number(m[2]) + 1}${m[3]}`;
  return cur ? cur + ' 2' : 'v2';
}
/* Returns the data for a record whose body is replaced, pushing the old body into history. */
export function withNewVersion(rec, { label, body, note }) {
  const old = rec.data || {};
  const history = versionsOf(rec).slice(0, 29);
  const snapshot = { label: currentVersionLabel(rec) || 'Earlier', body: old.body || '', note: old.note || '',
    savedAt: old.versionAt || old.createdAt || new Date().toISOString() };
  const keep = (old.body || '').trim() ? [snapshot, ...history] : history;
  return { ...old, version: String(label || '').trim(), body, note: note ?? old.note,
    versionAt: new Date().toISOString(), versions: keep };
}

// ---------- server ----------
export class ApiError extends Error {
  constructor(status, code, body) { super(code); this.status = status; this.code = code; this.body = body || {}; }
}
export async function api(method, path, body, raw) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (method !== 'GET') opts.headers['X-Requested-With'] = 'teamhub';
  if (raw) opts.body = body;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api/' + path, opts); }
  catch { throw new ApiError(0, 'offline'); }
  let data = {};
  try { data = await res.json(); } catch { /* not json */ }
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data);
  return data;
}

// ---------- the store ----------
export const S = {
  records: new Map(),
  settings: { siteName: 'Expense Tracker', currency: 'Rs', accent: '#2d7ff9' },
  feed: null,
  filesMode: 'blob',
  cursor: null,
  saveState: 'saved',
};
const dirty = new Set();
let flushing = false, retryTimer = null, retryDelay = 2000;
const listeners = { change: [], status: [], signedOut: [], conflict: [] };
export const on = (ev, fn) => listeners[ev].push(fn);
const emit = (ev, arg) => listeners[ev].forEach((fn) => fn(arg));
function setStatus(s) { if (S.saveState !== s) { S.saveState = s; emit('status', s); } }
export const hasUnsaved = () => dirty.size > 0 || flushing;

export async function loadAll() {
  const d = await api('GET', 'data');
  S.records = new Map(d.records.map((r) => [r.id, r]));
  S.settings = { ...S.settings, ...d.settings };
  S.feed = d.feed; S.filesMode = d.files; S.cursor = d.serverTime;
}
export async function sync() {
  if (!S.cursor) return;
  let d;
  try { d = await api('GET', 'data?since=' + encodeURIComponent(new Date(Date.parse(S.cursor) - 5000).toISOString())); }
  catch (e) { if (e.status === 401) emit('signedOut'); return; }
  let changed = false;
  for (const r of d.records) {
    if (dirty.has(r.id)) continue;
    const cur = S.records.get(r.id);
    if (!cur || cur.rev !== r.rev) { S.records.set(r.id, r); changed = true; }
  }
  if (JSON.stringify(d.settings) !== JSON.stringify(S.settings) || JSON.stringify(d.feed) !== JSON.stringify(S.feed)) changed = true;
  S.settings = { ...S.settings, ...d.settings }; S.feed = d.feed; S.cursor = d.serverTime;
  if (changed) emit('change', 'sync');
}
export function put(rec) {
  const cur = S.records.get(rec.id);
  const next = { id: rec.id, kind: rec.kind, data: rec.data, deleted: rec.deleted ? 1 : 0,
    rev: cur ? cur.rev : 0, updatedAt: new Date().toISOString() };
  S.records.set(rec.id, next);
  dirty.add(rec.id);
  setStatus('saving');
  queueMicrotask(flush);
  return next;
}
export function patch(id, changes) {
  const cur = S.records.get(id);
  if (!cur) return null;
  return put({ ...cur, data: { ...cur.data, ...changes } });
}
export function setDeleted(id, deleted) {
  const cur = S.records.get(id);
  if (!cur) return null;
  return put({ ...cur, deleted });
}
export async function flush() {
  if (flushing || !dirty.size) return;
  flushing = true;
  clearTimeout(retryTimer);
  const ids = [...dirty].slice(0, 200);
  ids.forEach((id) => dirty.delete(id));
  const batch = ids.map((id) => S.records.get(id)).filter(Boolean)
    .map((r) => ({ id: r.id, kind: r.kind, data: r.data, deleted: r.deleted, rev: r.rev }));
  try {
    const res = await api('POST', 'save', { records: batch });
    for (const s of res.saved) { const r = S.records.get(s.id); if (r) { r.rev = s.rev; r.updatedAt = s.updatedAt; } }
    for (const c of res.conflicts) { dirty.delete(c.id); S.records.set(c.id, c); }
    if (res.conflicts.length) { emit('conflict', res.conflicts); emit('change', 'conflict'); }
    retryDelay = 2000;
    flushing = false;
    if (dirty.size) flush(); else setStatus('saved');
  } catch (e) {
    flushing = false;
    ids.forEach((id) => dirty.add(id));
    if (e.status === 401) { setStatus('failed'); emit('signedOut'); return; }
    if (e.status === 400 || e.status === 413) { ids.forEach((id) => dirty.delete(id)); setStatus('failed'); emit('conflict', []); return; }
    setStatus('failed');
    retryTimer = setTimeout(flush, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 30000);
  }
}

// ---------- files ----------
const MAX_BYTES = { blob: 4.2 * 1048576, db: 1.4 * 1048576 };
export const maxFileBytes = () => MAX_BYTES[S.filesMode] || MAX_BYTES.blob;
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    img.src = url;
  });
}
function drawTo(img, maxSide, type, quality) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = c.getContext('2d');
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, type, quality));
}
export async function uploadFile(file, { section = 'files', by = '' } = {}) {
  const id = newId('fil');
  const isImage = /^image\/(png|jpe?g|webp|gif)$/.test(file.type);
  let main = file, type = file.type || 'application/octet-stream', w = 0, hh = 0, thumb = null;
  if (isImage) {
    try {
      const img = await loadImage(file);
      w = img.naturalWidth; hh = img.naturalHeight;
      const limit = maxFileBytes() * 0.8;
      if (file.type !== 'image/gif' && file.size > limit) {
        for (const [side, q] of [[2600, 0.88], [2000, 0.82], [1500, 0.78], [1100, 0.72]]) {
          main = await drawTo(img, side, 'image/jpeg', q); type = 'image/jpeg';
          if (main.size <= limit) break;
        }
      }
      thumb = await drawTo(img, 480, 'image/jpeg', 0.8);
      URL.revokeObjectURL(img.src);
    } catch { /* treat as ordinary file */ }
  }
  if (main.size > maxFileBytes()) throw new ApiError(413, 'too_large', { limit: maxFileBytes() });
  const up = await api('POST', `upload?id=${id}&type=${encodeURIComponent(type)}`, main, true);
  let hasThumb = false;
  if (thumb) { try { await api('POST', `upload?id=${id}.t&type=image/jpeg`, thumb, true); hasThumb = true; } catch { /* fine */ } }
  return put({ id, kind: 'file', data: { section, name: file.name || 'picture.png', type: up.type, size: up.size,
    w, h: hh, thumb: hasThumb, by, createdAt: new Date().toISOString() } });
}
export const fileUrl = (rec, dl) => `/api/file/${rec.id}?n=${encodeURIComponent(rec.data.name || 'file')}${dl ? '&dl=1' : ''}`;
export const thumbUrl = (rec) => (rec.data.thumb ? `/api/file/${rec.id}.t` : fileUrl(rec));
export const isPicture = (rec) => /^image\//.test(rec.data.type || '');

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0', top: '0' } }, text);
    document.body.append(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
    return ok;
  }
}
