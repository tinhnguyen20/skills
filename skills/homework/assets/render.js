/* homework · render.js — turns a WORKSHEET spec into US Letter pages (student view or answer-key view).
 * Build time only: build.py loads this with d3 + KaTeX in headless Chrome, then keeps the drawn DOM and drops
 * every <script data-build>. The student file therefore never contains the spec, the answers or the rubric.
 * Output for build.py: <script id="hw-report" type="application/json"> with errors, warnings, layout map, key.
 */
(function () {
  'use strict';
  const PAGE_W = 816, PAGE_H = 1056, MARGIN = 48, BODY_W = 720, BODY_H = 940;
  const FIG = () => window.HW_FIGURES;

  const BANDS = {
    k2: { id: 'k2', name: 'K–2', font: 'Andika', fs: 22, small: 18, h1: 34, h2: 24, num: 22, numSize: 40, lh: 1.45, box: 62, rule: 52, work: 220, minWork: 168, wide: 1.2, gap: 30, minText: 16, fig: 20, plane: 300, bubble: 38, accent: '#e76f51', accentLight: '#fde7df' },
    g35: { id: 'g35', name: '3–5', font: 'Andika', fs: 18, small: 15, h1: 30, h2: 20, num: 18, numSize: 34, lh: 1.45, box: 52, rule: 42, work: 168, minWork: 144, wide: 1.15, gap: 24, minText: 13, fig: 16, plane: 320, bubble: 32, accent: '#1a8f7e', accentLight: '#d8f1ec' },
    g68: { id: 'g68', name: '6–8', font: 'Lexend', fs: 15, small: 13.5, h1: 26, h2: 18, num: 16, numSize: 30, lh: 1.42, box: 44, rule: 34, work: 160, minWork: 0, wide: 1, gap: 20, minText: 12, fig: 14, plane: 330, bubble: 28, accent: '#2a6fdb', accentLight: '#dfe9fb' },
    g912: { id: 'g912', name: '9–12', font: 'Lexend', fs: 13.5, small: 12.5, h1: 24, h2: 17, num: 15, numSize: 28, lh: 1.4, box: 44, rule: 32, work: 140, minWork: 0, wide: 1, gap: 18, minText: 11, fig: 13, plane: 330, bubble: 26, accent: '#3d4a8f', accentLight: '#e2e5f5' },
  };
  // Grade 6 reads like 6–8 but still writes large.
  const GRADE6 = { ...BANDS.g68, box: 48, rule: 38, work: 150, minWork: 120, wide: 1.1 };

  function bandOf(grade) {
    const g = String(grade ?? '').trim().toLowerCase();
    if (['k', 'pre-k', 'prek', 'kindergarten', 'tk'].includes(g)) return BANDS.k2;
    const n = parseInt(g, 10);
    if (Number.isNaN(n)) return /college|ap|university/.test(g) ? BANDS.g912 : BANDS.g68;
    return n <= 2 ? BANDS.k2 : n <= 5 ? BANDS.g35 : n === 6 ? GRADE6 : n <= 8 ? BANDS.g68 : BANDS.g912;
  }

  const TYPES = ['choice', 'multi', 'short', 'math', 'fill', 'match', 'table', 'plot', 'label', 'work'];
  const WORK_DEFAULT = { choice: 'none', multi: 'none', match: 'none', label: 'none', plot: 'none', table: 'none', short: 'M', math: 'M', fill: 'M', work: 'L' };
  const LETTERS = 'ABCDEFGHIJ';
  const PART_LETTERS = 'abcdefghij';

  let R; // per-render state

  /* ------------------------------------------------------------ small DOM helpers */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ------------------------------------------------------------ rich text: $tex$, $$tex$$, **bold**, *italic*, {{}} blanks, \n */
  function texHTML(tex, display) {
    try {
      return window.katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore', output: 'html', trust: false });
    } catch (e) {
      if (R) R.errors.push({ type: 'latex', message: `${e.message} in $${tex}$` });
      return `<span class="katex-error">${esc(tex)}</span>`;
    }
  }
  function textHTML(s, opts) {
    let t = esc(s);
    if (opts.blanks) t = t.replace(/\{\{\s*\}\}/g, () => `<span class="hw-slot"></span>`);
    t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*(\S(?:[^*]*?\S)?)\*(?![*\w])/g, '$1<em>$2</em>');
    return t.replace(/\n/g, '<br>');
  }
  function rich(text, opts = {}) {
    if (text === undefined || text === null) return '';
    text = String(text);
    let out = '', buf = '', i = 0;
    const flush = () => { if (buf) { out += textHTML(buf, opts); buf = ''; } };
    while (i < text.length) {
      const c = text[i];
      if (c === '\\' && text[i + 1] === '$') { buf += '$'; i += 2; continue; }
      if (c === '$') {
        const display = text[i + 1] === '$', open = display ? 2 : 1;
        let close = i + open;
        while (true) { close = text.indexOf(display ? '$$' : '$', close); if (close === -1 || text[close - 1] !== '\\') break; close += 1; }
        if (close === -1) {
          if (R) R.warnings.push({ type: 'dollar', message: `unmatched $ in "${text.slice(0, 60)}"; write \\\\$ for a money sign` });
          buf += c; i++; continue;
        }
        flush();
        out += texHTML(text.slice(i + open, close), display);
        i = close + open;
        continue;
      }
      buf += c; i++;
    }
    flush();
    return out;
  }
  function plain(text) { return text === undefined || text === null ? '' : String(text); }

  /* ------------------------------------------------------------ words the student sees
     meta.lang picks a table; meta.ui overrides single entries (that is how any other language is added).
     The resolved table is written to <html data-ui> so runtime.js uses the same words. */
  const UI = {
    en: {
      grade: 'Grade', name: 'Name', date: 'Date', score: 'Score', answer: 'Answer:', pt: 'pt', pts: 'pts',
      showWork: 'Show your work', showWorkHere: 'Show your work here.', wordBank: 'Word bank:',
      minutes: 'About {n} min', questions: '{n} questions', points: '{n} points', page: 'Page {i} of {n}',
      plotLine1: 'Mark your point on the number line.', plotLineN: 'Mark your points on the number line.',
      plotTwoLine: 'Plot two points, then draw the line through them.', plotSegment: 'Plot both endpoints and connect them.', plotGrid: 'Plot your points on the grid.',
      // used by runtime.js
      save: 'Save my work', fingerOn: 'Finger draw: on', fingerOff: 'Finger draw: off', fingerTip: 'Draw in the work boxes with your finger (Apple Pencil always draws)',
      undo: 'Undo', clear: 'Clear', clearAsk: 'Clear this work box?', editing: 'Editing…', autosaved: 'Autosaved {t} · tap Save to keep a copy',
      notSaved: 'Not saved yet · tap Save my work', saved: 'Saved {t} as {name}', restored: 'Restored your answers from {t}', autosaveNote: 'Answers save on this device as you go',
      checked: 'Checked: {a} / {b}', fixIt: 'Fix the ones marked ✗ or ½, then tap Save my work again.', niceWork: 'Nice work!',
    },
    vi: {
      grade: 'Lớp', name: 'Tên', date: 'Ngày', score: 'Điểm', answer: 'Trả lời:', pt: 'điểm', pts: 'điểm',
      showWork: 'Em làm bài ở đây', showWorkHere: 'Em viết vào đây nhé.', wordBank: 'Các từ gợi ý:',
      minutes: 'Khoảng {n} phút', questions: '{n} câu', points: '{n} điểm', page: 'Trang {i}/{n}',
      plotLine1: 'Chấm điểm của em lên tia số.', plotLineN: 'Chấm các điểm của em lên tia số.',
      plotTwoLine: 'Chấm hai điểm rồi vẽ đường thẳng đi qua hai điểm đó.', plotSegment: 'Chấm hai đầu mút rồi nối lại.', plotGrid: 'Chấm các điểm lên lưới ô vuông.',
      save: 'Lưu bài làm', fingerOn: 'Vẽ bằng ngón tay: bật', fingerOff: 'Vẽ bằng ngón tay: tắt', fingerTip: 'Vẽ vào ô làm bài bằng ngón tay (bút Apple Pencil luôn vẽ được)',
      undo: 'Quay lại', clear: 'Xóa', clearAsk: 'Xóa hết trong ô này?', editing: 'Đang viết…', autosaved: 'Đã tự lưu lúc {t} · bấm Lưu bài làm để giữ một bản',
      notSaved: 'Chưa lưu được · bấm Lưu bài làm', saved: 'Đã lưu lúc {t} với tên {name}', restored: 'Đã lấy lại bài làm của em lúc {t}', autosaveNote: 'Bài làm tự lưu trên máy này khi em viết',
      checked: 'Đã chấm: {a} / {b}', fixIt: 'Em sửa những câu có dấu ✗ hoặc ½, rồi bấm Lưu bài làm lần nữa nhé.', niceWork: 'Giỏi lắm!',
    },
  };
  function T(key, vars) {
    let s = (R && R.ui && R.ui[key]) ?? UI.en[key] ?? key;
    for (const [k, v] of Object.entries(vars || {})) s = s.replace('{' + k + '}', v);
    return s;
  }
  const ptsText = (n) => `${n} ${n === 1 ? T('pt') : T('pts')}`;

  /* ------------------------------------------------------------ spec normalisation + validation */
  function err(type, q, message) { R.errors.push({ type, q: q && q.id, message }); }
  function warn(type, q, message) { R.warnings.push({ type, q: q && q.id, message }); }

  function normalizeSpec(spec) {
    if (!spec || typeof spec !== 'object') throw new Error('WORKSHEET is missing: worksheet.js must define const WORKSHEET = {...}');
    const meta = Object.assign({ title: 'Practice', grade: 5, mode: 'electronic', subject: 'math', difficulty: 'mixed', showPoints: true }, spec.meta || {});
    if (!spec.meta || !spec.meta.title) err('spec', null, 'meta.title is required');
    let sections = spec.sections || [{ questions: spec.questions || [] }];
    let n = 0;
    const ids = new Set();
    for (const s of sections) {
      for (const q of s.questions || []) {
        n += 1;
        q.number = n;
        q.id = q.id || `q${n}`;
        if (ids.has(q.id)) err('spec', q, `duplicate question id ${q.id}`);
        ids.add(q.id);
        if (q.parts) {
          q.parts.forEach((p, i) => { p.letter = PART_LETTERS[i]; p.type = p.type || 'short'; p.points = p.points ?? 1; });
          q.points = q.points ?? q.parts.reduce((a, p) => a + p.points, 0);
        } else {
          q.type = q.type || 'short';
          q.points = q.points ?? 1;
        }
      }
    }
    return { meta, sections, count: n };
  }

  function normRubric(q) {
    const r = q.rubric;
    if (!r) return null;
    return r.map((x) => typeof x === 'string' ? (() => { const m = x.match(/^\s*(\d+(?:\.\d+)?)\s*(?:pts?|points?)?\s*[:\-–—]\s*(.*)$/i); return m ? { pts: +m[1], desc: m[2] } : { pts: null, desc: x }; })() : { pts: x.pts ?? x.points ?? null, desc: x.desc ?? x.text ?? '' });
  }

  function workHeight(item) {
    let w = item.work ?? (item.type === 'short' && item.lines > 1 ? 'none' : WORK_DEFAULT[item.type] || 'none');
    if (w === true) w = 'M';
    if (w === false || w === 'none' || w === 0) return 0;
    const b = R.band;
    let px = typeof w === 'number' ? w * 96 : ({ S: 0.5, M: 1, L: 1.6, XL: 2.2 })[w] * b.work;
    if (!px) { warn('spec', item, `unknown work size ${w}`); px = b.work; }
    if (R.meta.mode === 'electronic' && typeof w !== 'number') px *= 0.85;
    // Below grade 7 a box is never smaller than a child can write in, whatever the spec asks.
    if (px < b.minWork) {
      if (typeof w === 'number') warn('work-raised', item, `work: ${w} in is too small for this grade; using ${(b.minWork / 96).toFixed(2)} in`);
      px = b.minWork;
    }
    return Math.round(px);
  }

  /* ------------------------------------------------------------ figures */
  function drawFigure(spec, q, opts = {}) {
    const F = FIG();
    const kind = spec.kind;
    if (!F.kinds[kind]) { err('figure', q, `unknown figure kind "${kind}"`); return { el: h('div'), scales: null }; }
    const avail = opts.avail || (BODY_W - R.band.numSize - 12);
    const [dw, dh] = F.DEFAULT_SIZE[kind](spec, R.band, avail);
    const w = Math.round(spec.width || dw), hgt = Math.round(spec.height || dh);
    const holder = h('div', { class: 'hw-fig-wrap' });
    R.measureHost.append(holder);
    const svg = d3.select(holder).append('svg').attr('class', 'hw-fig').attr('width', w).attr('height', hgt).attr('data-kind', kind)
      .attr('font-family', R.band.font);
    const ctx = F.makeCtx(svg, spec, { band: R.band, view: R.view, q });
    let scales = null;
    try { scales = F.kinds[kind](svg, spec, ctx) || null; } catch (e) { err('figure', q, `${kind}: ${e.message}`); }
    // label overlap check
    const L = ctx.labels;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ix > 2 && iy > 2) {
        err('label-overlap', q, `figure ${kind}: "${a.text}" overlaps "${b.text}"`);
      }
    }
    for (const b of L) if (b.x < -2 || b.y < -2 || b.x + b.w > w + 2 || b.y + b.h > hgt + 2) warn('label-clipped', q, `figure ${kind}: label "${b.text}" runs outside the ${w}×${hgt} figure; give it more width/height or padding`);
    if (w > avail + 1) err('figure-too-wide', q, `figure ${kind} is ${w}px wide; at most ${Math.floor(avail)}px fit here`);
    return { el: holder, svg, scales, ctx, w, h: hgt };
  }

  function figuresRow(figs, q, avail) {
    const list = Array.isArray(figs) ? figs : [figs];
    const row = h('div', { class: 'hw-figs' });
    const out = [];
    const per = list.length > 1 ? (avail - 18 * (list.length - 1)) / list.length : avail;
    for (const f of list) {
      const r = drawFigure(f, q, { avail: list.length > 1 ? Math.max(per, 120) : avail });
      if (f.caption) r.el.append(h('div', { class: 'hw-caption', html: rich(f.caption) }));
      row.append(r.el); out.push(r);
    }
    return { row, figs: out };
  }

  function staticTable(t) {
    const tbl = h('table', { class: 'hw-table' });
    if (t.columns) tbl.append(h('tr', {}, t.columns.map((c) => h('th', { html: rich(c) }))));
    for (const row of t.rows || []) tbl.append(h('tr', {}, row.map((c) => h('td', { html: rich(c) }))));
    return tbl;
  }

  /* ------------------------------------------------------------ answers */
  function addField(f) { R.fields.push(f); return f; }

  function answerDisplay(item) {
    if (item.display !== undefined) return item.display;
    const a = item.answer;
    switch (item.type) {
      case 'choice': { const o = normOptions(item).find((x) => x.key === choiceKey(item, a)); return o ? `${o.key}. ${o.text ?? ''}` : String(a); }
      case 'multi': return (a || []).map((k) => choiceKey(item, k)).join(', ');
      case 'fill': case 'match': return (a || []).map((v, i) => ((a.length > 1 ? `(${i + 1}) ` : '') + dispVal(v))).join('  ');
      case 'label': return (item.labels || []).map((l, i, all) => ((all.length > 1 ? `(${i + 1}) ` : '') + dispVal(l.answer))).join('  ');
      case 'table': return (item.rows || []).flat().filter((c) => c && typeof c === 'object' && c.answer !== undefined).map(dispVal).join(', ');
      case 'plot': return plotDisplay(item);
      default: return dispVal(a) + (item.unit ? ` ${item.unit}` : '');
    }
  }
  function dispVal(v) { if (v && typeof v === 'object' && !Array.isArray(v)) return v.display ?? String(v.answer); return String(v); }
  function plotDisplay(item) {
    const a = item.answer || {};
    const fig = Array.isArray(item.figure) ? item.figure[0] : item.figure;
    if (fig && fig.kind === 'numberLine' && fig.denominator && a.points)
      return a.points.map((p) => { const v = Array.isArray(p) ? p[0] : p, t = FIG().fracTex(v, fig.denominator, { simplify: fig.simplify }); return /^-?\d+$/.test(t) ? t : `$${t}$`; }).join('; ');
    if (a.line) return `line through (${a.line[0].join(', ')}) and (${a.line[1].join(', ')})`;
    if (a.segment) return `segment (${a.segment[0].join(', ')}) to (${a.segment[1].join(', ')})`;
    const pts = (a.points || []).map((p) => Array.isArray(p) ? (p.length === 1 ? String(p[0]) : `(${p.join(', ')})`) : String(p));
    return pts.join('; ');
  }

  function normOptions(item) {
    return (item.options || []).map((o, i) => (typeof o === 'object' && o !== null && !Array.isArray(o)) ? Object.assign({ key: LETTERS[i] }, o) : { key: LETTERS[i], text: o });
  }
  function choiceKey(item, a) {
    const opts = normOptions(item);
    if (typeof a === 'number' && Number.isInteger(a) && a >= 0 && a < opts.length && !opts.some((o) => String(o.text) === String(a))) return opts[a].key;
    const s = String(a);
    if (opts.some((o) => o.key === s)) return s;
    const hit = opts.find((o) => String(o.text) === s);
    return hit ? hit.key : s;
  }

  function inputEl(field, item, opts = {}) {
    const numeric = opts.numeric ?? (item.numeric ?? typeof item.answer === 'number');
    const el = h('input', {
      class: 'hw-input' + (opts.cls ? ' ' + opts.cls : ''), type: 'text', 'data-field': field, autocomplete: 'off', autocorrect: 'off',
      autocapitalize: 'off', spellcheck: 'false', inputmode: numeric ? 'decimal' : 'text', 'aria-label': opts.aria || `answer ${field}`,
    });
    if (opts.width) el.style.width = opts.width;
    return el;
  }
  function keyBox(text, opts = {}) {
    const el = h('div', { class: 'hw-input hw-keyval' + (opts.cls ? ' ' + opts.cls : ''), html: rich(text) });
    if (opts.width) el.style.minWidth = opts.width;
    return el;
  }

  function renderAnswer(item, base, q, container, figsInfo) {
    const key = R.view === 'key';
    const t = item.type;
    if (!TYPES.includes(t)) { err('spec', q, `unknown type "${t}"`); return; }
    const pts = item.points ?? 1;   // the item's score (not plot coordinates)
    const need = (cond, msg) => { if (!cond) err('missing-answer', q, msg); return cond; };

    if (t === 'choice' || t === 'multi') {
      const opts = normOptions(item);
      need(opts.length >= 2, `${base}: ${t} needs at least 2 options`);
      const ans = t === 'choice' ? choiceKey(item, item.answer) : (item.answer || []).map((a) => choiceKey(item, a));
      if (t === 'choice') need(item.answer !== undefined && opts.some((o) => o.key === ans), `${base}: answer "${item.answer}" is not one of the options`);
      else need(Array.isArray(item.answer) && item.answer.length && ans.every((k) => opts.some((o) => o.key === k)), `${base}: multi answer must be an array of option letters`);
      const hasFig = opts.some((o) => o.figure);
      const short = opts.every((o) => !o.figure && plain(o.text).replace(/\$[^$]*\$/g, 'xx').length <= 14);
      const cols = item.columns || (hasFig ? Math.min(opts.length, 4) : short ? Math.min(opts.length, R.band.id === 'k2' ? 2 : 4) : 1);
      const wrap = h('div', { class: 'hw-opts', style: { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }, 'data-field': base });
      for (const o of opts) {
        const correct = t === 'choice' ? o.key === ans : ans.includes(o.key);
        const lab = h('label', { class: 'hw-opt' + (t === 'multi' ? ' hw-multi' : '') + (key && correct ? ' hw-correct' : '') });
        if (!key) lab.append(h('input', { type: t === 'choice' ? 'radio' : 'checkbox', name: base, value: o.key, 'data-field': base }));
        lab.append(h('span', { class: 'hw-bubble' }, o.key));
        const body = h('span', { class: 'hw-opt-text', html: rich(o.text ?? '') });
        if (o.figure) { const avail = (BODY_W - R.band.numSize - 12) / cols - 60; const r = drawFigure(o.figure, q, { avail }); body.prepend(r.el); }
        lab.append(body);
        wrap.append(lab);
      }
      if (t === 'multi') container.append(h('div', { class: 'hw-hint' }, 'Choose all that apply.'));
      container.append(wrap);
      addField({ field: base, q: q.id, kind: t, answer: ans, points: pts, options: opts.map((o) => o.key), misconceptions: (item.misconceptions || []).map((m) => ({ ...m, answer: m.answer !== undefined ? (t === 'choice' ? choiceKey(item, m.answer) : m.answer) : undefined })) });
      return;
    }

    if (t === 'short' || t === 'math') {
      need(item.answer !== undefined && item.answer !== '', `${base}: missing answer`);
      const row = h('div', { class: 'hw-answer-row' });
      if (item.label !== false) row.append(h('span', { class: 'hw-ans-label', html: rich(item.label ?? (item.lines > 1 ? '' : T('answer'))) }));
      const numeric = t === 'short' && (item.numeric ?? typeof item.answer === 'number');
      const width = item.width ? `${item.width}em` : `${(t === 'math' ? 12 : numeric ? 6.5 : 14) * R.band.wide}em`;
      if (item.lines > 1) {
        const hgt = item.lines * R.band.rule + 16;
        if (key) row.append(h('div', { class: 'hw-input hw-keyval hw-textarea', style: { height: hgt + 'px', width: '100%' }, html: rich(answerDisplay(item)) }));
        else row.append(h('textarea', { class: 'hw-input hw-textarea', 'data-field': base, rows: item.lines, style: { height: hgt + 'px', width: '100%', backgroundSize: `100% ${R.band.rule}px`, lineHeight: R.band.rule + 'px' }, 'aria-label': `answer ${base}` }));
        row.classList.add('hw-answer-block');
      } else if (key) row.append(keyBox(item.display ?? dispVal(item.answer), { width }));
      else row.append(inputEl(base, item, { numeric, width, cls: t === 'math' ? 'hw-math' : '' }));
      if (item.unit && !(item.lines > 1)) row.append(h('span', { class: 'hw-unit', html: rich(item.unit) }));
      container.append(row);
      addField({ field: base, q: q.id, kind: t === 'math' ? 'expr' : (item.lines > 1 ? 'free' : numeric ? 'number' : 'text'), answer: item.answer, accept: item.accept, tol: item.tol, unit: item.unit, exact: item.exact, points: pts, misconceptions: item.misconceptions });
      return;
    }

    if (t === 'fill') {
      need(typeof item.text === 'string', `${base}: fill needs text with {{}} blanks`);
      const answers = item.answer || [];
      const div = h('div', { class: 'hw-fill', html: rich(item.text || '', { blanks: true }) });
      const slots = [...div.querySelectorAll('.hw-slot')];
      need(slots.length > 0, `${base}: fill text has no {{}} blanks`);
      need(slots.length === answers.length, `${base}: ${slots.length} blanks but ${answers.length} answers`);
      slots.forEach((s, i) => {
        const a = answers[i];
        const av = a && typeof a === 'object' && !Array.isArray(a) ? a : { answer: a };
        const numeric = typeof av.answer === 'number';
        const width = (item.widths && item.widths[i]) ? `${item.widths[i]}em` : `${(numeric ? 4.2 : 7) * R.band.wide}em`;
        s.replaceWith(key ? keyBox(dispVal(a), { cls: 'hw-inline', width }) : inputEl(`${base}.${i + 1}`, av, { numeric, width, cls: 'hw-inline' }));
        addField({ field: `${base}.${i + 1}`, q: q.id, kind: numeric ? 'number' : 'text', answer: av.answer, accept: av.accept, tol: av.tol, points: pts / slots.length, misconceptions: av.misconceptions });
      });
      container.append(div);
      return;
    }

    if (t === 'match') {
      const left = item.left || [], right = item.right || [], ans = item.answer || [];
      need(left.length && right.length, `${base}: match needs left and right lists`);
      need(ans.length === left.length, `${base}: match needs one answer letter per left item`);
      const grid = h('div', { class: 'hw-match' });
      const L = h('div', { class: 'hw-match-left' }), Rr = h('div', { class: 'hw-match-right' });
      left.forEach((txt, i) => {
        const f = `${base}.${i + 1}`;
        let box;
        if (key) box = keyBox(String(ans[i]), { cls: 'hw-match-box' });
        else {
          box = h('select', { class: 'hw-input hw-match-box', 'data-field': f, 'aria-label': `match ${i + 1}` }, h('option', { value: '' }, ''), right.map((_, k) => h('option', { value: LETTERS[k] }, LETTERS[k])));
        }
        L.append(h('div', { class: 'hw-match-row' }, box, h('span', { class: 'hw-match-text', html: rich(txt) })));
        addField({ field: f, q: q.id, kind: 'choice', answer: String(ans[i]), options: right.map((_, k) => LETTERS[k]), points: pts / left.length });
      });
      right.forEach((txt, k) => Rr.append(h('div', { class: 'hw-match-row' }, h('span', { class: 'hw-bubble hw-static' }, LETTERS[k]), h('span', { class: 'hw-match-text', html: rich(txt) }))));
      grid.append(L, Rr);
      container.append(grid);
      return;
    }

    if (t === 'table') {
      const tbl = h('table', { class: 'hw-table hw-table-input' });
      if (item.columns) tbl.append(h('tr', {}, item.columns.map((c) => h('th', { html: rich(c) }))));
      const blanks = [];
      (item.rows || []).forEach((row, r) => {
        const tr = h('tr');
        row.forEach((cell, c) => {
          if (cell && typeof cell === 'object' && !Array.isArray(cell) && 'answer' in cell) blanks.push({ r, c, cell });
          else tr.append(h('td', { html: rich(cell) }));
          if (cell && typeof cell === 'object' && 'answer' in cell) {
            const f = `${base}.r${r + 1}c${c + 1}`;
            const numeric = typeof cell.answer === 'number';
            tr.append(h('td', { class: 'hw-td-input' }, key ? keyBox(dispVal(cell), { cls: 'hw-cell' }) : inputEl(f, cell, { numeric, cls: 'hw-cell' })));
            cell._field = f;
          }
        });
        tbl.append(tr);
      });
      need(blanks.length > 0, `${base}: table has no blank cells (write {answer: …} in the cells to fill)`);
      blanks.forEach(({ cell }) => addField({ field: cell._field, q: q.id, kind: typeof cell.answer === 'number' ? 'number' : 'text', answer: cell.answer, accept: cell.accept, tol: cell.tol, points: pts / blanks.length }));
      container.append(tbl);
      return;
    }

    if (t === 'plot') {
      const fig = figsInfo && figsInfo.figs[0];
      if (!need(fig && fig.scales && fig.scales.dims > 0, `${base}: plot needs a numberLine, coordPlane, graph or dotPlot figure`)) return;
      const P = Object.assign({ mode: 'points' }, item.plot || {});
      const a = item.answer || {};
      const S = fig.scales;
      const toPx = (p) => S.dims === 1 ? [S.x(Array.isArray(p) ? p[0] : p), S.y0] : [S.x(p[0]), S.y(p[1])];
      const apts = a.points || a.line || a.segment || [];
      need(apts.length > 0, `${base}: plot answer needs {points: [...]}, {line: [[x1,y1],[x2,y2]]} or {segment: ...}`);
      for (const p of apts) {
        const v = Array.isArray(p) ? p : [p];
        const inX = v[0] >= Math.min(...S.x.domain()) - 1e-9 && v[0] <= Math.max(...S.x.domain()) + 1e-9;
        const inY = S.dims === 1 || (v[1] >= Math.min(...S.y.domain()) - 1e-9 && v[1] <= Math.max(...S.y.domain()) + 1e-9);
        if (!inX || !inY) err('plot-range', q, `${base}: answer point (${v.join(', ')}) is outside the axes`);
      }
      P.max = P.max ?? (P.mode === 'points' ? apts.length : 2);
      const map = { field: base, mode: P.mode, max: P.max, snap: P.snap ?? S.snap ?? null, dims: S.dims,
        x: [...S.x.domain(), ...S.x.range()], y: S.dims === 2 ? [...S.y.domain(), ...S.y.range()] : null, y0: S.y0 ?? null, area: S.area };
      fig.svg.attr('data-plot', JSON.stringify(map)).attr('data-field', base).classed('hw-plot', true);
      if (key) {
        const g = fig.svg.append('g').attr('class', 'hw-key-marks');
        const px = apts.map(toPx);
        if (P.mode === 'line' && S.dims === 2 && px.length >= 2) {
          const [[x1, y1], [x2, y2]] = apts; const A = S.area;
          let seg;
          if (Math.abs(x2 - x1) < 1e-12) seg = [[S.x(x1), A.y0], [S.x(x1), A.y1]];
          else { const k = (y2 - y1) / (x2 - x1), xa = S.x.invert(A.x0), xb = S.x.invert(A.x1); seg = [[A.x0, S.y(y1 + k * (xa - x1))], [A.x1, S.y(y1 + k * (xb - x1))]]; }
          const cid = 'kc' + Math.random().toString(36).slice(2, 8);
          fig.svg.append('defs').append('clipPath').attr('id', cid).append('rect').attr('x', A.x0).attr('y', A.y0).attr('width', A.x1 - A.x0).attr('height', A.y1 - A.y0);
          g.append('line').attr('clip-path', `url(#${cid})`).attr('x1', seg[0][0]).attr('y1', seg[0][1]).attr('x2', seg[1][0]).attr('y2', seg[1][1]).attr('stroke', FIG().KEY).attr('stroke-width', 3);
        }
        if (P.mode === 'segment' && px.length >= 2) g.append('line').attr('x1', px[0][0]).attr('y1', px[0][1]).attr('x2', px[1][0]).attr('y2', px[1][1]).attr('stroke', FIG().KEY).attr('stroke-width', 3);
        px.forEach(([x, y]) => g.append('circle').attr('cx', x).attr('cy', y).attr('r', 8).attr('fill', FIG().KEY).attr('stroke', '#fff').attr('stroke-width', 2));
      }
      const tip = item.hint ?? (S.dims === 1 ? (P.max > 1 ? T('plotLineN') : T('plotLine1')) : (P.mode === 'line' ? T('plotTwoLine') : P.mode === 'segment' ? T('plotSegment') : T('plotGrid')));
      container.append(h('div', { class: 'hw-hint', html: rich(tip) }));
      addField({ field: base, q: q.id, kind: 'plot', mode: P.mode, dims: S.dims, answer: a, tol: item.tol ?? (map.snap ? map.snap / 2 : (S.x.domain()[1] - S.x.domain()[0]) / 40), points: pts });
      return;
    }

    if (t === 'label') {
      const fig = figsInfo && figsInfo.figs[0];
      if (!need(fig, `${base}: label needs a figure`)) return;
      const labels = item.labels || [];
      need(labels.length > 0, `${base}: label needs labels: [{at: [x, y], answer}]`);
      fig.el.classList.add('hw-labelwrap');
      labels.forEach((l, i) => {
        const f = `${base}.${i + 1}`;
        const width = l.width ? `${l.width}em` : '7em';
        const el = key ? keyBox(dispVal(l.answer), { cls: 'hw-label-input', width }) : inputEl(f, l, { numeric: typeof l.answer === 'number', width, cls: 'hw-label-input' });
        el.style.left = l.at[0] + 'px'; el.style.top = l.at[1] + 'px';
        fig.el.append(el);
        addField({ field: f, q: q.id, kind: typeof l.answer === 'number' ? 'number' : 'text', answer: l.answer, accept: l.accept, tol: l.tol, points: pts / labels.length });
      });
      if (item.bank) {
        const words = Array.isArray(item.bank) ? item.bank : labels.map((l) => dispVal(l.answer)).concat(item.extra || []).sort((a, b) => a.localeCompare(b));
        container.prepend(h('div', { class: 'hw-wordbank' }, h('span', { class: 'hw-ans-label' }, T('wordBank')), words.map((w) => h('span', { class: 'hw-chip', html: rich(w) }))));
      }
      return;
    }

    if (t === 'work') {
      need(item.answer !== undefined || item.solution, `${base}: work questions need answer (a model answer) or solution`);
      addField({ field: `${base}.work`, q: q.id, kind: 'free', answer: item.answer ?? item.solution, points: pts });
    }
  }

  /* ------------------------------------------------------------ question block */
  function buildItem(item, base, q, container) {
    const avail = BODY_W - R.band.numSize - 12 - (item.letter ? 30 : 0);
    if (item.table) container.append(staticTable(item.table));
    let figsInfo = null;
    if (item.figure) { figsInfo = figuresRow(item.figure, q, avail); container.append(figsInfo.row); }
    renderAnswer(item, base, q, container, figsInfo);
    const wh = workHeight(item);
    if (wh && R.view !== 'key') {
      const label = item.workLabel ?? (item.type === 'work' ? (item.workPrompt || T('showWorkHere')) : T('showWork'));
      if (R.view !== 'key') container.append(h('div', { class: 'hw-work', 'data-field': `${base}.work`, style: { height: wh + 'px' } }, h('span', { class: 'hw-work-label' }, label)));
      if (item.type !== 'work') R.fields.push({ field: `${base}.work`, q: q.id, kind: 'work', points: 0 });
    }
    return wh;
  }

  function buildQuestion(q) {
    const key = R.view === 'key';
    const el = h('section', { class: 'hw-block hw-q', 'data-q': q.id, 'data-type': q.parts ? 'parts' : q.type, id: 'hw-' + q.id });
    const head = h('div', { class: 'hw-q-head' },
      h('div', { class: 'hw-num' }, String(q.number)),
      h('div', { class: 'hw-prompt', html: rich(q.prompt ?? '') }),
      R.meta.showPoints ? h('div', { class: 'hw-pts' }, ptsText(q.points)) : null);
    el.append(head);
    const body = h('div', { class: 'hw-q-body' });
    el.append(body);
    let work = 0;
    if (q.parts) {
      if (q.table) body.append(staticTable(q.table));
      if (q.figure) body.append(figuresRow(q.figure, q, BODY_W - R.band.numSize - 12).row);
      // columns: 2 or 3 sets short parts side by side, so each keeps a tall box without a page of its own.
      const cols = [2, 3].includes(q.columns) ? q.columns : 1;
      const host = cols > 1 ? body.appendChild(h('div', { class: 'hw-cols', style: { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } })) : body;
      for (const p of q.parts) {
        const pe = h('div', { class: 'hw-part' },
          h('div', { class: 'hw-part-head' }, h('span', { class: 'hw-part-letter' }, p.letter + ')'), h('span', { class: 'hw-part-prompt', html: rich(p.prompt ?? '') }),
            R.meta.showPoints ? h('span', { class: 'hw-pts hw-part-pts' }, ptsText(p.points)) : null));
        const pb = h('div', { class: 'hw-part-body' });
        pe.append(pb);
        work += buildItem(p, `${q.id}.${p.letter}`, q, pb);
        host.append(pe);
      }
    } else work += buildItem(q, q.id, q, body);

    // rubric / solution checks
    const rubric = normRubric(q);
    const answerFields = R.fields.filter((f) => f.q === q.id && f.kind !== 'work');
    const free = answerFields.some((f) => f.kind === 'free');
    const freeish = work > 0 || free;
    if (!rubric && q.points > 1 && (free || (work > 0 && answerFields.length < q.points)))
      err('missing-rubric', q, `${q.id}: worth ${q.points} pts with work or a written answer, so it needs rubric: [{pts, desc}, ...] (criteria that add up to ${q.points}) saying how partial credit works`);
    if (rubric) { const sum = rubric.reduce((a, r) => a + (r.pts || 0), 0); if (rubric.every((r) => r.pts !== null) && Math.abs(sum - q.points) > 1e-9) err('rubric-points', q, `${q.id}: rubric adds up to ${sum} but the question is worth ${q.points}`); }
    if (!q.solution && !(q.parts || []).every((p) => p.solution)) (freeish ? err : warn)('missing-solution', q, `${q.id}: add solution: '…' (worked steps for the key)`);

    if (key) body.append(solutionBlock(q, rubric));
    return el;
  }

  function solutionBlock(q, rubric) {
    const box = h('div', { class: 'hw-solution' });
    const items = q.parts ? q.parts.map((p) => ({ p, tag: p.letter + ') ' })) : [{ p: q, tag: '' }];
    box.append(h('div', { class: 'hw-sol-line' }, h('strong', {}, 'Answer: '), h('span', { html: items.map(({ p, tag }) => tag + rich(answerDisplay(p))).join(' &nbsp; ') })));
    const sols = q.parts ? q.parts.filter((p) => p.solution).map((p) => `${p.letter}) ${p.solution}`) : [];
    if (q.solution || sols.length) box.append(h('div', { class: 'hw-sol-line' }, h('strong', {}, 'Solution: '), h('span', { html: rich([q.solution, ...sols].filter(Boolean).join('\n')) })));
    const nf = R.fields.filter((f) => f.q === q.id && f.kind !== 'work').length;
    const each = nf > 1 ? Math.round(q.points / nf * 100) / 100 : q.points;
    const R2 = rubric || [{ pts: null, desc: q.parts ? 'points for each part as marked' : nf > 1 ? `${each} pt${each === 1 ? '' : 's'} for each correct box` : `${q.points} pt${q.points === 1 ? '' : 's'} for the correct answer` }];
    box.append(h('div', { class: 'hw-sol-line' }, h('strong', {}, `Rubric (${q.points} pt${q.points === 1 ? '' : 's'}): `), h('span', { html: R2.map((r) => `${r.pts !== null ? r.pts + ' — ' : ''}${rich(r.desc)}`).join('; ') })));
    const mis = [...(q.misconceptions || []), ...(q.parts || []).flatMap((p) => p.misconceptions || [])];
    if (mis.length) box.append(h('div', { class: 'hw-sol-line' }, h('strong', {}, 'Watch for: '), h('span', { html: mis.map((m) => `${m.answer !== undefined ? '“' + rich(String(m.answer)) + '” — ' : ''}${rich(m.why || '')}`).join('; ') })));
    return box;
  }

  /* ------------------------------------------------------------ header / sections / bank */
  function buildHeader(stats) {
    const m = R.meta, key = R.view === 'key';
    const kicker = [`${T('grade')} ${String(m.grade).toUpperCase() === 'K' ? 'K' : m.grade}`, m.subject && m.subject[0].toUpperCase() + m.subject.slice(1), m.topic].filter(Boolean).join(' · ');
    const metaBits = [m.minutes ? T('minutes', { n: m.minutes }) : null, T('questions', { n: stats.count }), m.showPoints ? T('points', { n: stats.points }) : null].filter(Boolean).join(' · ');
    const el = h('header', { class: 'hw-block hw-header' },
      h('div', { class: 'hw-head-top' },
        h('div', {}, h('div', { class: 'hw-kicker' }, key ? h('span', { class: 'hw-key-badge' }, 'Answer key') : null, kicker),
          h('h1', { class: 'hw-title', html: rich(m.title) }), m.subtitle ? h('div', { class: 'hw-subtitle', html: rich(m.subtitle) }) : null),
        h('div', { class: 'hw-head-meta' }, metaBits)));
    if (!key) el.append(h('div', { class: 'hw-name-row' },
      h('label', { class: 'hw-name' }, T('name'), h('input', { class: 'hw-line', 'data-field': '_name', type: 'text', autocomplete: 'off', 'aria-label': 'name' })),
      h('label', { class: 'hw-date' }, T('date'), h('input', { class: 'hw-line', 'data-field': '_date', type: 'text', autocomplete: 'off', 'aria-label': 'date' })),
      m.showPoints ? h('div', { class: 'hw-scorebox' }, T('score'), h('span', { class: 'hw-score-line' }), `/ ${stats.points}`) : null));
    if (m.directions && !key) el.append(h('div', { class: 'hw-directions', html: rich(m.directions) }));
    if (key && m.objectives) el.append(h('div', { class: 'hw-directions', html: '<strong>Goals:</strong> ' + rich([].concat(m.objectives).join('; ')) + (m.standards ? ` &nbsp;·&nbsp; <strong>Standards:</strong> ${esc([].concat(m.standards).join(', '))}` : '') }));
    return el;
  }

  function buildSection(s) {
    if (!s.title && !s.instructions && !s.passage) return null;
    // passage: a short text to read, shown in a box. Blank lines start new paragraphs.
    const passage = s.passage ? h('div', { class: 'hw-passage' },
      s.passageTitle ? h('div', { class: 'hw-passage-title', html: rich(s.passageTitle) }) : null,
      String(s.passage).trim().split(/\n\s*\n/).map((para) => h('p', { html: rich(para) }))) : null;
    return h('div', { class: 'hw-block hw-section', 'data-keep-next': '1' },
      s.title ? h('h2', { html: rich(s.title) }) : null,
      s.instructions ? h('div', { class: 'hw-section-ins', html: rich(s.instructions) }) : null,
      passage);
  }

  function buildBank(allQ) {
    const tbl = h('table', { class: 'hw-bank-table' }, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Answer'), h('th', {}, 'Pts'), h('th', {}, 'Skill')));
    for (const q of allQ) {
      const ans = q.parts ? q.parts.map((p) => `${p.letter}) ${rich(answerDisplay(p))}`).join(' &nbsp; ') : rich(answerDisplay(q));
      tbl.append(h('tr', {}, h('td', {}, String(q.number)), h('td', { html: ans }), h('td', {}, String(q.points)), h('td', { html: rich(q.skill || '') })));
    }
    return h('div', { class: 'hw-block hw-bank' }, h('h2', {}, 'Answer bank'), tbl);
  }

  /* ------------------------------------------------------------ pagination */
  function newPage(doc) {
    const page = h('div', { class: 'hw-page' }), body = h('div', { class: 'hw-body' });
    page.append(body); doc.append(page);
    return { page, body };
  }

  function paginate(doc, blocks) {
    const gap = R.band.gap;
    // measure in a scratch page
    const scratch = newPage(doc);
    for (const b of blocks) scratch.body.append(b);
    const heights = blocks.map((b) => b.getBoundingClientRect().height);
    scratch.page.remove();
    const pages = [];
    let cur = newPage(doc);
    pages.push(cur);
    const bottomOf = (el, body) => el.getBoundingClientRect().bottom - body.getBoundingClientRect().top;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i], hgt = heights[i];
      if (hgt > BODY_H) err('too-tall', { id: b.dataset.q }, `${b.dataset.q || 'block'} is ${Math.round(hgt)}px tall but a page holds ${BODY_H}px; shrink its figure or work space, or split it`);
      cur.body.append(b);                       // place it, then measure where it really ends
      let need = bottomOf(b, cur.body);
      if (b.dataset.keepNext && blocks[i + 1]) need += gap + Math.min(heights[i + 1], BODY_H * 0.5);
      if (need > BODY_H + 0.5 && cur.body.children.length > 1) { cur = newPage(doc); pages.push(cur); cur.body.append(b); }
    }
    return pages;
  }

  /* ------------------------------------------------------------ checks + layout map */
  function rel(el, page) {
    const a = el.getBoundingClientRect(), p = page.getBoundingClientRect();
    return { x: Math.round((a.left - p.left) * 10) / 10, y: Math.round((a.top - p.top) * 10) / 10, w: Math.round(a.width * 10) / 10, h: Math.round(a.height * 10) / 10 };
  }

  function layoutChecks(pages) {
    const b = R.band;
    const smallSeen = new Set();
    const layout = [];
    pages.forEach(({ page, body }, pi) => {
      const pr = page.getBoundingClientRect();
      // overflow
      for (const kid of body.children) {
        const r = kid.getBoundingClientRect();
        if (r.bottom - pr.top > MARGIN + BODY_H + 1) err('overflow', { id: kid.dataset.q }, `${kid.dataset.q || 'block'} runs past the bottom margin on page ${pi + 1}`);
      }
      for (const el of body.querySelectorAll('.hw-header *')) {
        if (el.getBoundingClientRect().right - pr.left > pr.width - MARGIN + 1) { err('overflow', null, `header runs past the right margin: "${el.textContent.trim().slice(0, 30)}"`); break; }
      }
      // text size: every element that directly holds text, outside KaTeX and the footer
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue.trim()) continue;
        const el = node.parentElement;
        if (!el || el.closest('.katex, .hw-footer, .hw-screen-only, svg text.hw-nocheck')) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs + 0.01 < b.minText && !smallSeen.has(el)) {
          smallSeen.add(el);
          err('text-too-small', { id: el.closest('[data-q]')?.dataset.q }, `"${node.nodeValue.trim().slice(0, 40)}" is ${fs}px; band ${b.name} needs at least ${b.minText}px`);
        }
      }
      page.querySelectorAll('svg text').forEach((t) => {
        if (t.closest('.hw-nocheck')) return;
        const fs = parseFloat(t.getAttribute('font-size') || getComputedStyle(t).fontSize);
        if (fs + 0.01 < b.minText) err('text-too-small', { id: t.closest('[data-q]')?.dataset.q }, `figure label "${t.textContent.slice(0, 30)}" is ${fs}px; band ${b.name} needs ${b.minText}px`);
      });
      // tap targets
      if (R.view === 'student') page.querySelectorAll('input.hw-input, select.hw-input, .hw-opt').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height < 40) err('tap-target', { id: el.closest('[data-q]')?.dataset.q }, `an answer box is ${Math.round(r.height)}px tall; it needs 40px+ to tap and write in`);
      });
      // layout map
      page.querySelectorAll('.hw-q').forEach((qel) => {
        const entry = { q: qel.dataset.q, page: pi, rect: rel(qel, page), fields: [] };
        const seen = new Set();
        qel.querySelectorAll('[data-field]').forEach((f) => {
          const name = f.dataset.field;
          if (f.matches('input[type=radio], input[type=checkbox]')) return;
          if (seen.has(name)) return; seen.add(name);
          const kind = f.matches('.hw-work') ? 'work' : f.matches('textarea') ? 'textarea' : f.matches('select') ? 'select' : f.matches('input') ? 'text' : f.matches('svg') ? 'plot' : f.matches('.hw-opts') ? 'options' : 'other';
          entry.fields.push({ field: name, kind, rect: rel(f, page) });
        });
        layout.push(entry);
      });
    });
    pages.forEach(({ body }, pi) => {
      if (pi === pages.length - 1 || !body.lastElementChild) return;
      const used = body.lastElementChild.getBoundingClientRect().bottom - body.getBoundingClientRect().top;
      if (BODY_H - used > BODY_H * 0.33) warn('page-gap', null, `page ${pi + 1} is ${Math.round((BODY_H - used) / 96 * 10) / 10} in empty at the bottom because the next block didn't fit; move a shorter question up or shrink its figure; keep the work space and, if the sheet runs past 4 pages, ask fewer questions`);
    });
    // name/date fields (page 0)
    const extra = [];
    document.querySelectorAll('.hw-header [data-field]').forEach((f) => extra.push({ field: f.dataset.field, kind: 'text', rect: rel(f, pages[0].page), page: 0 }));
    return { questions: layout, header: extra };
  }

  /* ------------------------------------------------------------ main */
  window.HW_RICH = (s) => rich(s);
  window.HW_BANDS = BANDS;

  window.HW_RENDER = async function (spec, build) {
    const report = { rendered: false, view: build.view, id: build.id, errors: [], warnings: [] };
    R = { view: build.view, errors: report.errors, warnings: report.warnings, fields: [] };
    try {
      for (const e of window.__HW_ERRS || []) report.errors.push({ type: 'script-error', message: e });
      const { meta, sections, count } = normalizeSpec(spec);
      R.meta = meta;
      const lang = String(meta.lang || 'en').toLowerCase();
      R.ui = Object.assign({}, UI.en, UI[lang.split('-')[0]] || {}, meta.ui || {});
      document.documentElement.setAttribute('lang', lang);
      document.documentElement.setAttribute('data-ui', JSON.stringify(R.ui));
      const band = R.band = bandOf(meta.grade);
      const root = document.documentElement;
      const vars = { '--font': `'${band.font}'`, '--fs': band.fs + 'px', '--small': band.small + 'px', '--h1': band.h1 + 'px', '--h2': band.h2 + 'px', '--num': band.num + 'px', '--num-size': band.numSize + 'px', '--lh': band.lh, '--box': band.box + 'px', '--rule': band.rule + 'px', '--gap': band.gap + 'px', '--bubble': band.bubble + 'px', '--accent': band.accent, '--accent-light': band.accentLight };
      for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
      root.classList.add('hw-band-' + band.id, 'hw-view-' + build.view, 'hw-mode-' + meta.mode);
      await Promise.all([`400 ${band.fs}px "${band.font}"`, `700 ${band.fs}px "${band.font}"`, '20px KaTeX_Main', 'italic 20px KaTeX_Math', '20px KaTeX_Size1', '20px KaTeX_AMS']
        .map((f) => document.fonts.load(f).catch(() => null)));
      await document.fonts.ready;

      const doc = document.getElementById('hw-doc');
      R.measureHost = newPage(doc).body;           // figures are drawn here first so they can be measured
      const allQ = sections.flatMap((s) => s.questions || []);
      const blocks = [];
      const stats = { count, points: allQ.reduce((a, q) => a + (q.points || 0), 0) };
      blocks.push(buildHeader(stats));
      if (build.view === 'key') blocks.push(buildBank(allQ));
      for (const s of sections) {
        const sec = buildSection(s);
        if (sec) blocks.push(sec);
        for (const q of s.questions || []) blocks.push(buildQuestion(q));
      }
      R.measureHost.parentElement.remove();
      const pages = paginate(doc, blocks);
      const title = plain(meta.title).replace(/\$/g, '');
      pages.forEach(({ page }, i) => page.append(h('div', { class: 'hw-footer' },
        h('span', {}, build.view === 'key' ? `ANSWER KEY · ${title}` : title), h('span', { class: 'hw-id' }, build.id), h('span', {}, T('page', { i: i + 1, n: pages.length })))));
      document.querySelectorAll('.katex-error').forEach((e) => report.errors.push({ type: 'latex', message: `KaTeX could not render: ${e.textContent.slice(0, 80)}` }));

      report.layout = layoutChecks(pages);
      if (build.view === 'student') {
        const last = pages[pages.length - 1].page.querySelectorAll('.hw-q').length;
        if (pages.length > 1 && last === 1) warn('lone-question', null, `page ${pages.length} holds only one question; drop a question or reorder so it fits earlier`);
        if (pages.length > 4) warn('too-long', null, `${pages.length} pages; aim for 2-4 by asking fewer questions, not by shrinking work space`);
      }
      report.layout.page = { w: PAGE_W, h: PAGE_H, margin: MARGIN };
      report.pages = pages.length;
      report.band = { id: band.id, name: band.name, font: band.font, minText: band.minText, work: band.work };
      report.mode = meta.mode;
      report.stats = { questions: count, points: stats.points, fields: R.fields.length, pages: pages.length, katex: document.querySelectorAll('.katex').length, figures: document.querySelectorAll('svg.hw-fig').length };
      if (build.view === 'key') {
        report.key = {
          meta: JSON.parse(JSON.stringify(meta)),
          questions: allQ.map((q) => ({
            id: q.id, number: q.number, type: q.parts ? 'parts' : q.type, points: q.points, skill: q.skill || null, difficulty: q.difficulty || null,
            prompt: plain(q.prompt), parts: q.parts ? q.parts.map((p) => ({ letter: p.letter, type: p.type, prompt: plain(p.prompt), points: p.points, answer: p.answer ?? null, display: answerDisplay(p), solution: p.solution || null })) : null,
            answer: q.parts ? null : (q.answer ?? null), display: q.parts ? null : answerDisplay(q),
            rubric: normRubric(q), solution: q.solution || null, misconceptions: q.misconceptions || null,
          })),
          fields: JSON.parse(JSON.stringify(R.fields)),
        };
      }
      // the plot overlay needs to know the field list in student view too
      report.fields = R.fields.map((f) => ({ field: f.field, q: f.q, kind: f.kind }));
      report.rendered = true;
    } catch (e) {
      report.errors.push({ type: 'script-error', message: String((e && e.stack) || e).slice(0, 800) });
    }
    document.querySelectorAll('script[data-build]').forEach((s) => s.remove());
    const rep = document.createElement('script');
    rep.id = 'hw-report'; rep.type = 'application/json';
    rep.textContent = JSON.stringify(report).replace(/</g, '\\u003c');
    document.body.append(rep);
    document.documentElement.setAttribute('data-rendered', '1');
  };
})();
