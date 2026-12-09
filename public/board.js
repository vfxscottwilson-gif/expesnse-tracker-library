/* The board: an infinite canvas of sticky notes, cards, frames and connectors.
   Every node is one record (kind "board"), so the board syncs like everything else. */
import { h, fill, $, icon, svgEl, newId, put, setDeleted, S, money, calm } from './core.js?v=8';

export const NOTE_COLORS = ['#ffd9a0', '#ffe9a8', '#c9ecb4', '#b7e2f0', '#f6c6c0', '#e4e8ed'];
const GRID = 8;
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const LAYER_ICON = { note: 'sticky', card: 'square', frame: 'frame', text: 'textT' };
const snap = (v) => Math.round(v / GRID) * GRID;
const TOOLS = [
  { id: 'select', icon: 'target', label: 'Select  (V)' },
  { id: 'note', icon: 'sticky', label: 'Sticky note  (N)' },
  { id: 'card', icon: 'square', label: 'Card  (C)' },
  { id: 'frame', icon: 'frame', label: 'Frame  (F)' },
  { id: 'text', icon: 'textT', label: 'Text  (T)' },
  { id: 'arrow', icon: 'arrow', label: 'Connector  (A)' },
  { id: 'hand', icon: 'hand', label: 'Pan  (H or hold space)' },
];
const DEFAULTS = {
  note: { w: 176, h: 136, color: NOTE_COLORS[0], text: '' },
  card: { w: 232, h: 104, color: '', text: '' },
  frame: { w: 440, h: 320, color: '', text: 'Frame' },
  text: { w: 220, h: 40, color: '', text: '' },
};

export function boardNodes(boardId) {
  return [...S.records.values()].filter((r) => r.kind === 'board' && !r.deleted && r.data.board === boardId);
}

