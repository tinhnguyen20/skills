/* homework · runtime.js — the only script in the student file. No libraries; works offline from file://.
 * - collects answers from [data-field] inputs, tap-to-plot figures (svg[data-plot]) and drawing pads (.hw-work)
 * - autosaves to localStorage (best effort) and restores from it or from the file's own hw-answers block
 * - "Save my work" writes a copy of this page with the answers inside (share sheet on iPad, download elsewhere)
 * - shows marks from a hw-marks block written by /homework check
 * window.HW exposes snapshot(), serialize(), restore() for tests.
 */
(function () {
  'use strict';
  var PRISTINE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
  var NS = 'http://www.w3.org/2000/svg';
  var meta = function (n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute('content') : ''; };
  var ID = meta('homework-id') || 'HW';
  var SLUG = meta('homework-slug') || 'homework';
  var STORE = 'homework:' + ID;
  var PEN = '#1b4fd6';
  var plots = [], pads = [], fingerMode = false, dirty = false, timer = null;

  function readJSON(id) {
    var el = document.getElementById(id);
    if (!el) return null;
    try { return JSON.parse(el.textContent || 'null'); } catch (e) { return null; }
  }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; }
  function round(v, d) { var f = Math.pow(10, d || 6); return Math.round(v * f) / f; }

  /* words come from the build (render.js writes them to <html data-ui>), so they match the worksheet's language */
  var UI = {}; try { UI = JSON.parse(document.documentElement.getAttribute('data-ui') || '{}'); } catch (e) { UI = {}; }
  function T(k, v) { var s = UI[k] || k; for (var n in v || {}) s = s.replace('{' + n + '}', v[n]); return s; }

  /* ---------------------------------------------------------- top bar */
  var bar = el('div', { 'class': 'hw-topbar hw-screen-only' });
  var title = el('div', { 'class': 'hw-tb-title' }, document.title);
  var status = el('span', { 'class': 'hw-tb-status' }, '');
  var fingerBtn = el('button', { 'class': 'hw-btn', type: 'button', title: T('fingerTip') }, T('fingerOff'));
  var saveBtn = el('button', { 'class': 'hw-btn hw-primary', type: 'button' }, T('save'));
  bar.appendChild(title); bar.appendChild(status); bar.appendChild(fingerBtn); bar.appendChild(saveBtn);
  document.body.insertBefore(bar, document.body.firstChild);
  function setStatus(t) { status.textContent = t; }
  function clock() { return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }

  /* ---------------------------------------------------------- plots */
  function svgPoint(svg, e) {
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  function setupPlot(svg) {
    var m; try { m = JSON.parse(svg.getAttribute('data-plot')); } catch (e) { return; }
    var layer = document.createElementNS(NS, 'g'); layer.setAttribute('class', 'hw-plot-layer'); svg.appendChild(layer);
    var P = { field: m.field, m: m, points: [], svg: svg, layer: layer };
    var lin = function (v, a) { return a[2] + (v - a[0]) * (a[3] - a[2]) / (a[1] - a[0]); };
    var inv = function (p, a) { return a[0] + (p - a[2]) * (a[1] - a[0]) / (a[3] - a[2]); };
    P.toPx = function (pt) { return [lin(pt[0], m.x), m.dims === 1 ? m.y0 : lin(pt[1], m.y)]; };
    function snap(v, lo, hi) {
      if (m.snap) v = Math.round(v / m.snap) * m.snap; else v = round(v, 2);
      return round(Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), v)), 6);
    }
    svg.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var p = svgPoint(svg, e), A = m.area;
      if (p.x < A.x0 - 18 || p.x > A.x1 + 18 || p.y < A.y0 - 18 || p.y > A.y1 + 18) return;
      e.preventDefault();
      var hit = -1;
      P.points.forEach(function (q, i) { var s = P.toPx(q); if (Math.hypot(s[0] - p.x, s[1] - p.y) < 18) hit = i; });
      if (hit >= 0) P.points.splice(hit, 1);
      else {
        var dx = snap(inv(p.x, m.x), m.x[0], m.x[1]);
        var pt = m.dims === 1 ? [dx] : [dx, snap(inv(p.y, m.y), m.y[0], m.y[1])];
        if (P.points.length >= (m.max || 1)) P.points.shift();
        P.points.push(pt);
      }
      drawPlot(P); changed();
    });
    plots.push(P);
  }
  function drawPlot(P) {
    var m = P.m, L = P.layer;
    while (L.firstChild) L.removeChild(L.firstChild);
    var px = P.points.map(P.toPx);
    function line(x1, y1, x2, y2) {
      var l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
      l.setAttribute('stroke', PEN); l.setAttribute('stroke-width', 3); l.setAttribute('stroke-linecap', 'round'); L.appendChild(l);
    }
    if (px.length >= 2 && m.mode === 'segment') line(px[0][0], px[0][1], px[1][0], px[1][1]);
    if (px.length >= 2 && m.mode === 'line' && m.dims === 2) {
      var A = m.area, a = px[0], b = px[1];
      if (Math.abs(b[0] - a[0]) < 1e-9) line(a[0], A.y0, a[0], A.y1);
      else {
        var k = (b[1] - a[1]) / (b[0] - a[0]), ends = [];
        [[A.x0, a[1] + k * (A.x0 - a[0])], [A.x1, a[1] + k * (A.x1 - a[0])]].forEach(function (p) { ends.push(p); });
        if (Math.abs(k) > 1e-9) [[a[0] + (A.y0 - a[1]) / k, A.y0], [a[0] + (A.y1 - a[1]) / k, A.y1]].forEach(function (p) { ends.push(p); });
        var inside = ends.filter(function (p) { return p[0] >= A.x0 - 0.5 && p[0] <= A.x1 + 0.5 && p[1] >= A.y0 - 0.5 && p[1] <= A.y1 + 0.5; });
        inside.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1]; });
        if (inside.length >= 2) line(inside[0][0], inside[0][1], inside[inside.length - 1][0], inside[inside.length - 1][1]);
      }
    }
    px.forEach(function (p, i) {
      var c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', 8);
      c.setAttribute('fill', PEN); c.setAttribute('stroke', '#fff'); c.setAttribute('stroke-width', 2); L.appendChild(c);
      if (m.dims === 2) {
        var t = document.createElementNS(NS, 'text');
        t.setAttribute('x', p[0] + 11); t.setAttribute('y', p[1] - 10); t.setAttribute('font-size', 14); t.setAttribute('fill', PEN);
        t.setAttribute('stroke', '#fff'); t.setAttribute('stroke-width', 4); t.setAttribute('paint-order', 'stroke');
        t.textContent = '(' + P.points[i][0] + ', ' + P.points[i][1] + ')'; L.appendChild(t);
      }
    });
  }

  /* ---------------------------------------------------------- drawing pads */
  function setupPad(work) {
    var canvas = el('canvas', { 'class': 'hw-pad hw-screen-only' });
    var tools = el('div', { 'class': 'hw-pad-tools hw-screen-only' });
    var undo = el('button', { type: 'button' }, T('undo')), clear = el('button', { type: 'button' }, T('clear'));
    tools.appendChild(undo); tools.appendChild(clear);
    work.appendChild(canvas); work.appendChild(tools);
    var P = { field: work.getAttribute('data-field'), strokes: [], canvas: canvas, work: work, cur: null };
    function size() {
      var dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(work.clientWidth * dpr); canvas.height = Math.round(work.clientHeight * dpr);
      redraw(P);
    }
    function pos(e) {
      var r = canvas.getBoundingClientRect(), k = work.clientWidth / (r.width || 1);
      return [round((e.clientX - r.left) * k, 1), round((e.clientY - r.top) * k, 1), round(e.pressure || 0.5, 2)];
    }
    var allow = function (e) { return e.pointerType === 'pen' || e.pointerType === 'mouse' || fingerMode; };
    canvas.addEventListener('touchstart', function (e) {
      var t = e.touches[0];
      if ((t && t.touchType === 'stylus') || fingerMode) e.preventDefault();   // keep the page still while writing
    }, { passive: false });
    canvas.addEventListener('pointerdown', function (e) {
      if (!allow(e)) return;
      e.preventDefault();
      try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      P.cur = { w: e.pointerType === 'pen' ? 1 : 0, pts: [pos(e)] };
      P.strokes.push(P.cur);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!P.cur) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(function (ev) { P.cur.pts.push(pos(ev)); });
      drawStroke(P, P.cur, true);
    });
    var end = function () { if (P.cur) { P.cur = null; changed(); } };
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', end);
    undo.addEventListener('click', function () { P.strokes.pop(); redraw(P); changed(); });
    clear.addEventListener('click', function () { if (P.strokes.length && confirm(T('clearAsk'))) { P.strokes = []; redraw(P); changed(); } });
    P.size = size;
    pads.push(P);
    size();
  }
  function strokeWidth(s, p) { return s.w ? 1.2 + 2.6 * (p || 0.5) : 2.6; }
  function drawStroke(P, s, lastOnly, ctx, scale) {
    ctx = ctx || P.canvas.getContext('2d');
    scale = scale || (P.canvas.width / (P.work.clientWidth || 1));
    ctx.save(); ctx.scale(scale, scale);
    ctx.strokeStyle = PEN; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var pts = s.pts, start = lastOnly ? Math.max(1, pts.length - 4) : 1;
    if (pts.length === 1) { ctx.fillStyle = PEN; ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], strokeWidth(s, pts[0][2]) / 2, 0, 7); ctx.fill(); }
    for (var i = start; i < pts.length; i++) {
      ctx.lineWidth = strokeWidth(s, pts[i][2]);
      ctx.beginPath(); ctx.moveTo(pts[i - 1][0], pts[i - 1][1]); ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
    }
    ctx.restore();
  }
  function redraw(P) {
    var ctx = P.canvas.getContext('2d');
    ctx.clearRect(0, 0, P.canvas.width, P.canvas.height);
    P.strokes.forEach(function (s) { drawStroke(P, s, false, ctx); });
  }
  function padPNG(P) {
    var w = P.work.clientWidth, h = P.work.clientHeight, c = document.createElement('canvas');
    c.width = w * 2; c.height = h * 2;
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    P.strokes.forEach(function (s) { drawStroke(P, s, false, ctx, 2); });
    return c.toDataURL('image/png');
  }

  /* ---------------------------------------------------------- math preview */
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺', 'n': 'ⁿ', 'x': 'ˣ', '(': '⁽', ')': '⁾' };
  function pretty(s) {
    var sup = function (t) { return t.split('').every(function (c) { return SUP[c]; }) ? t.split('').map(function (c) { return SUP[c]; }).join('') : '^(' + t + ')'; };
    return s.replace(/\^\{([^}]*)\}|\^\(([^)]*)\)|\^(-?[0-9a-z]+)/gi, function (_, a, b, c) { return sup(a || b || c); })
      .replace(/sqrt\s*\(/gi, '√(').replace(/\bpi\b/gi, 'π').replace(/<=/g, '≤').replace(/>=/g, '≥').replace(/\*/g, '·').replace(/-/g, '−');
  }
  function setupMath(input) {
    var wrap = el('span', { 'class': 'hw-math-wrap' });
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    var pv = el('span', { 'class': 'hw-math-preview hw-screen-only' });
    wrap.appendChild(pv);
    var upd = function () { pv.textContent = input.value.trim() ? 'reads as  ' + pretty(input.value) : ''; };
    input.addEventListener('input', upd); input._upd = upd;
  }

  /* ---------------------------------------------------------- collect / restore */
  function snapshot(withPng) {
    var f = {};
    $all('input[data-field]:not([type=radio]):not([type=checkbox]), textarea[data-field], select[data-field]').forEach(function (e) { if (e.value !== '') f[e.getAttribute('data-field')] = e.value; });
    $all('input[type=radio][data-field]:checked').forEach(function (e) { f[e.getAttribute('data-field')] = e.value; });
    $all('input[type=checkbox][data-field]:checked').forEach(function (e) { var k = e.getAttribute('data-field'); (f[k] = f[k] || []).push(e.value); });
    plots.forEach(function (P) { if (P.points.length) f[P.field] = P.points.map(function (p) { return p.slice(); }); });
    var pd = {};
    pads.forEach(function (P) { if (P.strokes.length) { pd[P.field] = { strokes: P.strokes }; if (withPng) pd[P.field].png = padPNG(P); } });
    return { id: ID, version: 1, student: f._name || '', date: f._date || '', savedAt: new Date().toISOString(), fields: f, pads: pd };
  }
  function restore(data) {
    if (!data || !data.fields) return;
    var f = data.fields;
    $all('input[data-field]:not([type=radio]):not([type=checkbox]), textarea[data-field], select[data-field]').forEach(function (e) {
      var k = e.getAttribute('data-field'); if (k in f) { e.value = f[k]; if (e._upd) e._upd(); }
    });
    $all('input[type=radio][data-field]').forEach(function (e) { e.checked = f[e.getAttribute('data-field')] === e.value; });
    $all('input[type=checkbox][data-field]').forEach(function (e) { var v = f[e.getAttribute('data-field')]; e.checked = Array.isArray(v) && v.indexOf(e.value) >= 0; });
    plots.forEach(function (P) { var v = f[P.field]; P.points = Array.isArray(v) ? v.map(function (p) { return Array.isArray(p) ? p : [p]; }) : []; drawPlot(P); });
    pads.forEach(function (P) { var v = (data.pads || {})[P.field]; P.strokes = v && v.strokes ? v.strokes : []; redraw(P); });
  }
  function serialize() {
    var data = snapshot(true);
    var json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    var re = /(<script id="hw-answers" type="application\/json">)[\s\S]*?(<\/script>)/;
    var html = re.test(PRISTINE) ? PRISTINE.replace(re, function (_, a, b) { return a + json + b; })
      : PRISTINE.replace('</body>', '<script id="hw-answers" type="application/json">' + json + '<\/script></body>');
    return { html: html, data: data };
  }

  function changed() {
    dirty = true; setStatus(T('editing'));
    clearTimeout(timer);
    timer = setTimeout(function () {
      try { localStorage.setItem(STORE, JSON.stringify(snapshot(false))); setStatus(T('autosaved', { t: clock() })); }
      catch (e) { setStatus(T('notSaved')); }
    }, 500);
  }

  function filename(data) {
    var who = String(data.student || 'student').trim().toLowerCase().replace(/[^a-z0-9\- ]+/g, '').replace(/\s+/g, '-') || 'student';
    return SLUG + '-' + who + '-' + data.savedAt.slice(0, 10) + '.html';
  }
  function save() {
    var out = serialize(), name = filename(out.data);
    var file = null;
    try { file = new File([out.html], name, { type: 'text/html' }); } catch (e) { /* old browsers */ }
    var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (file && touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).then(function () { dirty = false; setStatus(T('saved', { t: clock(), name: name })); })
        .catch(function (e) { if (e && e.name !== 'AbortError') download(out.html, name); });
      return;
    }
    download(out.html, name);
  }
  function download(html, name) {
    var url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    var a = el('a', { href: url, download: name }); document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 5000);
    dirty = false; setStatus(T('saved', { t: clock(), name: name }));
  }

  /* ---------------------------------------------------------- marks from /homework check */
  function showMarks(M) {
    if (!M || !M.questions) return;
    document.documentElement.classList.add('hw-has-marks');
    var banner = el('div', { 'class': 'hw-scorebanner hw-screen-only' });
    banner.innerHTML = '<b>' + escapeHTML(T('checked', { a: M.earned, b: M.total })) + '</b>' + (M.message ? ' — ' + escapeHTML(M.message) : '') +
      '<br><span style="color:#5b6573;font-size:15px">' + escapeHTML(T('fixIt')) + '</span>';
    bar.insertAdjacentElement('afterend', banner);
    Object.keys(M.questions).forEach(function (qid) {
      var q = M.questions[qid], sec = document.querySelector('.hw-q[data-q="' + qid + '"]');
      if (!sec) return;
      var cls = { right: 'hw-m-right', wrong: 'hw-m-wrong', partial: 'hw-m-partial' }[q.result] || 'hw-m-partial';
      sec.classList.add(cls);
      var sym = { right: '✓', wrong: '✗', partial: '½' }[q.result] || '?';
      var box = el('div', { 'class': 'hw-markbox hw-screen-only' });
      box.innerHTML = '<b>' + sym + ' ' + q.earned + '/' + q.points + '</b><span>' + escapeHTML(q.hint || (q.result === 'right' ? T('niceWork') : '')) + '</span>';
      sec.querySelector('.hw-q-head').insertAdjacentElement('afterend', box);
    });
  }
  function escapeHTML(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ---------------------------------------------------------- wire up */
  $all('svg[data-plot]').forEach(setupPlot);
  $all('.hw-work[data-field]').forEach(setupPad);
  $all('input.hw-math').forEach(setupMath);
  document.addEventListener('input', function (e) { if (e.target.closest && e.target.closest('[data-field]')) changed(); });
  document.addEventListener('change', function (e) { if (e.target.closest && e.target.closest('[data-field]')) changed(); });
  fingerBtn.addEventListener('click', function () {
    fingerMode = !fingerMode;
    fingerBtn.textContent = T(fingerMode ? 'fingerOn' : 'fingerOff');
    fingerBtn.classList.toggle('hw-on', fingerMode);
    pads.forEach(function (P) { P.canvas.style.touchAction = fingerMode ? 'none' : ''; });
  });
  saveBtn.addEventListener('click', save);
  window.addEventListener('resize', function () { pads.forEach(function (P) { P.size(); }); });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  var fromFile = readJSON('hw-answers'), local = null;
  try { local = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { local = null; }
  var best = fromFile && fromFile.fields ? fromFile : null;
  if (local && local.fields && (!best || (local.savedAt || '') > (best.savedAt || ''))) best = local;
  if (best) { restore(best); setStatus(T('restored', { t: new Date(best.savedAt).toLocaleString() })); }
  else setStatus(T('autosaveNote'));
  showMarks(readJSON('hw-marks'));

  window.HW = { snapshot: snapshot, serialize: serialize, restore: restore, id: ID };
})();
