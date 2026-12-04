/* hd-kit.js: a hand-drawn notebook-page kit built on d3 v7 and rough.js 4.
 *
 * Every coordinate is in page pixels: US Letter is 816 x 1056 (96 px per inch).
 * d3 does the data work (scales, layouts, path generators); rough.js turns the
 * geometry into fine-liner ink and coloured-pencil hatching.
 * API reference: references/kit-api.md
 */
(function (global) {
  'use strict';

  // ---------- constants ----------
  const W = 816, H = 1056, MARGIN = 36, DOT = 18.9; // 18.9 px = 5 mm dot grid
  const INK = '#262626', GRAPHITE = '#9c9c9c', PAPER = '#fdfdfa';
  const PENCILS = {
    red: '#d43d3d', crimson: '#a3262e', orange: '#ef7f2f', gold: '#f2b51d', yellow: '#f7d43c',
    lime: '#9bc63b', green: '#46a85a', forest: '#2c6e49', teal: '#25a9a4', sky: '#53bde6',
    blue: '#2f6bd1', navy: '#1e3a78', violet: '#8559cc', purple: '#a33fae', magenta: '#df4f9a',
    pink: '#f19ac0', brown: '#8a5a3c', tan: '#d6b07f', gray: '#9a9a9a', black: '#2b2b2b'
  };
  const FONT = "'Architects Daughter', 'Patrick Hand SC', 'Comic Sans MS', cursive";
  const NARROW = "'Patrick Hand SC', 'Architects Daughter', 'Comic Sans MS', cursive";
  const ANCHOR = { start: 'start', left: 'start', middle: 'middle', center: 'middle', end: 'end', right: 'end' };

  const TEXTURES = {
    pencil: { fillStyle: 'hachure', hachureGap: 2.1, fillWeight: 1.15 },
    light: { fillStyle: 'hachure', hachureGap: 4.2, fillWeight: 0.9 },
    heavy: { fillStyle: 'cross-hatch', hachureGap: 2.6, fillWeight: 1.1 },
    zigzag: { fillStyle: 'zigzag', hachureGap: 3, fillWeight: 1.1 },
    dots: { fillStyle: 'dots', hachureGap: 3.6, fillWeight: 1.1 },
    marker: { fillStyle: 'solid' }
  };

  const params = new URLSearchParams(global.location.search);
  const SHOT = params.has('shot'), DEBUG = params.has('debug');

  // ---------- report (read by scripts/build.py) ----------
  const report = { rendered: false, errors: [], warnings: [], stats: {} };
  function writeReport() {
    const el = document.getElementById('layout-report');
    if (el) el.textContent = JSON.stringify(report).replace(/</g, '\\u003c');
  }
  global.addEventListener('error', (e) => {
    report.errors.push({ type: 'js-error', message: String(e.message), line: e.lineno || null });
    writeReport();
  });

  // ---------- seeded randomness (same page every render) ----------
  let _s = 20261203, _seed = 7;
  function rand() {
    _s = (_s + 0x6D2B79F5) | 0;
    let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const jitter = (a) => (rand() * 2 - 1) * a;
  const nextSeed = () => (_seed = (_seed * 48271) % 2147483647);

  // ---------- state ----------
  let svg = null, defs = null, root = null, rc = null;
  const panels = [];

  // A NaN or undefined coordinate would silently land at the page edge, so fail loudly instead.
  function finite(call, ...vals) {
    const bad = (v) => Array.isArray(v) ? v.some(bad) : typeof v === 'string' ? /NaN|undefined|Infinity/.test(v) : !Number.isFinite(v);
    if (vals.some(bad)) throw new Error(`HD.${call}: invalid position ${JSON.stringify(vals).slice(0, 160)} (NaN/undefined; check scale inputs; band and point scales only accept domain values)`);
  }

  const color = (c) => (c == null ? c : PENCILS[c] || c);
  function sel(g) {
    if (!g) return root;
    if (g.node) return g;
    if (g instanceof Element) return d3.select(g);
    if (g.g) return g.g;
    throw new Error('HD: expected a d3 selection, element or panel');
  }

  // ---------- shapes ----------
  function roughOpts(o) {
    const out = {
      seed: nextSeed(),
      roughness: o.roughness ?? 1,
      bowing: o.bowing ?? 0.8,
      stroke: o.stroke === false || o.stroke === 'none' ? 'none' : color(o.stroke ?? INK),
      strokeWidth: o.strokeWidth ?? 1.1
    };
    if (o.fill) {
      Object.assign(out, TEXTURES[o.texture || 'pencil'], {
        fill: color(o.fill),
        hachureAngle: (o.angle ?? -41) + jitter(5)
      });
    }
    // One stroke only when dashed: two sketch passes read as two separate dashed lines.
    if (o.dash) Object.assign(out, { strokeLineDash: Array.isArray(o.dash) ? o.dash : [4, 3], disableMultiStroke: true });
    return Object.assign(out, o.rough || {});
  }

  function shape(g, make, o = {}) {
    const s = sel(g);
    const ro = roughOpts(o);
    const texture = o.texture || 'pencil';
    // A faint solid wash under the hatching makes pencil fills read as saturated colour.
    if (ro.fill && texture !== 'marker' && o.wash !== false) {
      const under = make({ seed: nextSeed(), roughness: 0.5, bowing: 0.5, stroke: 'none', fill: ro.fill, fillStyle: 'solid' });
      under.setAttribute('opacity', typeof o.wash === 'number' ? o.wash : texture === 'light' ? 0.12 : 0.28);
      under.setAttribute('class', 'hd-wash');
      s.node().appendChild(under);
    }
    const node = make(ro);
    node.setAttribute('class', 'hd-shape' + (o.class ? ' ' + o.class : ''));
    node.querySelectorAll('path').forEach((p) => {
      p.setAttribute('stroke-linecap', 'round');
      p.setAttribute('stroke-linejoin', 'round');
      const isFill = ro.fill && (p.getAttribute('stroke') === ro.fill || p.getAttribute('fill') === ro.fill);
      if (isFill) {
        p.setAttribute('opacity', o.opacity ?? (texture === 'marker' ? 0.85 : 0.9));
        if (texture !== 'marker') p.setAttribute('filter', 'url(#hd-grain)');
      }
    });
    if (o.title) node.setAttribute('data-label', o.title);
    // An invisible exact outline of every coloured shape, so haloOverColor() can find text sitting on it.
    // A fixed seed leaves the wobble of later shapes unchanged.
    if (ro.fill && ro.fill.toLowerCase() !== PAPER) {
      const hit = make({ seed: 1, roughness: 0, bowing: 0, stroke: 'none', fill: '#000', fillStyle: 'solid' });
      hit.setAttribute('class', 'hd-hit');
      hit.setAttribute('visibility', 'hidden');
      s.node().appendChild(hit);
    }
    s.node().appendChild(node);
    return d3.select(node);
  }

  const rect = (g, x, y, w, h, o) => finite('rect', x, y, w, h) || shape(g, (ro) => rc.rectangle(x, y, w, h, ro), o);
  const circle = (g, cx, cy, r, o) => finite('circle', cx, cy, r) || shape(g, (ro) => rc.circle(cx, cy, r * 2, ro), o);
  const ellipse = (g, cx, cy, rx, ry, o) => finite('ellipse', cx, cy, rx, ry) || shape(g, (ro) => rc.ellipse(cx, cy, rx * 2, ry * 2, ro), o);
  const polygon = (g, pts, o) => finite('polygon', pts) || shape(g, (ro) => rc.polygon(pts, ro), o);
  const path = (g, d, o) => finite('path', String(d)) || shape(g, (ro) => rc.path(d, ro), o);
  const curve = (g, pts, o) => finite('curve', pts) || shape(g, (ro) => rc.curve(pts, ro), o);
  function line(g, x1, y1, x2, y2, o = {}) {
    finite('line', x1, y1, x2, y2);
    return shape(g, (ro) => rc.line(x1, y1, x2, y2, ro), { roughness: 0.8, ...o, fill: undefined });
  }
  function polyline(g, pts, o = {}) {
    finite('polyline', pts);
    return shape(g, (ro) => rc.linearPath(pts, ro), { roughness: 0.8, ...o, fill: undefined });
  }

  // ---------- text ----------
  let _ctx = null;
  // The hand fonts draw ×, ÷, = and the decimal point tiny, so they are set larger, in a plain face with open shapes.
  const BIG_OP = /([×÷=]|\.(?=\d))/, OP_SCALE = 1.4, OP_FONT = 'Helvetica, Arial, sans-serif';

  function measure(str, o = {}) {
    if (!_ctx) _ctx = document.createElement('canvas').getContext('2d');
    _ctx.letterSpacing = `${o.spacing ?? 0.4}px`;
    const s = o.upper === false ? String(str) : String(str).toUpperCase();
    const size = o.size ?? 14;
    return s.split(BIG_OP).reduce((w, part, i) => {
      _ctx.font = i % 2 ? `400 ${size * OP_SCALE}px ${OP_FONT}` : `400 ${size}px ${o.narrow ? NARROW : FONT}`;
      return w + (part ? _ctx.measureText(part).width : 0);
    }, 0);
  }
  function wrap(str, width, o) {
    const out = [];
    String(str).split('\n').forEach((para) => {
      let lineTxt = '';
      para.split(/\s+/).forEach((word) => {
        const trial = lineTxt ? lineTxt + ' ' + word : word;
        if (lineTxt && measure(trial, o) > width) { out.push(lineTxt); lineTxt = word; } else lineTxt = trial;
      });
      out.push(lineTxt);
    });
    return out;
  }
  function text(g, x, y, str, o = {}) {
    finite('text', x, y);
    if (/\b(NaN|undefined)\b/.test(String(str))) throw new Error(`HD.text: label reads "${str}"`);
    const s = sel(g);
    const size = o.size ?? 14;
    let txt = String(str ?? '');
    if (o.upper !== false) txt = txt.toUpperCase();
    const lines = o.width ? wrap(txt, o.width, { ...o, upper: false }) : txt.split('\n');
    const lh = size * (o.leading ?? 1.2);
    let y0 = y;
    if (o.valign === 'top') y0 = y + size * 0.78;
    else if (o.valign === 'middle') y0 = y - ((lines.length - 1) * lh) / 2 + size * 0.34;
    else if (o.valign === 'bottom') y0 = y - (lines.length - 1) * lh;
    const t = s.append('text')
      .attr('class', 'hd-text')
      .attr('font-family', o.narrow ? NARROW : FONT)
      .attr('font-size', size)
      .attr('font-weight', 400)
      .attr('letter-spacing', o.spacing ?? 0.4)
      .attr('fill', color(o.color) || INK)
      .attr('text-anchor', ANCHOR[o.anchor || 'start']);
    lines.forEach((ln, i) => {
      const row = t.append('tspan').attr('class', 'hd-ln').attr('x', x).attr('y', y0 + i * lh);
      if (!BIG_OP.test(ln)) return row.text(ln);
      ln.split(BIG_OP).forEach((part, j) => {
        if (!part) return;
        const span = row.append('tspan').text(part);
        if (j % 2) span.attr('font-size', size * OP_SCALE).attr('font-family', OP_FONT);
      });
    });
    const rot = (o.rotate ?? 0) + jitter(o.tilt ?? 0.5);
    if (rot) t.attr('transform', `rotate(${rot.toFixed(2)},${x},${y})`);
    // No added stroke or synthetic bold: fattened letters bleed into each other. Emphasis comes from size.
    if (o.halo) {
      const under = t.clone(true).lower();
      s.node().insertBefore(under.node(), t.node());
      under.attr('class', 'hd-halo').attr('stroke', PAPER).attr('fill', PAPER)
        .attr('stroke-width', o.halo === true ? 3 : o.halo).attr('stroke-opacity', 0.85);
    }
    return t;
  }

  // ---------- formulas ----------
  // KaTeX does the LaTeX layout; template.html swaps its letters and digits to the page's hand font.
  const KATEX_FONTS = ['16px KaTeX_Main', 'italic 16px KaTeX_Math', '16px KaTeX_Size1', '16px KaTeX_Size2', '16px KaTeX_Size3', '16px KaTeX_Size4'];

  // Puts & before the first top-level relation, so the lines of `aligned` line up on it.
  function alignAtRelation(src) {
    const rel = /^(=|<|>|\\(approx|le|leq|ge|geq|ne|neq|to)(?![A-Za-z]))/;
    for (let i = 0, depth = 0; i < src.length; i++) {
      if (!depth && rel.test(src.slice(i))) return src.slice(0, i) + '&' + src.slice(i);
      if (src[i] === '{') depth++;
      else if (src[i] === '}') depth--;
      else if (src[i] === '\\') i++;
    }
    return '&' + src;
  }

  // hd.math(g, x, y, tex | [tex, …], o): y is the top. An array is stacked with its relation signs aligned.
  function math(g, x, y, tex, o = {}) {
    finite('math', x, y);
    if (typeof katex === 'undefined') throw new Error('HD.math: KaTeX failed to load (check network / CDN)');
    const size = o.size ?? 22;
    const lines = [].concat(tex).map((s) => String(s).replace(/\\cdot(?![A-Za-z])|\*/g, '\\times '));
    const src = lines.length > 1 ? `\\begin{aligned}${lines.map(alignAtRelation).join('\\\\[0.4em]')}\\end{aligned}` : lines[0];
    const html = katex.renderToString(`\\displaystyle ${src}`, { throwOnError: true, output: 'html' });
    const probe = document.body.appendChild(document.createElement('div'));
    probe.className = 'hd-tex';
    probe.style.fontSize = `${size}px`;
    probe.innerHTML = html;
    probe.querySelectorAll('.mord').forEach((el) => { if (el.textContent === '.') el.classList.add('hd-dot'); });
    const box = probe.getBoundingClientRect();
    probe.style.color = color(o.color) || INK;
    probe.remove();
    const w = Math.ceil(box.width) + 2, h = Math.ceil(box.height) + 2;
    if (w <= 2) throw new Error(`HD.math: nothing to draw for "${lines.join(' ; ')}"`);
    const anchor = ANCHOR[o.anchor || 'start'];
    const left = x - (anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0);
    const grp = sel(g).append('g').attr('class', 'hd-math').attr('data-tex', lines.join(' ; ')).attr('data-size', size);
    const fo = grp.append('foreignObject').attr('x', left).attr('y', y).attr('width', w).attr('height', h).style('overflow', 'visible');
    fo.node().appendChild(probe);
    return { g: grp, x: left, y, w, h };
  }

  // Gives every label that sits on a coloured shape a white border. Runs once the page is drawn,
  // so it also catches text placed by notes, stats, axes and the page code itself.
  function haloOverColor() {
    const node = svg.node();
    const hits = [...node.querySelectorAll('.hd-hit path')].map((el) => ({ el, r: el.getBoundingClientRect(), inv: el.getScreenCTM().inverse() }));
    node.querySelectorAll('text.hd-text').forEach((t) => {
      if (!t.textContent.trim() || t.closest('.hd-icon')) return;
      const r = t.getBoundingClientRect();
      const points = [0.04, 0.2, 0.35, 0.5, 0.65, 0.8, 0.96].flatMap((fx) => [0.3, 0.5, 0.7].map((fy) => [r.left + fx * r.width, r.top + fy * r.height]));
      const onColor = hits.some((h) =>
        (h.el.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) && // drawn beneath the text
        h.r.left < r.right && h.r.right > r.left && h.r.top < r.bottom && h.r.bottom > r.top &&
        points.some(([x, y]) => h.el.isPointInFill(new DOMPoint(x, y).matrixTransform(h.inv))));
      if (!onColor) return;
      let under = t.previousElementSibling; // a halo the page asked for is reused
      if (!under || !under.classList.contains('hd-halo')) {
        under = t.cloneNode(true);
        under.setAttribute('class', 'hd-halo');
        t.parentNode.insertBefore(under, t);
      }
      const width = Math.max(4, +t.getAttribute('font-size') * 0.28, +under.getAttribute('stroke-width') || 0);
      Object.entries({ stroke: '#fff', fill: '#fff', 'stroke-width': width, 'stroke-opacity': 1, 'stroke-linejoin': 'round' })
        .forEach(([name, v]) => under.setAttribute(name, v));
    });
  }

  // ---------- annotation ----------
  function arrow(g, from, to, o = {}) {
    const s = sel(g);
    finite('arrow', from, to);
    let [x1, y1] = from, [x2, y2] = to;
    const gap = o.gap ?? 2;
    const len0 = Math.hypot(x2 - x1, y2 - y1) || 1;
    x2 -= ((x2 - x1) / len0) * gap; y2 -= ((y2 - y1) / len0) * gap;
    const dx = x2 - x1, dy = y2 - y1;
    const bend = o.bend ?? 0.2;
    const cx = (x1 + x2) / 2 - dy * bend, cy = (y1 + y2) / 2 + dx * bend;
    const ro = {
      seed: nextSeed(), roughness: 0.6, bowing: 0.4, disableMultiStroke: true,
      stroke: color(o.color) || INK, strokeWidth: o.strokeWidth ?? 1
    };
    if (o.dash) ro.strokeLineDash = Array.isArray(o.dash) ? o.dash : [3, 3];
    const grp = s.append('g').attr('class', 'hd-arrow');
    grp.node().appendChild(rc.path(`M${x1},${y1} Q${cx},${cy} ${x2},${y2}`, ro));
    const L = o.headSize ?? 6.5;
    const head = (px, py, qx, qy) => {
      const a = Math.atan2(qy - py, qx - px), sp = 0.45;
      grp.node().appendChild(rc.linearPath([
        [qx - L * Math.cos(a - sp), qy - L * Math.sin(a - sp)], [qx, qy],
        [qx - L * Math.cos(a + sp), qy - L * Math.sin(a + sp)]
      ], { ...ro, strokeLineDash: undefined, seed: nextSeed() }));
    };
    const heads = o.heads || 'end';
    if (heads === 'end' || heads === 'both') head(cx, cy, x2, y2);
    if (heads === 'both') head(cx, cy, x1, y1);
    // apex = midpoint of the curve; labels sit just outside the bow
    const ax = (x1 + 2 * cx + x2) / 4, ay = (y1 + 2 * cy + y2) / 4;
    grp.apex = [ax, ay];
    if (o.label) {
      const len = Math.hypot(dx, dy) || 1, side = bend < 0 ? -1 : 1;
      const nx = (-dy / len) * side, ny = (dx / len) * side;
      text(s, ax + nx * 10, ay + ny * 10, o.label, {
        size: o.labelSize ?? 14, color: o.color, valign: ny > 0.5 ? 'top' : ny < -0.5 ? 'bottom' : 'middle',
        anchor: nx > 0.35 ? 'start' : nx < -0.35 ? 'end' : 'middle'
      });
    }
    return grp;
  }

  function note(g, at, str, o = {}) {
    const t = text(g, at[0], at[1], str, { size: 14, ...o, to: undefined });
    if (o.to) {
      const b = t.node().getBBox(), pad = 3;
      const clamp = (v, a, z) => Math.max(a, Math.min(z, v));
      let sx = clamp(o.to[0], b.x - pad, b.x + b.width + pad);
      let sy = clamp(o.to[1], b.y - pad, b.y + b.height + pad);
      if (sx > b.x && sx < b.x + b.width && sy > b.y && sy < b.y + b.height) sy = b.y + b.height + pad;
      arrow(g, [sx, sy], o.to, { bend: o.bend ?? 0.25, color: o.arrowColor, dash: o.dash, headSize: o.headSize });
    }
    return t;
  }

  function underline(g, x1, x2, y, o = {}) {
    return line(g, x1, y, x2, y + jitter(1), { roughness: 1.4, bowing: 2, strokeWidth: 1.2, ...o });
  }

  // Loose pen loop around something worth noticing.
  function loop(g, cx, cy, rx, ry, o = {}) {
    return ellipse(g, cx, cy, rx, ry, { roughness: 1.8, strokeWidth: 1.3, stroke: o.color || 'red', ...o, fill: undefined });
  }

  // Curly brace from (x1,y1) to (x2,y2); the point bulges to the left of the direction of travel
  // (pass flip:true for the other side).
  function brace(g, x1, y1, x2, y2, o = {}) {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const d = (o.depth ?? 7) * (o.flip ? -1 : 1);
    const nx = uy * d, ny = -ux * d;
    const q = Math.min(Math.abs(d), len / 4);
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const P = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
    const dStr = `M${P(x1, y1)} Q${P(x1 + nx, y1 + ny)} ${P(x1 + nx + ux * q, y1 + ny + uy * q)}` +
      ` L${P(mx + nx - ux * q, my + ny - uy * q)} Q${P(mx + nx, my + ny)} ${P(mx + 2 * nx, my + 2 * ny)}` +
      ` Q${P(mx + nx, my + ny)} ${P(mx + nx + ux * q, my + ny + uy * q)}` +
      ` L${P(x2 + nx - ux * q, y2 + ny - uy * q)} Q${P(x2 + nx, y2 + ny)} ${P(x2, y2)}`;
    return path(g, dStr, { roughness: 0.5, strokeWidth: 1, ...o, fill: undefined });
  }

  // ---------- axes & grids ----------
  function axis(g, scale, o = {}) {
    const s = sel(g);
    const orient = o.orient || 'bottom';
    const horiz = orient === 'bottom' || orient === 'top';
    const out = orient === 'bottom' || orient === 'right' ? 1 : -1;
    const at = o.at ?? 0;
    const r = scale.range();
    const band = scale.bandwidth ? scale.bandwidth() / 2 : 0;
    const count = typeof o.ticks === 'number' ? o.ticks : 5;
    const ticks = Array.isArray(o.ticks) ? o.ticks : scale.ticks ? scale.ticks(count) : scale.domain();
    const fmt = o.format || (scale.tickFormat ? scale.tickFormat(count) : (d) => d);
    const size = o.size ?? 14;
    const grp = s.append('g').attr('class', 'hd-axis');
    if (o.line !== false) {
      const [a, b] = [Math.min(...r), Math.max(...r)];
      if (horiz) line(grp, a, at, b, at, { strokeWidth: o.strokeWidth ?? 1.2, roughness: 0.6 });
      else line(grp, at, a, at, b, { strokeWidth: o.strokeWidth ?? 1.2, roughness: 0.6 });
    }
    const tl = o.tickSize ?? 4;
    ticks.forEach((d) => {
      const p = scale(d) + band;
      if (o.grid) {
        const [g0, g1] = o.grid; // extent of gridlines across the plot, in the other axis' coordinates
        if (horiz) line(grp, p, g0, p, g1, { stroke: GRAPHITE, strokeWidth: 0.6, roughness: 0.4 });
        else line(grp, g0, p, g1, p, { stroke: GRAPHITE, strokeWidth: 0.6, roughness: 0.4 });
      }
      if (tl) {
        if (horiz) line(grp, p, at, p, at + tl * out, { strokeWidth: 0.9, roughness: 0.3 });
        else line(grp, at, p, at + tl * out, p, { strokeWidth: 0.9, roughness: 0.3 });
      }
      const label = fmt(d);
      if (label === '' || label == null) return;
      if (horiz) text(grp, p, at + out * (tl + 3) + (out > 0 ? size * 0.8 : 0), label, { size, anchor: 'middle', tilt: 0, narrow: o.narrow });
      else text(grp, at + out * (tl + 3), p, label, { size, anchor: out > 0 ? 'start' : 'end', valign: 'middle', tilt: 0, narrow: o.narrow });
    });
    if (o.label) {
      const [a, b] = [Math.min(...r), Math.max(...r)];
      if (horiz) text(grp, (a + b) / 2, at + out * (tl + size + 12), o.label, { size: size + 0.5, anchor: 'middle', valign: out > 0 ? 'top' : 'bottom' });
      else text(grp, at, a - 8, o.label, { size: size + 0.5, anchor: 'middle' });
    }
    return grp;
  }

  // ---------- panels, title, footer ----------
  function panel(x, y, w, h, title, o = {}) {
    const g = root.append('g').attr('class', 'hd-panel').attr('transform', `translate(${x},${y})`);
    const rec = { x, y, w, h, title: title || '', node: g.node() };
    panels.push(rec);
    g.w = w; g.h = h; g.top = 0;
    if (title) {
      const size = o.titleSize ?? 20;
      const t = text(g, o.titleAnchor === 'middle' ? w / 2 : 0, 1, title, {
        size, bold: true, valign: 'top', anchor: o.titleAnchor || 'start', width: w, color: o.titleColor
      });
      const bb = t.node().getBBox();
      if (o.underline) underline(g, bb.x, bb.x + bb.width, bb.y + bb.height + 2, { strokeWidth: 1 });
      g.top = bb.y + bb.height + (o.underline ? 9 : 6);
    }
    if (DEBUG) g.append('rect').attr('x', 0).attr('y', 0).attr('width', w).attr('height', h)
      .attr('fill', 'none').attr('stroke', 'magenta').attr('stroke-dasharray', '4 3').attr('class', 'hd-debug');
    return g;
  }

  function title(str, o = {}) {
    const x = o.x ?? W / 2, y = o.y ?? 58, size = o.size ?? 34;
    const t = text(root, x, y, str, { size, anchor: o.anchor || 'middle', spacing: o.spacing ?? 1, tilt: 0.3 });
    const bb = t.node().getBBox();
    if (o.underline !== false) underline(root, bb.x - 4, bb.x + bb.width + 4, bb.y + bb.height + 3, { strokeWidth: 1.3 });
    if (o.sub) {
      text(root, x, bb.y + bb.height + 12, o.sub, {
        size: o.subSize ?? 16, anchor: o.anchor || 'middle', width: o.subWidth ?? 640, valign: 'top'
      });
    }
    return t;
  }

  function footer(str, o = {}) {
    const size = o.size ?? 10;
    const width = W - 2 * MARGIN;
    const lines = wrap(String(str).toUpperCase(), width, { size, spacing: 0.3, upper: false });
    if (lines.length > 2) report.errors.push({ type: 'footer-too-long', message: `footer wraps to ${lines.length} lines; the limit is 2 (about 200 characters). Name publishers only and move detail to research.md` });
    const lh = size * 1.3;
    const y = H - (o.bottom ?? 18) - (lines.length - 1) * lh;
    const t = text(root, o.anchor === 'end' ? W - MARGIN : MARGIN, y, lines.join('\n'), {
      size, color: o.color || '#444', spacing: 0.3, tilt: 0, anchor: o.anchor, leading: 1.3
    });
    t.classed('hd-footer', true);
    return t;
  }

  // ---------- headline numbers ----------
  // A big number with a short caption under it. Returns { w, h }.
  function stat(g, x, y, value, caption, o = {}) {
    const size = o.size ?? 48, anchor = o.anchor || 'start', width = o.width ?? 150;
    text(g, x, y, value, { size, anchor, color: o.color, bold: true, valign: 'top', tilt: 0.3 });
    const c = text(g, x, y + size * 1.45, caption, { size: o.captionSize ?? 15, anchor, width, valign: 'top' });
    const n = c.selectAll('tspan.hd-ln').size();
    return { w: Math.max(width, measure(value, { size })), h: size * 1.45 + n * (o.captionSize ?? 15) * 1.2 };
  }

  // ---------- tracks, roads, rivers ----------
  // A thick band along a smooth path through `points`, optionally split into coloured segments by share.
  // Returns { at(t) -> [x, y], normal(t) -> [nx, ny], length }, with t from 0 to 1.
  function track(g, points, o = {}) {
    finite('track', points);
    const s = sel(g);
    const gen = d3.line().curve(o.closed ? d3.curveCatmullRomClosed : d3.curveCatmullRom);
    const probe = s.append('path').attr('d', gen(points)).attr('fill', 'none').node();
    const length = probe.getTotalLength();
    const xy = (t) => { const p = probe.getPointAtLength(Math.max(0, Math.min(1, t)) * length); return [p.x, p.y]; };
    const samples = d3.range(401).map((i) => xy(i / 400));
    probe.remove();
    const at = (t) => {
      const u = Math.max(0, Math.min(1, t)) * 400, i = Math.min(399, Math.floor(u)), f = u - i;
      return [samples[i][0] + (samples[i + 1][0] - samples[i][0]) * f, samples[i][1] + (samples[i + 1][1] - samples[i][1]) * f];
    };
    const normal = (t) => {
      const a = at(t - 0.004), b = at(t + 0.004), len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    };
    const half = (o.width ?? 24) / 2;
    const edge = (t, k) => { const p = at(t), n = normal(t); return [p[0] + n[0] * k, p[1] + n[1] * k]; };
    const segs = o.segments || [{ share: 1, color: o.fill || 'tan' }];
    const total = d3.sum(segs, (d) => d.share);
    let from = 0;
    segs.forEach((d) => {
      const to = from + d.share / total;
      const ts = d3.range(0, 41).map((i) => from + ((to - from) * i) / 40);
      const ring = ts.map((t) => edge(t, half)).concat(ts.slice().reverse().map((t) => edge(t, -half)));
      path(s, 'M' + ring.join('L') + 'Z', { fill: d.color, roughness: 0.4, strokeWidth: 1.4 });
      from = to;
    });
    return { at, normal, length };
  }

  // ---------- country flags ----------
  // Simplified hand-coloured flags, keyed by ISO two-letter code.
  const H3 = (a, b, c) => ({ h: [a, b, c] }), V3 = (a, b, c) => ({ v: [a, b, c] });
  const RED = '#d22f2f', WHITE = '#ffffff', BLUE = '#1f4fa8', GREEN = '#1f8a4c', YEL = '#f7cc2e', BLK = '#222222', SKY = '#74bde8', ORG = '#f08a2c', NAVY = '#1c2f6b';
  const FLAGS = {
    DE: H3(BLK, RED, YEL), NL: H3(RED, WHITE, BLUE), HU: H3(RED, WHITE, GREEN), AT: H3(RED, WHITE, RED), RU: H3(WHITE, BLUE, RED),
    FR: V3(BLUE, WHITE, RED), IT: V3(GREEN, WHITE, RED), BE: V3(BLK, YEL, RED), IE: V3(GREEN, WHITE, ORG), RO: V3(BLUE, YEL, RED), MX: { v: [GREEN, WHITE, RED], dot: [0.5, 0.5, 0.13, '#8a5a3c'] },
    UA: { h: [BLUE, YEL] }, PL: { h: [WHITE, RED] }, ID: { h: [RED, WHITE] },
    CO: { h: [YEL, YEL, BLUE, RED] }, TH: { h: [RED, WHITE, NAVY, NAVY, WHITE, RED] },
    MC: { h: [RED, WHITE] },
    ES: { h: [RED, YEL, YEL, RED] }, AR: { h: [SKY, WHITE, SKY], dot: [0.5, 0.5, 0.11, YEL] },
    IN: { h: [ORG, WHITE, GREEN], dot: [0.5, 0.5, 0.13, NAVY] }, JP: { h: [WHITE], dot: [0.5, 0.5, 0.28, RED] },
    CN: { h: [RED], stars: [[0.2, 0.3, 0.17, YEL], [0.4, 0.12, 0.06, YEL], [0.47, 0.27, 0.06, YEL], [0.47, 0.46, 0.06, YEL], [0.4, 0.6, 0.06, YEL]] },
    VN: { h: [RED], stars: [[0.5, 0.5, 0.3, YEL]] }, TR: { h: [RED], dot: [0.38, 0.5, 0.24, WHITE], dot2: [0.44, 0.5, 0.19, RED], stars: [[0.66, 0.5, 0.11, WHITE]] },
    PK: { h: [GREEN], left: [0.25, WHITE], dot: [0.62, 0.5, 0.25, WHITE], dot2: [0.68, 0.43, 0.22, GREEN] },
    CL: { h: [WHITE, RED], canton: [0.34, 0.5, BLUE], stars: [[0.17, 0.25, 0.13, WHITE]] },
    US: { h: [RED, WHITE, RED, WHITE, RED, WHITE, RED], canton: [0.45, 0.55, NAVY], stars: [[0.12, 0.17, 0.07, WHITE], [0.32, 0.17, 0.07, WHITE], [0.22, 0.36, 0.07, WHITE]] },
    BR: { h: [GREEN], diamond: YEL, dot: [0.5, 0.5, 0.2, NAVY] },
    GR: { h: [BLUE, WHITE, BLUE, WHITE, BLUE], canton: [0.4, 0.6, BLUE], plus: [0.2, 0.3, 0.2, WHITE] },
    CH: { h: [RED], plus: [0.5, 0.5, 0.3, WHITE] }, SE: { h: [BLUE], nordic: [YEL] }, DK: { h: [RED], nordic: [WHITE] }, FI: { h: [WHITE], nordic: [BLUE] }, NO: { h: [RED], nordic: [WHITE, BLUE] },
    CA: { h: [WHITE], left: [0.25, RED], right: [0.25, RED], stars: [[0.5, 0.5, 0.24, RED]] }, PT: { h: [RED], left: [0.4, GREEN], dot: [0.4, 0.5, 0.18, YEL] },
    GB: { h: [NAVY], saltire: WHITE, cross: [WHITE, RED] },
    AU: { h: [NAVY], canton: [0.45, 0.5, BLUE], plus: [0.22, 0.25, 0.2, RED], stars: [[0.22, 0.75, 0.13, WHITE], [0.72, 0.2, 0.07, WHITE], [0.84, 0.45, 0.07, WHITE], [0.72, 0.78, 0.07, WHITE]] },
    NZ: { h: [NAVY], canton: [0.45, 0.5, BLUE], plus: [0.22, 0.25, 0.2, RED], stars: [[0.74, 0.22, 0.08, RED], [0.86, 0.48, 0.08, RED], [0.72, 0.76, 0.08, RED]] },
    KR: { h: [WHITE], dot: [0.5, 0.5, 0.26, BLUE], dot2: [0.5, 0.43, 0.19, RED] }, SA: { h: [GREEN], plus: [0.5, 0.65, 0.18, WHITE] },
    AE: { h: [GREEN, WHITE, BLK], left: [0.25, RED] }, ZA: { h: [RED, GREEN, BLUE], left: [0.2, BLK] }, NG: V3(GREEN, WHITE, GREEN),
    EG: { h: [RED, WHITE, BLK], dot: [0.5, 0.5, 0.1, YEL] }, BY: { h: [RED, RED, GREEN] }
  };
  const FLAG_ALIAS = { USA: 'US', UK: 'GB', CHN: 'CN', IND: 'IN', GER: 'DE', JPN: 'JP', BRA: 'BR', ESP: 'ES' };

  // Draws the flag centred on (x, y), w px wide.
  function flag(g, code, x, y, w = 22) {
    finite('flag', x, y);
    const key = FLAG_ALIAS[String(code).toUpperCase()] || String(code).toUpperCase();
    const f = FLAGS[key];
    if (!f) throw new Error(`HD.flag: no flag for "${code}". Known: ${Object.keys(FLAGS).join(' ')}`);
    const hgt = w * 0.66, x0 = x - w / 2, y0 = y - hgt / 2;
    const grp = sel(g).append('g').attr('class', 'hd-flag');
    const flat = (c) => ({ fill: c, texture: 'marker', stroke: false, roughness: 0.3, wash: false });
    const box = (a, b, c, d, col) => rect(grp, x0 + a * w, y0 + b * hgt, c * w, d * hgt, flat(col));
    const bands = f.h || f.v;
    bands.forEach((c, i) => f.v ? box(i / bands.length, 0, 1 / bands.length, 1, c) : box(0, i / bands.length, 1, 1 / bands.length, c));
    if (f.left) box(0, 0, f.left[0], 1, f.left[1]);
    if (f.right) box(1 - f.right[0], 0, f.right[0], 1, f.right[1]);
    if (f.canton) box(0, 0, f.canton[0], f.canton[1], f.canton[2]);
    if (f.saltire) [[0, 0, 1, 1], [0, 1, 1, 0]].forEach(([a, b, c, d]) => line(grp, x0 + a * w, y0 + b * hgt, x0 + c * w, y0 + d * hgt, { stroke: f.saltire, strokeWidth: w * 0.11, roughness: 0.2 }));
    if (f.cross) f.cross.forEach((c, i) => { const t = i ? 0.17 : 0.3; box(0.5 - t * 0.33, 0, t * 0.66, 1, c); box(0, 0.5 - t / 2, 1, t, c); });
    if (f.nordic) f.nordic.forEach((c, i) => { const t = i ? 0.09 : 0.18; box(0.36 - t / 2, 0, t, 1, c); box(0, 0.5 - t * 0.75, 1, t * 1.5, c); });
    if (f.diamond) polygon(grp, [[x, y0 + hgt * 0.08], [x0 + w * 0.92, y], [x, y0 + hgt * 0.92], [x0 + w * 0.08, y]], flat(f.diamond));
    if (f.plus) { const [px, py, r, c] = f.plus; box(px - r * 0.2, py - r, r * 0.4, r * 2, c); box(px - r * 0.66, py - r * 0.3, r * 1.32, r * 0.6, c); }
    [f.dot, f.dot2].forEach((d) => d && circle(grp, x0 + d[0] * w, y0 + d[1] * hgt, d[2] * hgt, flat(d[3])));
    (f.stars || []).forEach(([a, b, r, c]) => polygon(grp, d3.range(10).map((i) => {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5, q = (i % 2 ? 0.45 : 1) * r * hgt;
      return [x0 + a * w + q * Math.cos(ang), y0 + b * hgt + q * Math.sin(ang)];
    }), flat(c)));
    rect(grp, x0, y0, w, hgt, { strokeWidth: 1.1, roughness: 0.5 });
    return grp;
  }

  // ---------- pictograms ----------
  // Small doodles, centred on (x, y), `size` px across. Lower roughness keeps tiny shapes legible.
  function icon(g, name, x, y, size = 16, o = {}) {
    const s = sel(g);
    const k = size;
    const grp = s.append('g').attr('class', 'hd-icon').attr('transform', `translate(${x - k / 2},${y - k / 2})`);
    const P = (pts) => pts.map(([a, b]) => [a * k, b * k]);
    const base = { roughness: o.roughness ?? 0.45, strokeWidth: o.strokeWidth ?? Math.max(0.7, k / 22), stroke: o.stroke ?? INK, wash: 0.25 };
    const f = (c) => ({ ...base, fill: color(o.fill || c), texture: o.texture || 'pencil' });
    const draw = {
      person() {
        circle(grp, 0.5 * k, 0.17 * k, 0.12 * k, o.fill ? f(o.fill) : base);
        polyline(grp, P([[0.5, 0.29], [0.5, 0.62]]), base);
        polyline(grp, P([[0.2, 0.43], [0.5, 0.38], [0.8, 0.43]]), base);
        polyline(grp, P([[0.28, 0.97], [0.5, 0.62], [0.72, 0.97]]), base);
      },
      figure() {
        circle(grp, 0.5 * k, 0.15 * k, 0.12 * k, f('gray'));
        path(grp, `M${0.28 * k},${0.98 * k} L${0.3 * k},${0.45 * k} Q${0.5 * k},${0.27 * k} ${0.7 * k},${0.45 * k} L${0.72 * k},${0.98 * k} Z`, f('gray'));
      },
      trophy() {
        path(grp, `M${0.22 * k},${0.1 * k} L${0.78 * k},${0.1 * k} L${0.72 * k},${0.42 * k} Q${0.5 * k},${0.64 * k} ${0.28 * k},${0.42 * k} Z`, f('gold'));
        path(grp, `M${0.24 * k},${0.18 * k} Q${0.04 * k},${0.2 * k} ${0.27 * k},${0.38 * k}`, base);
        path(grp, `M${0.76 * k},${0.18 * k} Q${0.96 * k},${0.2 * k} ${0.73 * k},${0.38 * k}`, base);
        rect(grp, 0.45 * k, 0.54 * k, 0.1 * k, 0.2 * k, f('gold'));
        rect(grp, 0.28 * k, 0.74 * k, 0.44 * k, 0.14 * k, f('brown'));
      },
      medal() {
        polygon(grp, P([[0.28, 0.02], [0.44, 0.02], [0.56, 0.42], [0.44, 0.48]]), f('blue'));
        polygon(grp, P([[0.72, 0.02], [0.56, 0.02], [0.44, 0.42], [0.56, 0.48]]), f('red'));
        circle(grp, 0.5 * k, 0.68 * k, 0.24 * k, f('gold'));
      },
      star() {
        const pts = d3.range(10).map((i) => {
          const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.2 : 0.48;
          return [0.5 * k + r * k * Math.cos(a), 0.53 * k + r * k * Math.sin(a)];
        });
        polygon(grp, pts, f('gold'));
      },
      ball() {
        circle(grp, 0.5 * k, 0.5 * k, 0.44 * k, o.fill ? f(o.fill) : base);
        path(grp, `M${0.15 * k},${0.25 * k} Q${0.5 * k},${0.5 * k} ${0.15 * k},${0.75 * k}`, base);
        path(grp, `M${0.85 * k},${0.25 * k} Q${0.5 * k},${0.5 * k} ${0.85 * k},${0.75 * k}`, base);
      },
      flag() {
        line(grp, 0.12 * k, 0.05 * k, 0.12 * k, 0.98 * k, base);
        const cols = o.colors || [o.fill || 'red'];
        const hgt = 0.5 / cols.length;
        cols.forEach((c, i) => rect(grp, 0.12 * k, (0.08 + i * hgt) * k, 0.8 * k, hgt * k, f(c)));
      },
      coin() {
        circle(grp, 0.5 * k, 0.5 * k, 0.44 * k, f('gold'));
        text(grp, 0.5 * k, 0.5 * k, o.symbol || '$', { size: k * 0.55, anchor: 'middle', valign: 'middle', tilt: 0 });
      },
      bag() {
        path(grp, `M${0.36 * k},${0.26 * k} Q${0.04 * k},${0.6 * k} ${0.2 * k},${0.9 * k} Q${0.5 * k},${1.0 * k} ${0.8 * k},${0.9 * k} Q${0.96 * k},${0.6 * k} ${0.64 * k},${0.26 * k} Z`, f('tan'));
        polygon(grp, P([[0.36, 0.26], [0.3, 0.06], [0.5, 0.16], [0.7, 0.06], [0.64, 0.26]]), f('tan'));
        text(grp, 0.5 * k, 0.66 * k, o.symbol || '$', { size: k * 0.42, anchor: 'middle', valign: 'middle', tilt: 0 });
      },
      clock() {
        circle(grp, 0.5 * k, 0.5 * k, 0.44 * k, o.fill ? f(o.fill) : base);
        polyline(grp, P([[0.5, 0.2], [0.5, 0.5], [0.72, 0.6]]), base);
      },
      calendar() {
        rect(grp, 0.08 * k, 0.16 * k, 0.84 * k, 0.78 * k, base);
        rect(grp, 0.08 * k, 0.16 * k, 0.84 * k, 0.2 * k, f(o.fill || 'red'));
        line(grp, 0.3 * k, 0.06 * k, 0.3 * k, 0.24 * k, base);
        line(grp, 0.7 * k, 0.06 * k, 0.7 * k, 0.24 * k, base);
      },
      check() { polyline(grp, P([[0.1, 0.55], [0.38, 0.85], [0.92, 0.12]]), { ...base, stroke: color(o.stroke || 'green'), strokeWidth: k / 9 }); },
      cross() {
        const st = { ...base, stroke: color(o.stroke || 'red'), strokeWidth: k / 9 };
        line(grp, 0.15 * k, 0.15 * k, 0.85 * k, 0.85 * k, st);
        line(grp, 0.85 * k, 0.15 * k, 0.15 * k, 0.85 * k, st);
      },
      heart() { path(grp, `M${0.5 * k},${0.9 * k} C${-0.1 * k},${0.45 * k} ${0.2 * k},${0.0 * k} ${0.5 * k},${0.3 * k} C${0.8 * k},${0.0 * k} ${1.1 * k},${0.45 * k} ${0.5 * k},${0.9 * k} Z`, f('red')); },
      house() {
        polygon(grp, P([[0.05, 0.48], [0.5, 0.08], [0.95, 0.48]]), f(o.roof || 'red'));
        rect(grp, 0.16 * k, 0.48 * k, 0.68 * k, 0.46 * k, f(o.fill || 'tan'));
        rect(grp, 0.42 * k, 0.66 * k, 0.16 * k, 0.28 * k, base);
      },
      bolt() { polygon(grp, P([[0.58, 0.02], [0.18, 0.56], [0.46, 0.56], [0.38, 0.98], [0.82, 0.4], [0.54, 0.4]]), f('yellow')); },
      sun() {
        circle(grp, 0.5 * k, 0.5 * k, 0.22 * k, f('yellow'));
        d3.range(8).forEach((i) => {
          const a = (i * Math.PI) / 4;
          line(grp, 0.5 * k + 0.31 * k * Math.cos(a), 0.5 * k + 0.31 * k * Math.sin(a), 0.5 * k + 0.47 * k * Math.cos(a), 0.5 * k + 0.47 * k * Math.sin(a), base);
        });
      },
      drop() { path(grp, `M${0.5 * k},${0.04 * k} C${0.5 * k},${0.3 * k} ${0.14 * k},${0.48 * k} ${0.18 * k},${0.7 * k} C${0.24 * k},${1.02 * k} ${0.76 * k},${1.02 * k} ${0.82 * k},${0.7 * k} C${0.86 * k},${0.48 * k} ${0.5 * k},${0.3 * k} ${0.5 * k},${0.04 * k} Z`, f('sky')); },
      pin() {
        path(grp, `M${0.5 * k},${0.98 * k} C${0.2 * k},${0.6 * k} ${0.12 * k},${0.45 * k} ${0.12 * k},${0.36 * k} A${0.38 * k},${0.34 * k} 0 1 1 ${0.88 * k},${0.36 * k} C${0.88 * k},${0.45 * k} ${0.8 * k},${0.6 * k} ${0.5 * k},${0.98 * k} Z`, f('red'));
        circle(grp, 0.5 * k, 0.36 * k, 0.12 * k, { ...base, fill: PAPER, texture: 'marker', wash: false });
      },
      globe() {
        circle(grp, 0.5 * k, 0.5 * k, 0.45 * k, f(o.fill || 'sky'));
        ellipse(grp, 0.5 * k, 0.5 * k, 0.2 * k, 0.45 * k, base);
        line(grp, 0.05 * k, 0.5 * k, 0.95 * k, 0.5 * k, base);
      },
      up() { polygon(grp, P([[0.5, 0.06], [0.92, 0.52], [0.66, 0.52], [0.66, 0.94], [0.34, 0.94], [0.34, 0.52], [0.08, 0.52]]), f('green')); },
      down() { polygon(grp, P([[0.5, 0.94], [0.92, 0.48], [0.66, 0.48], [0.66, 0.06], [0.34, 0.06], [0.34, 0.48], [0.08, 0.48]]), f('red')); }
    };
    if (!draw[name]) throw new Error(`HD.icon: unknown icon "${name}". Known: ${Object.keys(draw).join(', ')}`);
    draw[name]();
    return grp;
  }

  // Unit chart: n marks in rows of `cols`. The first `filled` marks (default all) take `fill`; the rest are outlines.
  function units(g, x, y, o = {}) {
    const s = sel(g);
    const n = o.n ?? 10, cols = o.cols ?? 10, size = o.size ?? 8, gap = o.gap ?? 3;
    const filled = o.filled ?? n;
    const grp = s.append('g').attr('class', 'hd-units');
    for (let i = 0; i < n; i++) {
      const cx = x + (i % cols) * (size + gap) + size / 2;
      const cy = y + Math.floor(i / cols) * (size + gap) + size / 2;
      const fill = i < filled ? color(typeof o.fill === 'function' ? o.fill(i) : o.fill || 'red') : null;
      const sh = o.shape || 'circle';
      const so = { roughness: 0.4, strokeWidth: 0.8, fill, texture: o.texture, wash: 0.3 };
      if (sh === 'circle') circle(grp, cx, cy, size / 2, so);
      else if (sh === 'square') rect(grp, cx - size / 2, cy - size / 2, size, size, so);
      else icon(grp, sh, cx, cy, size, { fill: fill || undefined });
    }
    const rows = Math.ceil(n / cols);
    return { g: grp, w: Math.min(n, cols) * (size + gap) - gap, h: rows * (size + gap) - gap };
  }

  // ---------- referenced drawings ----------
  // Formula 1 car, side view, nose to the right. Units are mm on a 5300 mm car: wheelbase 3400 (2026
  // maximum) and tyres about 710 across come from the 2026 rules; overhangs and bodywork are approximate.
  // (x, y) is the ground under the rear end; w is the drawn length.
  function car(g, x, y, w, o = {}) {
    finite('car', x, y, w);
    const grp = sel(g).append('g').attr('class', 'hd-icon');
    const k = w / 5300, P = (px, py) => [x + px * k, y - py * k];
    const body = o.color || 'red';
    const poly = (pts, fill, extra = {}) => polygon(grp, pts.map(([a, b]) => P(a, b)), { fill, texture: 'marker', roughness: 0.35, strokeWidth: 1.2, ...extra });
    poly([[60, 560], [520, 600], [520, 900], [60, 940]], 'black');                  // rear wing endplate
    poly([[40, 860], [560, 830], [560, 900], [40, 950]], body);                     // rear wing flap
    poly([[620, 150], [720, 190], [330, 600], [250, 600]], 'black');                // wing support
    poly([[600, 80], [4000, 80], [4000, 170], [600, 190]], 'black');                // floor
    poly([[620, 180], [900, 520], [2250, 990], [2520, 980], [2560, 720], [2900, 640], // engine cover, cockpit,
      [3500, 620], [4300, 460], [5120, 250], [5120, 180], [3700, 190]], body);        // and long low nose
    poly([[1750, 190], [2050, 520], [2900, 540], [3050, 190]], body);               // sidepod
    const [hx, hy] = P(2780, 760);
    circle(grp, hx, hy, 150 * k, { fill: o.helmet || 'yellow', texture: 'marker', strokeWidth: 1.1, roughness: 0.3 });
    curve(grp, [P(2500, 800), P(2800, 960), P(3150, 880), P(3280, 640)], { stroke: INK, strokeWidth: Math.max(1.6, 60 * k), roughness: 0.2 }); // halo
    poly([[4800, 90], [5300, 90], [5300, 190], [4800, 160]], body);                 // front wing
    poly([[5180, 90], [5300, 90], [5300, 340], [5180, 300]], 'black');              // front endplate
    [900, 4300].forEach((ax) => {                                                   // exposed wheels, 3400 apart
      const [cx, cy] = P(ax, 355);
      d3.select(grp.node()).append('circle').attr('cx', cx).attr('cy', cy).attr('r', 355 * k).attr('fill', PAPER); // hide bodywork behind
      circle(grp, cx, cy, 355 * k, { fill: 'black', texture: 'marker', strokeWidth: 1.2, roughness: 0.25 });
      circle(grp, cx, cy, 230 * k, { fill: '#c9c9c9', texture: 'marker', strokeWidth: 1, roughness: 0.25 });
      circle(grp, cx, cy, 60 * k, { fill: 'black', texture: 'marker', strokeWidth: 0.8, roughness: 0.2 });
    });
    return grp;
  }

  // Jointed athlete, side view, facing right. Segment lengths are fractions of standing height after
  // Drillis & Contini (1966). Angles are degrees clockwise from straight up: 0 up, 90 forward, 180 down.
  const BODY = { torso: 0.288, neck: 0.052, head: 0.065, thigh: 0.245, shin: 0.246, upper: 0.186, fore: 0.146 };
  const POSES = {
    stand: { torso: 0, thigh: 180, shin: 180, upper: 178, fore: 175 },
    salute: { torso: 0, thigh: 180, shin: 180, upper: 25, fore: 15 },
    hurdle: { torso: 20, thigh: 130, shin: 185, upper: 10, fore: 5 },
    handstand: { torso: 180, thigh: 0, shin: 0, upper: 180, fore: 180 },
    tuck: { torso: 30, thigh: 70, shin: 205, upper: 130, fore: 120 },
    pike: { torso: 20, thigh: 75, shin: 75, upper: 110, fore: 105 },
    layout: { torso: 0, thigh: 180, shin: 180, upper: 150, fore: 100 },
    land: { torso: 25, thigh: 120, shin: 205, upper: 75, fore: 80 }
  };
  // pose: a name above or an angle object. o.anchor: 'feet' (default), 'hands' or 'hip' sits at (x, y).
  // o.rotate turns the whole body clockwise (flips). Returns { hip, head, hands, feet } points.
  function gymnast(g, x, y, height, pose = 'stand', o = {}) {
    finite('gymnast', x, y, height);
    const a = typeof pose === 'string' ? POSES[pose] : { ...POSES.stand, ...pose };
    if (!a) throw new Error(`HD.gymnast: unknown pose "${pose}" (${Object.keys(POSES).join(', ')})`);
    const turn = o.rotate || 0;
    const step = (p, deg, len) => { const r = (deg + turn) * Math.PI / 180; return [p[0] + Math.sin(r) * len * height, p[1] - Math.cos(r) * len * height]; };
    const hip = [0, 0], chest = step(hip, a.torso, BODY.torso);
    const head = step(chest, a.torso, BODY.neck + BODY.head);
    const knee = step(hip, a.thigh, BODY.thigh), feet = step(knee, a.shin, BODY.shin);
    const elbow = step(chest, a.upper, BODY.upper), hands = step(elbow, a.fore, BODY.fore);
    const at = { feet, hands, hip }[o.anchor || 'feet'];
    const mv = (p) => [p[0] - at[0] + x, p[1] - at[1] + y];
    const grp = sel(g).append('g').attr('class', 'hd-icon');
    const skin = o.skin || '#8a5a3c', suit = o.color || 'crimson';
    const limb = (p, q, w1, w2, fill) => {
      const [A, B] = [mv(p), mv(q)], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
      const nx = -(B[1] - A[1]) / len, ny = (B[0] - A[0]) / len, s = height / 2;
      polygon(grp, [[A[0] + nx * w1 * s, A[1] + ny * w1 * s], [B[0] + nx * w2 * s, B[1] + ny * w2 * s],
        [B[0] - nx * w2 * s, B[1] - ny * w2 * s], [A[0] - nx * w1 * s, A[1] - ny * w1 * s]], { fill, texture: 'marker', strokeWidth: 1, roughness: 0.25 });
    };
    limb(hip, knee, 0.09, 0.062, skin); limb(knee, feet, 0.062, 0.032, skin);
    limb(hip, chest, 0.1, 0.13, suit);
    const [hx, hy] = mv(head);
    circle(grp, hx, hy, BODY.head * height, { fill: skin, texture: 'marker', strokeWidth: 1, roughness: 0.25 });
    circle(grp, ...mv(step(head, a.torso - 60, 0.06)), 0.032 * height, { fill: 'black', texture: 'marker', strokeWidth: 0.8, roughness: 0.25 }); // hair bun
    limb(chest, elbow, 0.055, 0.04, suit); limb(elbow, hands, 0.04, 0.026, skin);
    return { g: grp, hip: mv(hip), head: mv(head), hands: mv(hands), feet: mv(feet) };
  }

  // Map compass. o.north: direction of north, degrees clockwise from straight up.
  function compass(g, x, y, r = 24, o = {}) {
    finite('compass', x, y, r);
    const grp = sel(g).append('g').attr('class', 'hd-compass');
    const t = (o.north || 0) * Math.PI / 180;
    const pt = (ang, d) => [x + Math.sin(t + ang) * d, y - Math.cos(t + ang) * d];
    circle(grp, x, y, r, { strokeWidth: 1.2, roughness: 0.4 });
    polygon(grp, [pt(0, r * 0.85), pt(Math.PI / 2, r * 0.24), pt(-Math.PI / 2, r * 0.24)], { fill: 'crimson', texture: 'marker', roughness: 0.3, strokeWidth: 1 });
    polygon(grp, [pt(Math.PI, r * 0.85), pt(Math.PI / 2, r * 0.24), pt(-Math.PI / 2, r * 0.24)], { fill: PAPER, texture: 'marker', roughness: 0.3, strokeWidth: 1 });
    text(grp, ...pt(0, r + 11), 'N', { size: 16, anchor: 'middle', valign: 'middle', tilt: 0 });
    return grp;
  }

  // ---------- layout self-check ----------
  function checkLayout() {
    const node = svg.node();
    const sr = node.getBoundingClientRect();
    const k = W / sr.width;
    const box = (r) => ({ x: (r.left - sr.left) * k, y: (r.top - sr.top) * k, w: r.width * k, h: r.height * k });
    const r1 = (v) => Math.round(v * 10) / 10;
    const items = [...node.querySelectorAll('text.hd-text')]
      .filter((t) => t.textContent.trim() && !t.closest('.hd-math'))
      .map((t) => {
        const spans = t.querySelectorAll('tspan.hd-ln');
        const label = (spans.length ? [...spans].map((n) => n.textContent).join(' ') : t.textContent).trim();
        return { el: t, text: label.slice(0, 48), full: label, b: box(t.getBoundingClientRect()), size: +t.getAttribute('font-size') };
      });

    node.querySelectorAll('.hd-math').forEach((m) => {
      const tex = m.getAttribute('data-tex');
      const words = [...tex.matchAll(/\\text\{([^}]*)\}/g)].map((q) => q[1]).join(' ');
      items.push({ el: m, text: tex.slice(0, 48), full: words, b: box(m.getBoundingClientRect()), size: +m.getAttribute('data-size') });
    });

    items.forEach((it) => {
      const { x, y, w, h } = it.b;
      if (x < 0 || y < 0 || x + w > W || y + h > H) {
        report.errors.push({ type: 'off-page', text: it.text, box: [r1(x), r1(y), r1(w), r1(h)] });
      } else if (x < MARGIN - 12 || y < MARGIN - 16 || x + w > W - MARGIN + 12 || y + h > H - 8) {
        report.warnings.push({ type: 'in-margin', text: it.text, box: [r1(x), r1(y), r1(w), r1(h)] });
      }
      if (!it.el.closest('.hd-icon')) {
        const foot = it.el.classList.contains('hd-footer'), onAxis = !!it.el.closest('.hd-axis');
        const isNumber = /^[~≈+\-$£€]?[\d.,]+\s?(%|K|M|BN|PTS?|GW|TWH)?$/i.test(it.full);
        const min = foot ? 10 : isNumber && !onAxis ? 16 : 14;
        if (it.size < min) report.errors.push({ type: 'text-too-small', text: it.text, size: it.size, minimum: min });
      }
    });

    // text-on-text collisions
    const tol = 1.5;
    const MIN_GAP = 6;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].b, b = items[j].b;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        // Side by side on one line with almost no space: they read as one word.
        if (ox <= tol && ox > -MIN_GAP && oy > Math.min(a.h, b.h) / 2) {
          report.errors.push({ type: 'text-crowded', a: items[i].text, b: items[j].text, gap: r1(-ox), minimum: MIN_GAP, at: [r1(Math.min(a.x, b.x)), r1(a.y)] });
        }
        if (ox > tol && oy > tol + 1) {
          report.errors.push({ type: 'text-overlap', a: items[i].text, b: items[j].text, overlap: [r1(ox), r1(oy)], at: [r1(Math.max(a.x, b.x)), r1(Math.max(a.y, b.y))] });
          if (DEBUG) [a, b].forEach((q) => root.append('rect').attr('class', 'hd-debug').attr('x', q.x).attr('y', q.y).attr('width', q.w).attr('height', q.h).attr('fill', 'none').attr('stroke', 'red'));
        }
      }
    }

    // shapes outside the sheet
    node.querySelectorAll('.hd-shape').forEach((s) => {
      const b = box(s.getBoundingClientRect());
      if (b.x < -2 || b.y < -2 || b.x + b.w > W + 2 || b.y + b.h > H + 2) {
        const p = s.closest('.hd-panel');
        report.errors.push({ type: 'shape-off-page', panel: p ? panels.find((q) => q.node === p)?.title || '(untitled)' : null, box: [r1(b.x), r1(b.y), r1(b.w), r1(b.h)] });
      }
    });

    // panels: content spilling past the declared box, and panels overlapping each other
    panels.forEach((p) => {
      const bb = box(p.node.getBoundingClientRect());
      const spill = {
        left: r1(p.x - bb.x), top: r1(p.y - bb.y),
        right: r1(bb.x + bb.w - (p.x + p.w)), bottom: r1(bb.y + bb.h - (p.y + p.h))
      };
      const over = Object.entries(spill).filter(([, v]) => v > 6);
      if (over.length) report.warnings.push({ type: 'panel-spill', panel: p.title || '(untitled)', by: Object.fromEntries(over) });
      if (p.x < 0 || p.y < 0 || p.x + p.w > W || p.y + p.h > H) report.errors.push({ type: 'panel-off-page', panel: p.title || '(untitled)' });
    });
    for (let i = 0; i < panels.length; i++) {
      for (let j = i + 1; j < panels.length; j++) {
        const a = panels[i], b = panels[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 4 && oy > 4) report.warnings.push({ type: 'panel-overlap', a: a.title || '(untitled)', b: b.title || '(untitled)', overlap: [r1(ox), r1(oy)] });
      }
    }

    // a few big panels read better than many small ones
    const titled = panels.filter((p) => p.title);
    if (titled.length > 4) report.errors.push({ type: 'too-many-panels', count: titled.length, limit: 4, titles: titled.map((p) => p.title) });

    // reading load
    const words = items.filter((i) => !i.el.classList.contains('hd-footer') && !i.el.closest('.hd-axis, .hd-icon'))
      .reduce((n, i) => n + i.full.split(/\s+/).filter((w) => /[A-Za-z]{2,}/.test(w)).length, 0);
    if (words > 300) report.errors.push({ type: 'too-many-words', words, limit: 300 });
    else if (words > 230) report.warnings.push({ type: 'wordy', words, aim: 'about 200' });

    // largest empty square inside the margins
    const C = 12, cols = Math.floor((W - 2 * MARGIN) / C), rows = Math.floor((H - 2 * MARGIN) / C);
    const busy = Array.from({ length: rows }, () => new Array(cols).fill(false));
    items.map((i) => i.b).concat([...node.querySelectorAll('.hd-shape')].map((q) => box(q.getBoundingClientRect()))).forEach((b) => {
      for (let r = Math.max(0, Math.floor((b.y - MARGIN) / C)); r < Math.min(rows, Math.ceil((b.y + b.h - MARGIN) / C)); r++)
        for (let c = Math.max(0, Math.floor((b.x - MARGIN) / C)); c < Math.min(cols, Math.ceil((b.x + b.w - MARGIN) / C)); c++) busy[r][c] = true;
    });
    let best = { n: 0 }, prev = new Array(cols + 1).fill(0);
    for (let r = 0; r < rows; r++) {
      const cur = new Array(cols + 1).fill(0);
      for (let c = 0; c < cols; c++) {
        if (!busy[r][c]) cur[c + 1] = 1 + Math.min(cur[c], prev[c], prev[c + 1]);
        if (cur[c + 1] > best.n) best = { n: cur[c + 1], r, c };
      }
      prev = cur;
    }
    if (best.n * C >= 132) report.warnings.push({ type: 'empty-area', size: best.n * C, x: MARGIN + (best.c - best.n + 1) * C, y: MARGIN + (best.r - best.n + 1) * C });

    // how much of the sheet is used (helps spot a half-empty page)
    const used = items.map((i) => i.b).concat([...node.querySelectorAll('.hd-shape')].map((s) => box(s.getBoundingClientRect())));
    const ys = used.flatMap((b) => [b.y, b.y + b.h]);
    report.stats = {
      words,
      texts: items.length, shapes: node.querySelectorAll('.hd-shape').length, panels: panels.length,
      panelTitles: panels.map((p) => p.title).filter(Boolean),
      contentTop: r1(Math.min(...ys)), contentBottom: r1(Math.max(...ys)),
      smallestText: items.length ? Math.min(...items.map((i) => i.size || 99)) : null
    };
  }

  // ---------- page setup ----------
  function setupSheet(cfg) {
    const sheet = document.getElementById('sheet');
    sheet.innerHTML = '';
    svg = d3.select(sheet).append('svg')
      .attr('xmlns', 'http://www.w3.org/2000/svg')
      .attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H);
    defs = svg.append('defs');
    // dot grid
    const pat = defs.append('pattern').attr('id', 'hd-dots').attr('patternUnits', 'userSpaceOnUse')
      .attr('width', DOT).attr('height', DOT);
    pat.append('circle').attr('cx', DOT / 2).attr('cy', DOT / 2).attr('r', 0.85).attr('fill', '#c4c4c0');
    // pencil grain: breaks hatching strokes up the way paper tooth breaks up a coloured pencil
    const fl = defs.append('filter').attr('id', 'hd-grain').attr('x', '-5%').attr('y', '-5%').attr('width', '110%').attr('height', '110%');
    fl.append('feTurbulence').attr('type', 'fractalNoise').attr('baseFrequency', 0.9).attr('numOctaves', 2).attr('seed', 4).attr('result', 'noise');
    fl.append('feColorMatrix').attr('in', 'noise').attr('type', 'matrix')
      .attr('values', '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.6 0 0 0 2.15').attr('result', 'speck');
    fl.append('feComposite').attr('in', 'SourceGraphic').attr('in2', 'speck').attr('operator', 'in');

    svg.append('rect').attr('width', W).attr('height', H).attr('fill', cfg.paperColor || PAPER);
    if ((cfg.paper || 'dots') === 'dots') {
      const inset = cfg.gridInset ?? 22;
      svg.append('rect').attr('x', inset).attr('y', inset).attr('width', W - 2 * inset).attr('height', H - 2 * inset)
        .attr('fill', 'url(#hd-dots)');
    }
    root = svg.append('g').attr('class', 'hd-root');
    rc = rough.svg(svg.node());
    if (DEBUG) root.append('rect').attr('class', 'hd-debug').attr('x', MARGIN).attr('y', MARGIN)
      .attr('width', W - 2 * MARGIN).attr('height', H - 2 * MARGIN).attr('fill', 'none').attr('stroke', '#0aa').attr('stroke-dasharray', '2 4');

    // on-screen preview: centre the sheet and shrink it to fit narrow windows
    if (!SHOT) {
      document.documentElement.classList.add('preview');
      const fit = () => { sheet.style.zoom = Math.min(1, (global.innerWidth - 32) / W); };
      fit(); global.addEventListener('resize', fit);
    }
    const crop = params.get('crop');
    if (SHOT && crop) {
      const [cx, cy] = crop.split(',').map(Number);
      document.body.style.overflow = 'hidden';
      sheet.style.marginLeft = `${-cx}px`; sheet.style.marginTop = `${-cy}px`;
    }
  }

  async function page(cfg, drawFn) {
    if (typeof cfg === 'function') { drawFn = cfg; cfg = {}; }
    try {
      if (typeof d3 === 'undefined' || typeof rough === 'undefined') throw new Error('d3 or rough.js failed to load (check network / CDN)');
      await Promise.all([`14px 'Architects Daughter'`, `14px 'Patrick Hand SC'`].map((f) => document.fonts.load(f))).catch(() => {});
      await Promise.all(KATEX_FONTS.map((f) => document.fonts.load(f))).catch(() => {});
      await document.fonts.ready;
      if (cfg.seed != null) { _s = cfg.seed; _seed = (cfg.seed % 1000) + 7; }
      setupSheet(cfg);
      drawFn(HD);
      haloOverColor();
      checkLayout();
      report.rendered = true;
    } catch (e) {
      report.errors.push({ type: 'js-error', message: String(e && e.stack || e) });
      console.error(e);
    }
    writeReport();
    document.documentElement.setAttribute('data-rendered', report.rendered ? '1' : 'error');
  }

  const HD = {
    W, H, MARGIN, INK, GRAPHITE, PAPER, PENCILS, FONT, NARROW,
    page, panel, title, footer,
    rect, circle, ellipse, polygon, path, curve, line, polyline,
    text, math, stat, track, flag, car, gymnast, compass, measure, wrap: (s, w, o = {}) => wrap(o.upper === false ? s : String(s).toUpperCase(), w, { ...o, upper: false }),
    arrow, note, underline, loop, brace, axis, icon, units,
    color, rand, jitter,
    get root() { return root; }, get svg() { return svg; }, get defs() { return defs; }, get rc() { return rc; },
    get report() { return report; }
  };
  global.HD = HD;
})(window);