/* ctx: { toast, confirmBox, openPicker, me } */
export function renderBoard(sec, ctx) {
  const boardId = sec.id;
  const root = h('div', { class: 'board', tabindex: '0' });
  const canvas = h('div', { class: 'board-canvas' });
  const edgeLayer = svgEl('svg', { class: 'bedge' });
  const marquee = h('div', { class: 'marquee', hidden: true });
  canvas.append(edgeLayer);
  root.append(canvas, marquee);

  const view = loadView(boardId);
  let tool = 'select';
  let selected = new Set();
  let editing = null;
  let linkFrom = null;
  let spaceDown = false;
  const trash = [];           // simple undo stack for deletions
  const els = new Map();      // id -> element

  // ---------- transforms ----------
  const applyView = () => {
    canvas.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
    root.style.backgroundSize = `${24 * view.z}px ${24 * view.z}px`;
    root.style.backgroundPosition = `${view.x}px ${view.y}px`;
    const z = $('.board-zoom b', root); if (z) z.textContent = Math.round(view.z * 100) + '%';
    saveView(boardId, view);
  };
  const toWorld = (cx, cy) => {
    const r = root.getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z };
  };

  // ---------- drawing ----------
  function nodeEl(rec) {
    const d = rec.data;
    const kind = d.type || 'note';
    if (kind === 'edge') return null;
    const el = h('div', { class: 'bnode ' + kind, 'data-id': rec.id });
    el.style.left = d.x + 'px'; el.style.top = d.y + 'px';
    el.style.width = d.w + 'px'; el.style.height = d.h + 'px';
    if (Number.isFinite(Number(d.op)) && d.op !== '' && d.op != null) el.style.opacity = String(Math.max(0.05, Math.min(1, Number(d.op))));
    if (Number.isFinite(Number(d.r)) && d.r !== '' && d.r != null) el.style.borderRadius = Math.max(0, Number(d.r)) + 'px';
    if (kind === 'note') el.style.setProperty('--nc', d.color || NOTE_COLORS[0]);
    if (kind === 'card' && d.color) el.style.borderColor = d.color;

    if (kind === 'frame') {
      el.append(h('div', { class: 'btitle' }, d.text || 'Frame'));
    } else if (d.linkId) {
      const src = S.records.get(d.linkId);
      const live = src && !src.deleted ? src.data : null;
      el.append(
        h('div', { class: 'bhead' }, icon(live ? 'cart' : 'alert', 14),
          h('span', { class: 'clip' }, live ? (live.title || 'Untitled') : 'Item was deleted')),
        h('div', { class: 'btext' }, live ? (live.benefit || live.note || '') : ''),
        live && live.amount != null ? h('div', { class: 'bamt' }, money(live.amount, S.settings.currency)) : null);
    } else if (d.fileId) {
      const f = S.records.get(d.fileId);
      el.append(f ? h('img', { src: `/api/file/${f.id}${f.data.thumb ? '.t' : ''}`, alt: f.data.name || '' })
                  : h('div', { class: 'btext' }, 'Picture is gone'));
    } else {
      const fs = Number(d.fs) || (kind === 'text' ? 18 : 14);
      el.append(h('div', { class: 'btext',
        style: { fontSize: fs + 'px', textAlign: d.align || 'left',
          ...(kind === 'text' ? { fontWeight: '650' } : {}) } }, d.text || ''));
    }
    if (selected.has(rec.id)) {
      el.classList.add('sel');
      // Figma puts a grip on every corner and every edge, so a box can be pulled
      // to whatever size you need from whichever side is nearest.
      if (selected.size === 1 && kind !== 'edge') {
        for (const dir of HANDLES) el.append(h('i', { class: 'bhandle h-' + dir, 'data-handle': rec.id, 'data-dir': dir }));
      }
    }
    return el;
  }

  function drawEdges() {
    const nodes = boardNodes(boardId);
    const byId = new Map(nodes.map((n) => [n.id, n.data]));
    fill(edgeLayer);
    const mark = svgEl('marker', { id: 'bhead', viewBox: '0 0 10 10', refX: '8', refY: '5',
      markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' });
    const tri = svgEl('path', { d: 'M0 1 L9 5 L0 9 z' }); tri.setAttribute('fill', 'currentColor');
    mark.append(tri);
    const defs = svgEl('defs'); defs.append(mark); edgeLayer.append(defs);
    for (const n of nodes) {
      if (n.data.type !== 'edge') continue;
      const a = byId.get(n.data.from), b = byId.get(n.data.to);
      if (!a || !b) continue;
      const ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2;
      const dx = Math.abs(bx - ax) * 0.4;
      const p = svgEl('path', { d: `M${ax} ${ay} C${ax + dx} ${ay}, ${bx - dx} ${by}, ${bx} ${by}`,
        'marker-end': 'url(#bhead)', 'data-id': n.id });
      p.style.pointerEvents = 'stroke';
      if (selected.has(n.id)) p.setAttribute('stroke', 'var(--accent)');
      edgeLayer.append(p);
    }
  }

  function draw() {
    const nodes = boardNodes(boardId).filter((n) => n.data.type !== 'edge')
      .sort((a, b) => (a.data.z || 0) - (b.data.z || 0));
    const seen = new Set();
    for (const rec of nodes) {
      seen.add(rec.id);
      const fresh = nodeEl(rec);
      const old = els.get(rec.id);
      if (old && old.isConnected) { if (editing === rec.id) continue; old.replaceWith(fresh); }
      else canvas.append(fresh);
      els.set(rec.id, fresh);
    }
    for (const [id, el] of els) if (!seen.has(id)) { el.remove(); els.delete(id); }
    drawEdges();
    const empty = $('.board-empty', root);
    if (empty) empty.hidden = nodes.length > 0;
    syncInspector();
    syncLayers();
  }

  // ---------- layers, the list down the left ----------
  // Figma's layer list is how you find the thing you cannot see: topmost first,
  // click to select, double-click to rename, and the eye hides it.
  const layerName = (n) => {
    const d = n.data;
    if (d.fileId) return 'Picture';
    if (d.linkId) { const src = S.records.get(d.linkId); return (src && src.data.title) || 'Linked item'; }
    const t = (d.text || '').trim().replace(/\s+/g, ' ');
    if (t) return t.slice(0, 34);
    return { note: 'Sticky', card: 'Card', frame: 'Frame', text: 'Text' }[d.type] || 'Shape';
  };
  const layers = h('aside', { class: 'board-layers' });
  function syncLayers() {
    const nodes = boardNodes(boardId).filter((n) => n.data.type !== 'edge')
      .sort((a, b) => (b.data.z || 0) - (a.data.z || 0));
    fill(layers,
      h('div', { class: 'bl-h' }, h('b', {}, 'Layers'), h('span', { class: 'muted small' }, String(nodes.length))),
      nodes.length
        ? h('div', { class: 'bl-list' }, nodes.map((n) => h('button', {
            class: 'bl-row' + (selected.has(n.id) ? ' on' : ''), type: 'button',
            title: layerName(n),
            onclick: (e) => {
              if (e.shiftKey) { selected.has(n.id) ? selected.delete(n.id) : selected.add(n.id); }
              else selected = new Set([n.id]);
              draw(); root.focus({ preventScroll: true });
            },
            ondblclick: () => { selected = new Set([n.id]); draw(); zoomToSelection(); startEdit(n.id); } },
            icon(LAYER_ICON[n.data.type] || 'sticky', 13),
            h('span', { class: 'clip' }, layerName(n)),
            n.data.hidden ? icon('eyeOff', 13) : null)))
        : h('p', { class: 'bl-none muted small' }, 'Nothing on the board yet.'));
  }

  // ---------- creating ----------
  function addNode(type, wx, wy, extra = {}) {
    const d = DEFAULTS[type] || DEFAULTS.note;
    const zTop = Math.max(0, ...boardNodes(boardId).map((n) => n.data.z || 0)) + 1;
    const rec = put({ id: newId('bn'), kind: 'board', data: {
      board: boardId, type, x: snap(wx - d.w / 2), y: snap(wy - d.h / 2), w: d.w, h: d.h,
      text: d.text, color: d.color, z: zTop, by: ctx.me || '', createdAt: new Date().toISOString(), ...extra } });
    selected = new Set([rec.id]);
    tool = 'select'; syncTools();
    draw();
    if (!extra.linkId && !extra.fileId && type !== 'frame') startEdit(rec.id);
    return rec;
  }
  function startEdit(id) {
    const el = els.get(id); if (!el) return;
    const t = el.querySelector('.btext') || el.querySelector('.btitle');
    if (!t) return;
    editing = id;
    t.contentEditable = 'plaintext-only';
    if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true';
    t.focus();
    const sel = window.getSelection(); const rng = document.createRange();
    rng.selectNodeContents(t); rng.collapse(false); sel.removeAllRanges(); sel.addRange(rng);
    const stop = () => {
      t.contentEditable = 'false';
      editing = null;
      const rec = S.records.get(id);
      if (rec && rec.data.text !== t.textContent) put({ ...rec, data: { ...rec.data, text: t.textContent.slice(0, 2000) } });
      t.removeEventListener('blur', stop);
      draw();
    };
    t.addEventListener('blur', stop);
  }
  function removeSelected() {
    if (!selected.size) return;
    const ids = [...selected];
    const also = boardNodes(boardId).filter((n) => n.data.type === 'edge' && (ids.includes(n.data.from) || ids.includes(n.data.to))).map((n) => n.id);
    const all = [...new Set([...ids, ...also])];
    all.forEach((id) => setDeleted(id, 1));
    trash.push(all);
    selected = new Set(); draw();
    ctx.toast(all.length === 1 ? 'Deleted' : `${all.length} deleted`, { undo: () => { all.forEach((id) => setDeleted(id, 0)); draw(); } });
  }
  function duplicateSelected() {
    const copies = [];
    for (const id of selected) {
      const rec = S.records.get(id);
      if (!rec || rec.data.type === 'edge') continue;
      const c = put({ id: newId('bn'), kind: 'board', data: { ...rec.data, x: rec.data.x + 24, y: rec.data.y + 24, z: (rec.data.z || 0) + 1 } });
      copies.push(c.id);
    }
    if (copies.length) { selected = new Set(copies); draw(); }
  }
  function fitToContent() {
    const nodes = boardNodes(boardId).filter((n) => n.data.type !== 'edge');
    if (!nodes.length) { view.x = 0; view.y = 0; view.z = 1; applyView(); return; }
    frame(nodes, 60);
  }
  // Both rails sit over the canvas, so the usable middle is narrower than the
  // board. Fitting into the whole width would park work underneath a panel.
  function rails() {
    const wide = root.clientWidth > 860;
    return { l: wide ? 196 : 0, r: wide ? 232 : 0 };
  }
  function frame(nodes, pad, maxZ = 1.6) {
    const r = root.getBoundingClientRect();
    const g = rails();
    const vw = Math.max(120, r.width - g.l - g.r), vh = r.height;
    const minX = Math.min(...nodes.map((n) => n.data.x)), minY = Math.min(...nodes.map((n) => n.data.y));
    const maxX = Math.max(...nodes.map((n) => n.data.x + n.data.w)), maxY = Math.max(...nodes.map((n) => n.data.y + n.data.h));
    view.z = Math.min(maxZ, Math.max(0.15, Math.min((vw - pad * 2) / Math.max(1, maxX - minX),
      (vh - pad * 2) / Math.max(1, maxY - minY))));
    view.x = g.l + (vw - (maxX - minX) * view.z) / 2 - minX * view.z;
    view.y = (vh - (maxY - minY) * view.z) / 2 - minY * view.z;
    applyView();
  }
  function zoomBy(factor, cx, cy) {
    const r = root.getBoundingClientRect();
    const px = cx == null ? r.width / 2 : cx - r.left;
    const py = cy == null ? r.height / 2 : cy - r.top;
    const next = Math.min(3, Math.max(0.15, view.z * factor));
    view.x = px - (px - view.x) * (next / view.z);
    view.y = py - (py - view.y) * (next / view.z);
    view.z = next; applyView(); draw();
  }

  // ---------- pointer ----------
  let drag = null;
  root.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    // the toolbar, zoom bar and colour palette live inside the board: leave their clicks alone,
    // because capturing the pointer here would steal the click from them
    if (e.target.closest('.board-tools, .board-zoom, .board-inspect, .board-hint, .board-layers')) return;
    const handle = e.target.closest('.bhandle');
    const nodeDom = e.target.closest('.bnode');
    const edgeDom = e.target.closest('path[data-id]');
    // Clicking inside the text you are editing must place the caret, not start
    // a drag — stealing focus here is what made the board impossible to type in.
    if (editing && nodeDom && nodeDom.dataset.id === editing) return;
    if (editing) document.activeElement?.blur();
    root.focus({ preventScroll: true });

    if (handle) {
      const rec = S.records.get(handle.dataset.handle);
      drag = { mode: 'resize', id: rec.id, dir: handle.dataset.dir || 'se', start: toWorld(e.clientX, e.clientY),
        w: rec.data.w, h: rec.data.h, x: rec.data.x, y: rec.data.y };
      root.setPointerCapture(e.pointerId); return;
    }
    if (nodeDom) {
      const id = nodeDom.dataset.id;
      if (tool === 'arrow') {
        if (!linkFrom) { linkFrom = id; selected = new Set([id]); draw(); ctx.toast('Now click the second card'); }
        else if (linkFrom !== id) {
          put({ id: newId('bn'), kind: 'board', data: { board: boardId, type: 'edge', from: linkFrom, to: id } });
          linkFrom = null; tool = 'select'; syncTools(); draw();
        }
        return;
      }
      if (e.shiftKey) selected.has(id) ? selected.delete(id) : selected.add(id);
      else if (!selected.has(id)) selected = new Set([id]);
      draw();
      const w0 = toWorld(e.clientX, e.clientY);
      drag = { mode: 'move', start: w0, items: [...selected].map((sid) => {
        const r = S.records.get(sid); return r && r.data.type !== 'edge' ? { id: sid, x: r.data.x, y: r.data.y } : null;
      }).filter(Boolean) };
      root.setPointerCapture(e.pointerId); return;
    }
    if (edgeDom) { selected = new Set([edgeDom.dataset.id]); draw(); return; }

    // empty canvas
    if (tool === 'hand' || spaceDown || e.button === 1) {
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y };
      root.classList.add('grabbing'); root.setPointerCapture(e.pointerId); return;
    }
    if (tool !== 'select') {
      const w = toWorld(e.clientX, e.clientY);
      addNode(tool, w.x, w.y);
      return;
    }
    selected = new Set(); linkFrom = null; draw();
    drag = { mode: 'marquee', sx: e.clientX, sy: e.clientY };
    root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.mode === 'pan') {
      view.x = drag.ox + (e.clientX - drag.sx); view.y = drag.oy + (e.clientY - drag.sy); applyView(); return;
    }
    if (drag.mode === 'move') {
      const w = toWorld(e.clientX, e.clientY);
      const dx = w.x - drag.start.x, dy = w.y - drag.start.y;
      for (const it of drag.items) {
        const el = els.get(it.id); if (!el) continue;
        el.style.left = snap(it.x + dx) + 'px'; el.style.top = snap(it.y + dy) + 'px';
      }
      drag.moved = Math.abs(dx) + Math.abs(dy) > 2;
      if (drag.moved) drawEdgesLive(drag.items, dx, dy);
      return;
    }
    if (drag.mode === 'resize') {
      const w = toWorld(e.clientX, e.clientY);
      const el = els.get(drag.id); if (!el) return;
      const dx = w.x - drag.start.x, dy = w.y - drag.start.y;
      const dir = drag.dir;
      const MINW = 48, MINH = 32;
      let nx = drag.x, ny = drag.y, nw = drag.w, nh = drag.h;
      if (dir.includes('e')) nw = Math.max(MINW, snap(drag.w + dx));
      if (dir.includes('s')) nh = Math.max(MINH, snap(drag.h + dy));
      if (dir.includes('w')) { nw = Math.max(MINW, snap(drag.w - dx)); nx = snap(drag.x + (drag.w - nw)); }
      if (dir.includes('n')) { nh = Math.max(MINH, snap(drag.h - dy)); ny = snap(drag.y + (drag.h - nh)); }
      // holding shift keeps the shape's proportions, the way Figma does
      if (e.shiftKey && dir.length === 2) {
        const k = Math.max(nw / drag.w, nh / drag.h);
        nw = Math.max(MINW, snap(drag.w * k)); nh = Math.max(MINH, snap(drag.h * k));
        if (dir.includes('w')) nx = snap(drag.x + (drag.w - nw));
        if (dir.includes('n')) ny = snap(drag.y + (drag.h - nh));
      }
      Object.assign(drag, { nx, ny, nw, nh });
      el.style.width = nw + 'px'; el.style.height = nh + 'px';
      el.style.left = nx + 'px'; el.style.top = ny + 'px';
      syncInspector();
      return;
    }
    if (drag.mode === 'marquee') {
      const r = root.getBoundingClientRect();
      const x1 = Math.min(drag.sx, e.clientX) - r.left, y1 = Math.min(drag.sy, e.clientY) - r.top;
      const x2 = Math.max(drag.sx, e.clientX) - r.left, y2 = Math.max(drag.sy, e.clientY) - r.top;
      Object.assign(marquee.style, { left: x1 + 'px', top: y1 + 'px', width: (x2 - x1) + 'px', height: (y2 - y1) + 'px' });
      marquee.hidden = false;
      drag.box = [x1, y1, x2, y2];
    }
  });
  function drawEdgesLive(items, dx, dy) {
    const moved = new Map(items.map((i) => [i.id, { x: snap(i.x + dx), y: snap(i.y + dy) }]));
    const byId = new Map(boardNodes(boardId).map((n) => [n.id, n.data]));
    for (const p of edgeLayer.querySelectorAll('path[data-id]')) {
      const e = byId.get(p.dataset.id); if (!e) continue;
      const a = byId.get(e.from), b = byId.get(e.to); if (!a || !b) continue;
      const am = moved.get(e.from) || a, bm = moved.get(e.to) || b;
      const ax = am.x + a.w / 2, ay = am.y + a.h / 2, bx = bm.x + b.w / 2, by = bm.y + b.h / 2;
      const ddx = Math.abs(bx - ax) * 0.4;
      p.setAttribute('d', `M${ax} ${ay} C${ax + ddx} ${ay}, ${bx - ddx} ${by}, ${bx} ${by}`);
    }
  }
  root.addEventListener('pointerup', (e) => {
    root.classList.remove('grabbing');
    if (!drag) return;
    if (drag.mode === 'move' && drag.moved) {
      const w = toWorld(e.clientX, e.clientY);
      const dx = w.x - drag.start.x, dy = w.y - drag.start.y;
      for (const it of drag.items) {
        const rec = S.records.get(it.id);
        if (rec) put({ ...rec, data: { ...rec.data, x: snap(it.x + dx), y: snap(it.y + dy) } });
      }
    }
    if (drag.mode === 'resize' && drag.nw) {
      const rec = S.records.get(drag.id);
      if (rec) put({ ...rec, data: { ...rec.data, w: drag.nw, h: drag.nh, x: drag.nx, y: drag.ny } });
    }
    if (drag.mode === 'marquee' && drag.box) {
      const [x1, y1, x2, y2] = drag.box;
      for (const n of boardNodes(boardId)) {
        if (n.data.type === 'edge') continue;
        const sx = view.x + n.data.x * view.z, sy = view.y + n.data.y * view.z;
        const sw = n.data.w * view.z, sh = n.data.h * view.z;
        if (sx < x2 && sx + sw > x1 && sy < y2 && sy + sh > y1) selected.add(n.id);
      }
    }
    marquee.hidden = true;
    drag = null;
    draw();
  });
  root.addEventListener('pointercancel', () => { drag = null; marquee.hidden = true; root.classList.remove('grabbing'); });
  root.addEventListener('dblclick', (e) => {
    const nodeDom = e.target.closest('.bnode');
    if (nodeDom) { startEdit(nodeDom.dataset.id); return; }
    const w = toWorld(e.clientX, e.clientY);
    addNode('note', w.x, w.y);
  });
  root.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomBy(e.deltaY < 0 ? 1.1 : 0.9, e.clientX, e.clientY);
    else { view.x -= e.deltaX; view.y -= e.deltaY; applyView(); }
  }, { passive: false });
  root.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- keyboard, the way Figma does it ----------
  function zoomToSelection() {
    const ids = [...selected].map((id) => S.records.get(id)).filter((r) => r && r.data.type !== 'edge');
    if (!ids.length) return fitToContent();
    frame(ids, 90, 2.4); draw();
  }
  function nudge(dx, dy) {
    if (!selected.size) return;
    for (const id of selected) {
      const r = S.records.get(id);
      if (r && r.data.type !== 'edge') put({ ...r, data: { ...r.data, x: r.data.x + dx, y: r.data.y + dy } });
    }
    draw();
  }
  root.addEventListener('keydown', (e) => {
    if (editing) { if (e.key === 'Escape') document.activeElement?.blur(); return; }
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === ' ') { spaceDown = true; root.classList.add('grabbing'); e.preventDefault(); return; }

    // zoom — Figma's set
    if (mod && (k === '=' || k === '+')) { e.preventDefault(); zoomBy(1.2); return; }
    if (mod && k === '-') { e.preventDefault(); zoomBy(1 / 1.2); return; }
    if (mod && k === '0') { e.preventDefault(); view.z = 1; applyView(); draw(); return; }
    if (e.shiftKey && k === '1') { e.preventDefault(); fitToContent(); return; }
    if (e.shiftKey && k === '2') { e.preventDefault(); zoomToSelection(); return; }

    if (mod && k === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if (mod && k === 'a') {
      e.preventDefault();
      selected = new Set(boardNodes(boardId).filter((n) => n.data.type !== 'edge').map((n) => n.id));
      draw(); return;
    }
    // front and back, the same keys Figma uses
    if (mod && (e.key === ']' || k === ']')) { e.preventDefault(); reorder(1); return; }
    if (mod && (e.key === '[' || k === '[')) { e.preventDefault(); reorder(-1); return; }
    if (mod && k === 'z') {
      e.preventDefault();
      const last = trash.pop(); if (last) { last.forEach((id) => setDeleted(id, 0)); draw(); }
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSelected(); return; }
    if (e.key === 'Enter' && selected.size === 1) { e.preventDefault(); startEdit([...selected][0]); return; }
    if (e.key === 'Escape') { selected = new Set(); linkFrom = null; tool = 'select'; syncTools(); draw(); return; }

    // arrows nudge by one, with shift by ten — same as Figma
    const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (arrows[k]) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      nudge(arrows[k][0] * step, arrows[k][1] * step);
      return;
    }

    // tools: V move, F frame, R rectangle, T text, S sticky, L line, H hand
    const map = { v: 'select', s: 'note', n: 'note', r: 'card', c: 'card', f: 'frame',
      t: 'text', l: 'arrow', a: 'arrow', h: 'hand' };
    if (map[k] && !mod) { tool = map[k]; linkFrom = null; syncTools(); }
  });
  root.addEventListener('keyup', (e) => { if (e.key === ' ') { spaceDown = false; root.classList.remove('grabbing'); } });

  // paste an image straight onto the board
  root.addEventListener('paste', async (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) return;
    e.preventDefault(); e.stopPropagation();
    const r = root.getBoundingClientRect();
    const w = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    for (const f of files) {
      try {
        const rec = await ctx.upload(f);
        addNode('card', w.x, w.y, { fileId: rec.id, w: 240, h: 170 });
      } catch (err) { ctx.toast('That file could not be added', { bad: true }); }
    }
  });

  // ---------- chrome ----------
  const toolbar = h('div', { class: 'board-tools', role: 'toolbar', 'aria-label': 'Board tools' });
  function syncTools() {
    root.dataset.tool = tool;          // also lets tests read the active tool
    fill(toolbar,
      TOOLS.map((t) => h('button', { class: 'iconbtn' + (tool === t.id ? ' on' : ''), title: t.label, 'aria-label': t.label,
        'aria-pressed': String(tool === t.id),
        onclick: () => { tool = t.id; linkFrom = null; syncTools(); root.focus(); } }, icon(t.icon, 19))),
      h('i', { class: 'sep' }),
      h('button', { class: 'iconbtn', title: 'Add a card linked to something you already saved', 'aria-label': 'Link an item',
        onclick: () => ctx.openPicker((rec) => {
          const r = root.getBoundingClientRect();
          const w = toWorld(r.left + r.width / 2, r.top + r.height / 2);
          addNode('card', w.x, w.y, { linkId: rec.id });
        }) }, icon('link', 19)),
      h('button', { class: 'iconbtn', title: 'Fit everything  (Shift+1)', 'aria-label': 'Fit everything',
        onclick: fitToContent }, icon('fit', 19)));
    // Duplicate and Delete are in the design panel and on the keyboard. Figma
    // keeps its toolbar to the tools, and so does this one.
  }
  syncTools();

  // ---------- properties, in a panel rather than over the canvas ----------
  // Floating the swatches above the selection covered whatever was behind it.
  // Figma keeps this at the edge of the screen for exactly that reason.
  const inspector = h('aside', { class: 'board-inspect' });
  const setOn = (patch) => {
    for (const id of selected) {
      const r = S.records.get(id);
      if (r) put({ ...r, data: { ...r.data, ...patch } });
    }
    draw();
  };
  function syncInspector() {
    const ids = [...selected].filter((id) => {
      const r = S.records.get(id); return r && r.data.type !== 'edge';
    });
    inspector.hidden = false;
    if (!ids.length) {
      fill(inspector,
        h('div', { class: 'bi-h' }, h('b', {}, 'Board'), h('span', { class: 'muted small' }, 'Nothing picked')),
        h('p', { class: 'bl-none muted small' }, 'Click something on the canvas to size it, colour it and set its text.'),
        h('div', { class: 'bi-sec' }, 'Zoom'),
        h('div', { class: 'bi-order' },
          h('button', { type: 'button', onclick: fitToContent }, 'Fit all'),
          h('button', { type: 'button', onclick: () => { view.z = 1; applyView(); draw(); } }, '100%')));
      return;
    }
    const one = ids.length === 1 ? S.records.get(ids[0]) : null;
    const d = one ? one.data : null;
    const live = one ? els.get(one.id) : null;    // mid-drag the element is ahead of the record
    const shown = (key) => {
      if (!d) return '';
      if (live && drag && drag.mode === 'resize' && drag.id === one.id) {
        const m = { x: drag.nx, y: drag.ny, w: drag.nw, h: drag.nh };
        if (m[key] != null) return Math.round(m[key]);
      }
      return Math.round(Number(d[key]) || 0);
    };
    const num = (label, key, min, max) => h('label', { class: 'bi-num' },
      h('span', {}, label),
      h('input', { type: 'number', value: shown(key), min, max, step: '1',
        onchange: (e) => { const v = Number(e.target.value);
          if (Number.isFinite(v)) setOn({ [key]: Math.min(max, Math.max(min, Math.round(v))) }); } }));

    const fs = d ? (Number(d.fs) || (d.type === 'text' ? 18 : 14)) : 14;
    const stepFs = (by) => setOn({ fs: Math.min(96, Math.max(9, fs + by)) });
    const op = d && d.op != null ? Math.round(Number(d.op) * 100) : 100;
    const rad = d ? (d.r != null ? Number(d.r) : (d.type === 'frame' ? 12 : 10)) : 10;

    fill(inspector,
      h('div', { class: 'bi-h' },
        h('b', {}, ids.length === 1 ? ({ note: 'Sticky', card: 'Card', frame: 'Frame', text: 'Text' }[d.type] || 'Shape') : `${ids.length} selected`),
        h('span', { class: 'muted small' }, ids.length === 1 ? 'Layer' : 'Multiple')),

      h('div', { class: 'bi-sec' }, 'Position'),
      d ? h('div', { class: 'bi-row' }, num('X', 'x', -20000, 20000), num('Y', 'y', -20000, 20000)) : null,

      h('div', { class: 'bi-sec' }, 'Size'),
      d ? h('div', { class: 'bi-row' }, num('W', 'w', 48, 4000), num('H', 'h', 32, 4000)) : null,
      d ? h('div', { class: 'bi-presets' }, [[240, 160], [320, 220], [440, 320], [700, 460]].map(([w, hh]) =>
        h('button', { type: 'button', class: d.w === w && d.h === hh ? 'on' : '',
          title: `Resize to ${w} by ${hh}`, onclick: () => setOn({ w, h: hh }) }, `${w}×${hh}`))) : null,

      h('div', { class: 'bi-sec' }, 'Appearance'),
      h('div', { class: 'bi-row' },
        h('label', { class: 'bi-num' }, h('span', {}, 'Opacity'),
          h('input', { type: 'number', min: '10', max: '100', step: '5', value: op,
            onchange: (e) => setOn({ op: Math.min(1, Math.max(0.1, Number(e.target.value) / 100)) }) })),
        h('label', { class: 'bi-num' }, h('span', {}, 'Radius'),
          h('input', { type: 'number', min: '0', max: '48', step: '1', value: rad,
            onchange: (e) => setOn({ r: Math.min(48, Math.max(0, Number(e.target.value))) }) }))),

      h('div', { class: 'bi-sec' }, 'Fill'),
      h('div', { class: 'bi-swatches' }, NOTE_COLORS.map((c) => h('button', {
        type: 'button', class: d && (d.color || NOTE_COLORS[0]) === c ? 'on' : '', style: { background: c },
        'data-c': c, 'aria-label': 'Fill colour', onclick: () => setOn({ color: c }) }))),

      h('div', { class: 'bi-sec' }, 'Text'),
      h('div', { class: 'bi-fs' },
        h('button', { type: 'button', 'aria-label': 'Smaller text', onclick: () => stepFs(-2) }, '−'),
        h('input', { type: 'number', min: '9', max: '96', value: fs, 'aria-label': 'Text size',
          onchange: (e) => setOn({ fs: Math.min(96, Math.max(9, Math.round(Number(e.target.value) || 14))) }) }),
        h('button', { type: 'button', 'aria-label': 'Bigger text', onclick: () => stepFs(2) }, '+')),
      h('div', { class: 'bi-sizes' }, [12, 14, 18, 24, 32, 48].map((n) => h('button', {
        type: 'button', class: fs === n ? 'on' : '', onclick: () => setOn({ fs: n }) }, String(n)))),
      h('div', { class: 'bi-aligns' }, [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']].map(([a, label]) =>
        h('button', { type: 'button', class: (d && d.align || 'left') === a ? 'on' : '',
          title: `Align ${label.toLowerCase()}`, onclick: () => setOn({ align: a }) }, label))),

      h('div', { class: 'bi-sec' }, 'Order'),
      h('div', { class: 'bi-order' },
        h('button', { type: 'button', title: 'Bring to front  (Ctrl+])', onclick: () => reorder(1) }, 'Front'),
        h('button', { type: 'button', title: 'Send to back  (Ctrl+[)', onclick: () => reorder(-1) }, 'Back')),

      h('div', { class: 'bi-acts' },
        h('button', { class: 'btn sm', type: 'button', onclick: duplicateSelected }, icon('dupe', 14), h('span', {}, 'Duplicate')),
        h('button', { class: 'btn sm danger', type: 'button', onclick: removeSelected }, icon('trash', 14), h('span', {}, 'Delete'))));
  }

  function reorder(dir) {
    const all = boardNodes(boardId).filter((n) => n.data.type !== 'edge');
    const zs = all.map((n) => n.data.z || 0);
    const edge = dir > 0 ? Math.max(0, ...zs) + 1 : Math.min(0, ...zs) - 1;
    let i = 0;
    for (const id of selected) {
      const r = S.records.get(id);
      if (r && r.data.type !== 'edge') put({ ...r, data: { ...r.data, z: edge + dir * i++ } });
    }
    draw();
  }

  const zoomBar = h('div', { class: 'board-zoom' },
    h('button', { class: 'iconbtn sm', 'aria-label': 'Zoom out', onclick: () => zoomBy(0.85) }, icon('zoomOut', 17)),
    h('b', {}, '100%'),
    h('button', { class: 'iconbtn sm', 'aria-label': 'Zoom in', onclick: () => zoomBy(1.18) }, icon('zoomIn', 17)),
    h('button', { class: 'iconbtn sm', 'aria-label': 'Fit everything on screen', title: 'Fit  (Ctrl+0)', onclick: fitToContent }, icon('fit', 17)));

  const empty = h('div', { class: 'board-empty empty', style: { position: 'absolute', inset: '0', pointerEvents: 'none' } },
    h('span', { class: 'empty-ico' }, icon('board', 22)),
    h('h3', {}, 'An empty board'),
    h('p', { class: 'muted' }, 'Double-click anywhere to drop a sticky note, or pick a tool below.'));

  // The shortcut list used to sit over the top-left of the canvas, which is
  // exactly where people start drawing. It lives behind a key now.
  const SHORTCUTS = [
    ['V', 'Move'], ['S', 'Sticky note'], ['R', 'Card'], ['F', 'Frame'], ['T', 'Text'],
    ['L', 'Connector'], ['H', 'Pan'], ['Space', 'Hold to pan'], ['Enter', 'Edit the text'],
    ['Double-click', 'New sticky, or edit'], ['Shift drag', 'Keep the proportions'],
    ['Arrows', 'Nudge by 1'], ['Shift arrows', 'Nudge by 10'],
    ['Ctrl D', 'Duplicate'], ['Ctrl A', 'Select all'], ['Ctrl Z', 'Undo a delete'],
    ['Ctrl ]', 'Bring to front'], ['Ctrl [', 'Send to back'],
    ['Ctrl +', 'Zoom in'], ['Ctrl −', 'Zoom out'], ['Ctrl 0', 'Zoom to 100%'],
    ['Shift 1', 'Fit everything'], ['Shift 2', 'Zoom to what is picked'],
    ['Delete', 'Delete'], ['Esc', 'Drop the selection'],
  ];
  const hint = h('div', { class: 'board-hint', hidden: true },
    h('div', { class: 'bh-h' }, h('b', {}, 'Keyboard shortcuts')),
    h('dl', {}, SHORTCUTS.map(([k, what]) => [h('dt', {}, h('b', {}, k)), h('dd', {}, what)])));
  const hintBtn = h('button', { class: 'iconbtn sm', 'aria-label': 'Keyboard shortcuts', title: 'Keyboard shortcuts',
    onclick: () => { hint.hidden = !hint.hidden; } }, icon('help', 17));
  zoomBar.append(hintBtn);
  root.append(layers, hint, empty, inspector, toolbar, zoomBar);

  applyView();
  requestAnimationFrame(() => { draw(); if (!view.touched) fitToContent(); root.focus({ preventScroll: true }); });
  root.redraw = draw;
  return root;
}

function loadView(id) {
  try {
    const v = JSON.parse(localStorage.getItem('lv_board_' + id) || 'null');
    if (v && Number.isFinite(v.x)) return { ...v, touched: true };
  } catch { /* ignore */ }
  return { x: 0, y: 0, z: 1, touched: false };
}
let saveT = null;
function saveView(id, v) {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem('lv_board_' + id, JSON.stringify({ x: v.x, y: v.y, z: v.z })); } catch { /* ignore */ }
  }, 300);
}
