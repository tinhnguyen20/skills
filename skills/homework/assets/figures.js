/* homework · figures.js — d3 figure library. Runs at build time only; the student file gets the drawn SVG.
 *
 * Every figure is   FIG[kind](svg, spec, ctx)   and may return scales so plot questions and the key can
 * place marks:  { x, y, dims: 1|2, area: {x0, x1, y0, y1}, y0 }.
 * ctx.label / ctx.arrow / ctx.colors are the shared helpers (also handed to custom figures).
 */
(function () {
  'use strict';
  const INK = '#1d2433', MUTED = '#5b6573', GRID = '#cdd3da', GRID2 = '#9aa3ae', KEY = '#d62828';
  const SERIES = ['#2a6fdb', '#e4572e', '#17a398', '#f3a712', '#8e5bd6', '#6c757d'];
  let uid = 0;

  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const rnd = (v) => Math.round(v * 1e9) / 1e9;
  const range = (a, b, s) => { const out = []; for (let v = a; v <= b + s * 1e-6; v += s) out.push(rnd(v)); return out; };

  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; }
  function fracTex(v, d, opts = {}) {
    let n = Math.round(v * d), den = d;
    if (n % den === 0) return String(n / den);
    if (opts.simplify) { const g = gcd(n, den); n /= g; den /= g; }
    if (opts.mixed && Math.abs(n) > den) {
      const w = Math.trunc(n / den), r = Math.abs(n % den);
      return `${w}\\tfrac{${r}}{${den}}`;
    }
    return `${n < 0 ? '-' : ''}\\tfrac{${Math.abs(n)}}{${den}}`;
  }
  function fmtNum(v, s) {
    if (s.format === 'fraction' || s.format === 'mixed') { const t = fracTex(v, s.denominator || 1, { simplify: s.simplify, mixed: s.format === 'mixed' }); return /^-?\d+$/.test(t) ? t.replace('-', '\u2212') : '$' + t + '$'; }
    if (s.format === 'percent') return `${rnd(v * 100)}%`;
    if (typeof s.format === 'function') return s.format(v);
    const r = rnd(v);
    return r < 0 ? '−' + Math.abs(r) : String(r);
  }

  /* ------------------------------------------------------------ shared helpers */
  function makeCtx(svg, spec, env) {
    const band = env.band;
    const ctx = {
      svg, w: +svg.attr('width'), h: +svg.attr('height'), band, view: env.view, q: env.q,
      fs: spec.fontSize || band.fig, labels: [], d3: window.d3,
      colors: { ink: INK, muted: MUTED, grid: GRID, grid2: GRID2, key: KEY, series: SERIES, accent: band.accent, light: band.accentLight },
    };
    ctx.label = (g, x, y, str, o = {}) => label(ctx, g, x, y, str, o);
    ctx.arrow = (g, x1, y1, x2, y2, o = {}) => arrow(ctx, g, x1, y1, x2, y2, o);
    ctx.math = (tex) => '$' + tex + '$';
    ctx.frac = fracTex;
    return ctx;
  }

  function anchorBox(x, y, w, h, o) {
    const a = o.anchor || 'middle', b = o.baseline || 'middle';
    const bx = a === 'start' ? x : a === 'end' ? x - w : x - w / 2;
    const by = b === 'top' ? y : b === 'bottom' ? y - h : y - h / 2;
    return [bx, by];
  }

  /** Text or KaTeX label. anchor: start|middle|end, baseline: top|middle|bottom. Registers its box for overlap checks. */
  function label(ctx, g, x, y, str, o = {}) {
    if (str === undefined || str === null || str === '') return null;
    str = String(str);
    const size = o.size || ctx.fs;
    const color = o.color || INK;
    let node, box;
    if (str.includes('$')) {
      const fo = g.append('foreignObject').attr('x', 0).attr('y', 0).attr('width', 600).attr('height', 200)
        .attr('class', 'hw-fo');
      const div = fo.append('xhtml:div').attr('class', 'hw-fo-inner')
        .style('font-size', size + 'px').style('color', color).style('font-weight', o.weight || null)
        .html(window.HW_RICH(str));
      const r = div.node().getBoundingClientRect();
      const w = Math.ceil(r.width) + 2, h = Math.ceil(r.height) + 1;
      const [bx, by] = anchorBox(x, y, w, h, o);
      fo.attr('x', bx).attr('y', by).attr('width', w).attr('height', h);
      if (o.halo) div.style('background', 'rgba(255,255,255,0.92)').style('border-radius', '3px');
      node = fo; box = { x: bx, y: by, w, h };
    } else {
      const t = g.append('text').attr('x', x).attr('y', y).text(str)
        .attr('font-size', size).attr('fill', color)
        .attr('text-anchor', ({ start: 'start', end: 'end' })[o.anchor] || 'middle')
        .attr('dominant-baseline', ({ top: 'hanging', bottom: 'alphabetic' })[o.baseline] || 'central');
      if (o.weight) t.attr('font-weight', o.weight);
      if (o.italic) t.attr('font-style', 'italic');
      if (o.halo) t.attr('stroke', '#fff').attr('stroke-width', 4).attr('paint-order', 'stroke').attr('stroke-linejoin', 'round');
      if (o.rotate) t.attr('transform', `rotate(${o.rotate},${x},${y})`);
      node = t;
      const bb = t.node().getBBox();
      box = { x: bb.x, y: bb.y, w: bb.width, h: bb.height };
      if (o.rotate) box = { x: x - bb.height / 2, y: y - bb.width / 2, w: bb.height, h: bb.width };
    }
    if (!o.noCheck) ctx.labels.push({ ...box, text: str });
    return node;
  }

  function arrow(ctx, g, x1, y1, x2, y2, o = {}) {
    const id = 'hwa' + (++uid);
    const color = o.color || INK, wdt = o.width || 2;
    const defs = ctx.svg.select('defs').empty() ? ctx.svg.insert('defs', ':first-child') : ctx.svg.select('defs');
    defs.append('marker').attr('id', id).attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5)
      .attr('markerWidth', 7).attr('markerHeight', 7).attr('orient', 'auto-start-reverse')
      .append('path').attr('d', 'M0,0 L10,5 L0,10 z').attr('fill', color);
    const p = g.append('path').attr('fill', 'none').attr('stroke', color).attr('stroke-width', wdt)
      .attr('stroke-linecap', 'round');
    if (o.curve) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - o.curve;
      p.attr('d', `M${x1},${y1} Q${mx},${my} ${x2},${y2}`);
    } else p.attr('d', `M${x1},${y1} L${x2},${y2}`);
    if (o.dashed) p.attr('stroke-dasharray', '6 5');
    p.attr('marker-end', `url(#${id})`);
    if (o.both) p.attr('marker-start', `url(#${id})`);
    return p;
  }

  function dot(g, x, y, o = {}) {
    return g.append('circle').attr('cx', x).attr('cy', y).attr('r', o.r || 6)
      .attr('fill', o.open ? '#fff' : (o.color || INK)).attr('stroke', o.color || INK).attr('stroke-width', 2.5);
  }

  /* ------------------------------------------------------------ number line */
  function numberLine(svg, s, ctx) {
    const { w, h, fs } = ctx;
    const min = s.min ?? 0, max = s.max ?? 10;
    const pad = s.pad ?? Math.max(24, fs * 1.4);
    const x = d3.scaleLinear([min, max], [pad, w - pad]);
    const y0 = s.lineY ?? (h - fs - 26);
    const g = svg.append('g');
    const step = s.step ?? (s.denominator ? 1 / s.denominator : niceStep(max - min, 10));
    const majors = range(min, max, step);
    const sub = s.minor || 0;
    const fmt = Object.assign({ format: s.denominator && s.format === undefined ? 'fraction' : s.format }, s);
    if (s.denominator && s.format === undefined) fmt.format = 'fraction';

    // line + arrows
    const ext = s.arrows === false ? 0 : 14;
    g.append('line').attr('x1', x(min) - ext).attr('x2', x(max) + ext).attr('y1', y0).attr('y2', y0)
      .attr('stroke', INK).attr('stroke-width', 2.5);
    if (s.arrows !== false) {
      for (const [xx, dir] of [[x(min) - ext - 2, -1], [x(max) + ext + 2, 1]])
        g.append('path').attr('d', `M${xx},${y0} l${-dir * 11},-6 v12 z`).attr('fill', INK);
    }
    // minor ticks
    if (sub > 1) {
      for (const v of range(min, max, step / sub))
        if (!majors.some((m) => near(m, v)))
          g.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', y0 - 6).attr('y2', y0 + 6).attr('stroke', INK).attr('stroke-width', 1.5);
    }
    // major ticks + labels
    let labelled;
    if (Array.isArray(s.labels)) labelled = s.labels;
    else if (s.labels === 'none') labelled = [];
    else if (s.labels === 'ends') labelled = [min, max];
    else if (s.labels === 'whole') labelled = majors.filter((v) => near(v, Math.round(v)));
    else labelled = majors;
    for (const v of majors)
      g.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', y0 - 11).attr('y2', y0 + 11).attr('stroke', INK).attr('stroke-width', 2);
    for (const item of labelled) {
      const at = typeof item === 'object' ? item.at : item;
      const txt = typeof item === 'object' ? item.text : fmtNum(at, fmt);
      label(ctx, g, x(at), y0 + 16, txt, { baseline: 'top' });
    }
    // jumps (hops) drawn above the line
    for (const j of s.jumps || []) {
      const x1 = x(j.from), x2 = x(j.to), hgt = j.height || Math.min(46, Math.abs(x2 - x1) * 0.45 + 12);
      arrow(ctx, g, x1, y0 - 6, x2, y0 - 6, { curve: hgt * 2, color: j.color || ctx.colors.accent, width: 2.5 });
      if (j.label !== undefined) label(ctx, g, (x1 + x2) / 2, y0 - 6 - hgt - 4, j.label, { baseline: 'bottom', color: j.color || ctx.colors.accent, size: fs * 0.9 });
    }
    for (const p of s.points || []) {
      dot(g, x(p.at), y0, { open: p.open, color: p.color, r: 7 });
      if (p.label !== undefined) label(ctx, g, x(p.at), y0 - 20, p.label, { baseline: 'bottom', color: p.color || INK });
    }
    return { x, dims: 1, y0, area: { x0: x(min), x1: x(max), y0: y0 - 26, y1: y0 + 26 }, min, max, snap: rnd(step / (sub > 1 ? sub : 1)) };
  }

  function niceStep(span, target) {
    const raw = span / target, p = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const m of [1, 2, 2.5, 5, 10]) if (raw <= m * p) return m * p;
    return 10 * p;
  }

  /* ------------------------------------------------------------ 2-D axes (coordinate plane + data graphs) */
  function axes2d(svg, s, ctx, style) {
    const { w, h, fs } = ctx;
    const xMin = s.xMin ?? (style === 'plane' ? -10 : 0), xMax = s.xMax ?? 10;
    const yMin = s.yMin ?? (style === 'plane' ? -10 : 0), yMax = s.yMax ?? 10;
    const xStep = s.xStep ?? s.step ?? niceStep(xMax - xMin, 10);
    const yStep = s.yStep ?? s.step ?? niceStep(yMax - yMin, 10);
    const span = Math.max((xMax - xMin) / xStep, (yMax - yMin) / yStep);
    let xLab = s.xLabelEvery ?? s.labelEvery ?? xStep * (span <= 12 ? 1 : span <= 24 ? 2 : 5);
    let yLab = s.yLabelEvery ?? s.labelEvery ?? yStep * (span <= 12 ? 1 : span <= 24 ? 2 : 5);
    const firstQuadrant = xMin >= 0 && yMin >= 0;
    const edgeAxes = style === 'chart' || firstQuadrant;
    const m = {
      l: edgeAxes ? fs * 2.6 + (s.yLabel ? fs * 1.6 : 0) : 14,
      r: Math.max(16, String(s.xFormat ? s.xFormat(xMax) : fmtNum(xMax, {})).length * (s.tickSize || fs * 0.9) * 0.33 + 2) + (style === 'plane' && s.xLabel ? fs * 1.2 : 0),
      t: (s.title ? fs * 1.8 : 12) + (style === 'plane' && s.yLabel && !edgeAxes ? fs * 1.2 : 0),
      b: edgeAxes ? fs * 1.8 + (s.xLabel ? fs * 1.6 : 0) : 14,
    };
    let ux = (w - m.l - m.r) / (xMax - xMin), uy = (h - m.t - m.b) / (yMax - yMin);
    if (s.equal ?? style === 'plane') ux = uy = Math.min(ux, uy);
    const pw = ux * (xMax - xMin), ph = uy * (yMax - yMin);
    const x0 = m.l + (w - m.l - m.r - pw) / 2, y0 = m.t;
    const x = d3.scaleLinear([xMin, xMax], [x0, x0 + pw]);
    const y = d3.scaleLinear([yMin, yMax], [y0 + ph, y0]);
    const g = svg.append('g');

    // Axis numbers that would collide are thinned (every 2nd, 5th, …), even when the spec asks for more.
    const size = s.tickSize || fs * 0.9;
    const thin = (every, unit, need) => every * ([1, 2, 4, 5, 10, 20, 50, 100].find((k) => every * k * unit >= need(every * k)) || 100);
    const widest = (min, max, format) => (every) => Math.max(...range(Math.ceil(min / every) * every, max, every).map((v) => String(format ? format(v) : fmtNum(v, {})).length), 1) * size * 0.65 + 6;
    xLab = thin(xLab, ux, widest(xMin, xMax, s.xFormat));
    yLab = thin(yLab, uy, () => size * 1.35);
    const first = (min, every) => Math.ceil(min / every - 1e-9) * every;

    if (s.title) label(ctx, g, x0 + pw / 2, 4, s.title, { baseline: 'top', weight: 700 });
    // grid
    if (s.grid !== false) {
      const gg = g.append('g');
      for (const v of range(xMin, xMax, xStep)) gg.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', y(yMin)).attr('y2', y(yMax)).attr('stroke', near(v % (xLab || 1), 0) ? GRID2 : GRID).attr('stroke-width', 1);
      for (const v of range(yMin, yMax, yStep)) gg.append('line').attr('y1', y(v)).attr('y2', y(v)).attr('x1', x(xMin)).attr('x2', x(xMax)).attr('stroke', near(v % (yLab || 1), 0) ? GRID2 : GRID).attr('stroke-width', 1);
    }
    // axes
    const ax = edgeAxes ? xMin : (xMin <= 0 && xMax >= 0 ? 0 : xMin);
    const ay = edgeAxes ? yMin : (yMin <= 0 && yMax >= 0 ? 0 : yMin);
    const axisStroke = { stroke: INK, 'stroke-width': 2 };
    const ln = (x1, y1, x2, y2) => { const l = g.append('line').attr('x1', x1).attr('y1', y1).attr('x2', x2).attr('y2', y2); for (const k in axisStroke) l.attr(k, axisStroke[k]); return l; };
    if (edgeAxes) {
      ln(x(xMin), y(ay), x(xMax), y(ay));
      ln(x(ax), y(yMin), x(ax), y(yMax));
    } else {
      arrow(ctx, g, x(xMin) - 8, y(ay), x(xMax) + 10, y(ay), { both: true, width: 2 });
      arrow(ctx, g, x(ax), y(yMin) + 8, x(ax), y(yMax) - 10, { both: true, width: 2 });
    }
    // tick labels
    const tfs = s.tickSize || fs * 0.9;
    const fmtX = (v) => s.xFormat ? s.xFormat(v) : fmtNum(v, {});
    const fmtY = (v) => s.yFormat ? s.yFormat(v) : fmtNum(v, {});
    for (const v of range(first(xMin, xLab), xMax, xLab)) {
      if (!edgeAxes && near(v, ax)) continue;
      g.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', y(ay) - 4).attr('y2', y(ay) + 4).attr('stroke', INK).attr('stroke-width', 1.5);
      label(ctx, g, x(v), y(ay) + 7, fmtX(v), { baseline: 'top', size: tfs, halo: !edgeAxes });
    }
    for (const v of range(first(yMin, yLab), yMax, yLab)) {
      if (!edgeAxes && near(v, ay)) continue;
      if (edgeAxes && near(v, yMin) && near(xMin, 0) && near(yMin, 0) && style === 'plane') continue;
      g.append('line').attr('y1', y(v)).attr('y2', y(v)).attr('x1', x(ax) - 4).attr('x2', x(ax) + 4).attr('stroke', INK).attr('stroke-width', 1.5);
      label(ctx, g, x(ax) - 8, y(v), fmtY(v), { anchor: 'end', size: tfs, halo: !edgeAxes });
    }
    if (!edgeAxes && ax === 0 && ay === 0 && ux * xLab >= tfs * 2.4 && uy * yLab >= tfs * 2.4) label(ctx, g, x(0) - 7, y(0) + 6, '0', { anchor: 'end', baseline: 'top', size: tfs, halo: true });
    // axis titles
    if (s.xLabel) {
      if (edgeAxes) label(ctx, g, x0 + pw / 2, y0 + ph + tfs + 16, s.xLabel, { baseline: 'top' });
      else label(ctx, g, x(xMax) + 14, y(ay) - 4, s.xLabel, { anchor: 'start', baseline: 'bottom', italic: true });
    }
    if (s.yLabel) {
      if (edgeAxes) label(ctx, g, fs * 0.9, y0 + ph / 2, s.yLabel, { rotate: -90 });
      else label(ctx, g, x(ax) + 8, y(yMax) - 12, s.yLabel, { anchor: 'start', baseline: 'bottom', italic: true });
    }

    // content
    const clipId = 'hwc' + (++uid);
    svg.append('defs').append('clipPath').attr('id', clipId).append('rect').attr('x', x0).attr('y', y0).attr('width', pw).attr('height', ph);
    const cg = g.append('g').attr('clip-path', `url(#${clipId})`);
    (s.polygons || []).forEach((p, i) => {
      cg.append('path').attr('d', d3.line()(p.points.map(([a, b]) => [x(a), y(b)])) + 'Z')
        .attr('fill', p.fill || ctx.colors.light).attr('fill-opacity', p.opacity ?? 0.5).attr('stroke', p.color || SERIES[i % 6]).attr('stroke-width', 2);
    });
    // Colour is lost on a black-and-white printer, so when several lines share a plot each also gets its own
    // dash pattern (and each data series its own marker), unless the spec sets `dashed` itself.
    const curves = [...(s.functions || []), ...(s.lines || []), ...(s.series || []).filter((sr) => sr.line !== false)];
    const autoDash = curves.length > 1 && !curves.some((c) => c.dashed !== undefined);
    let nth = 0;
    const dashFor = (c, fixed) => { const d = autoDash ? [null, '12 6', '3 5', '12 5 3 5'][nth++ % 4] : null; return c.dashed ? fixed : d; };
    (s.functions || []).forEach((f, i) => {
      const fn = typeof f.fn === 'function' ? f.fn : new Function('x', 'return (' + f.fn + ');');
      const [a, b] = f.domain || [xMin, xMax];
      const pts = d3.range(0, 401).map((k) => { const xv = a + (b - a) * k / 400; return [xv, fn(xv)]; });
      const line = d3.line().defined(([, yv]) => Number.isFinite(yv) && yv >= yMin - (yMax - yMin) && yv <= yMax + (yMax - yMin)).x(([xv]) => x(xv)).y(([, yv]) => y(yv));
      const col = f.color || SERIES[i % 6];
      const p = cg.append('path').attr('d', line(pts)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', f.width || 3);
      p.attr('stroke-dasharray', dashFor(f, '8 6'));
      if (f.label) {
        const vis = pts.filter(([xv, yv]) => yv >= yMin && yv <= yMax && xv >= xMin && xv <= xMax);
        const lp = f.labelAt !== undefined ? [f.labelAt, fn(f.labelAt)] : vis[Math.floor(vis.length * 0.85)] || vis[vis.length - 1];
        if (lp) label(ctx, g, x(lp[0]) + 8, y(lp[1]) - 8, f.label, { anchor: 'start', baseline: 'bottom', color: col, halo: true });
      }
    });
    (s.lines || []).forEach((l, i) => {
      const [[a1, b1], [a2, b2]] = l.through;
      const col = l.color || SERIES[i % 6];
      let p;
      if (near(a1, a2)) p = [[a1, yMin], [a1, yMax]];
      else { const k = (b2 - b1) / (a2 - a1); p = [[xMin, b1 + k * (xMin - a1)], [xMax, b1 + k * (xMax - a1)]]; }
      const e = cg.append('line').attr('x1', x(p[0][0])).attr('y1', y(p[0][1])).attr('x2', x(p[1][0])).attr('y2', y(p[1][1])).attr('stroke', col).attr('stroke-width', l.width || 3);
      e.attr('stroke-dasharray', dashFor(l, '8 6'));
    });
    (s.series || []).forEach((sr, i) => {
      const col = sr.color || SERIES[i % 6];
      const pts = sr.points.map(([a, b]) => [x(a), y(b)]);
      if (sr.line !== false) {
        const p = cg.append('path').attr('d', d3.line()(pts)).attr('fill', 'none').attr('stroke', col).attr('stroke-width', sr.width || 3).attr('stroke-linejoin', 'round');
        p.attr('stroke-dasharray', dashFor(sr, '8 6'));
      }
      if (sr.markers !== false) pts.forEach(([px, py]) => {
        const shape = [null, d3.symbolSquare, d3.symbolTriangle, d3.symbolDiamond][i % 4];
        if (!shape) dot(cg, px, py, { color: col, r: 4.5 });
        else cg.append('path').attr('transform', `translate(${px},${py})`).attr('d', d3.symbol(shape, 90)()).attr('fill', col);
      });
      if (sr.name) {
        const [lx, ly] = sr.labelAt ? [x(sr.labelAt[0]), y(sr.labelAt[1])] : pts[pts.length - 1];
        label(ctx, g, lx + 8, ly - 6, sr.name, { anchor: sr.labelAnchor || 'start', baseline: 'bottom', color: col, halo: true });
      }
    });
    (s.segments || []).forEach((sg, i) => {
      const col = sg.color || INK;
      const e = g.append('line').attr('x1', x(sg.from[0])).attr('y1', y(sg.from[1])).attr('x2', x(sg.to[0])).attr('y2', y(sg.to[1])).attr('stroke', col).attr('stroke-width', sg.width || 2.5);
      if (sg.dashed) e.attr('stroke-dasharray', '6 5');
      if (sg.label) label(ctx, g, (x(sg.from[0]) + x(sg.to[0])) / 2, (y(sg.from[1]) + y(sg.to[1])) / 2 - 10, sg.label, { color: col, halo: true });
    });
    (s.points || []).forEach((p) => {
      dot(g, x(p.at[0]), y(p.at[1]), { open: p.open, color: p.color, r: 5.5 });
      if (p.label) {
        const [dx, dy, an] = ({ ne: [8, -8, 'start'], nw: [-8, -8, 'end'], se: [8, 12, 'start'], sw: [-8, 12, 'end'] })[p.pos || 'ne'];
        label(ctx, g, x(p.at[0]) + dx, y(p.at[1]) + dy, p.label, { anchor: an, baseline: dy < 0 ? 'bottom' : 'top', color: p.color || INK, halo: true });
      }
    });
    return { x, y, dims: 2, area: { x0, x1: x0 + pw, y0, y1: y0 + ph }, xMin, xMax, yMin, yMax, snap: s.snap ?? Math.min(xStep, yStep) };
  }

  /* ------------------------------------------------------------ bar chart */
  function barChart(svg, s, ctx) {
    const { w, h, fs } = ctx;
    const data = s.data || [];
    const yMax = s.yMax ?? niceCeil(d3.max(data, (d) => d.value) * 1.1);
    const yStep = s.yStep ?? niceStep(yMax, 8);
    const m = { l: fs * 2.6 + (s.yLabel ? fs * 1.6 : 0), r: 12, t: s.title ? fs * 2 : 12, b: fs * 2 + (s.xLabel ? fs * 1.6 : 0) };
    const x = d3.scaleBand(data.map((d) => d.label), [m.l, w - m.r]).padding(0.3);
    const y = d3.scaleLinear([0, yMax], [h - m.b, m.t]);
    const g = svg.append('g');
    if (s.title) label(ctx, g, (m.l + w - m.r) / 2, 4, s.title, { baseline: 'top', weight: 700 });
    for (const v of range(0, yMax, yStep)) {
      g.append('line').attr('x1', m.l).attr('x2', w - m.r).attr('y1', y(v)).attr('y2', y(v)).attr('stroke', v === 0 ? INK : GRID2).attr('stroke-width', v === 0 ? 2 : 1);
      label(ctx, g, m.l - 8, y(v), fmtNum(v, {}), { anchor: 'end', size: fs * 0.9 });
    }
    g.append('line').attr('x1', m.l).attr('x2', m.l).attr('y1', y(0)).attr('y2', y(yMax)).attr('stroke', INK).attr('stroke-width', 2);
    data.forEach((d, i) => {
      const col = d.color || s.color || ctx.colors.accent;
      g.append('rect').attr('x', x(d.label)).attr('y', y(Math.max(0, d.value))).attr('width', x.bandwidth()).attr('height', Math.abs(y(0) - y(d.value)))
        .attr('fill', col).attr('fill-opacity', 0.85).attr('stroke', INK).attr('stroke-width', 1.5);
      label(ctx, g, x(d.label) + x.bandwidth() / 2, y(0) + 8, d.label, { baseline: 'top', size: fs * 0.95 });
      if (s.showValues) label(ctx, g, x(d.label) + x.bandwidth() / 2, y(d.value) - 6, fmtNum(d.value, {}), { baseline: 'bottom', size: fs * 0.95 });
    });
    if (s.yLabel) label(ctx, g, fs * 0.9, (m.t + h - m.b) / 2, s.yLabel, { rotate: -90 });
    if (s.xLabel) label(ctx, g, (m.l + w - m.r) / 2, h - fs * 0.9, s.xLabel, {});
    return { x, y, dims: 0 };
  }
  function niceCeil(v) { const st = niceStep(v, 5); return Math.ceil(v / st) * st; }

  /* ------------------------------------------------------------ dot plot (line plot) */
  function dotPlot(svg, s, ctx) {
    const { w, h, fs } = ctx;
    const min = s.min ?? d3.min(s.values), max = s.max ?? d3.max(s.values);
    const step = s.step ?? 1;
    const x = d3.scaleLinear([min, max], [fs * 2, w - fs * 2]);
    const base = h - fs * 2 - (s.xLabel ? fs * 1.6 : 0);
    const g = svg.append('g');
    g.append('line').attr('x1', x(min) - 10).attr('x2', x(max) + 10).attr('y1', base).attr('y2', base).attr('stroke', INK).attr('stroke-width', 2);
    for (const v of range(min, max, step)) {
      g.append('line').attr('x1', x(v)).attr('x2', x(v)).attr('y1', base - 5).attr('y2', base + 5).attr('stroke', INK).attr('stroke-width', 1.5);
      label(ctx, g, x(v), base + 9, fmtNum(v, s), { baseline: 'top', size: fs * 0.9 });
    }
    const counts = new Map();
    const r = s.r || Math.min(9, (x(min + step) - x(min)) * 0.32);
    for (const v of s.values) {
      const k = rnd(v), c = counts.get(k) || 0; counts.set(k, c + 1);
      const cy = base - 6 - r - c * (2 * r + 3);
      if (s.mark === 'x') {
        g.append('path').attr('d', `M${x(v) - r},${cy - r}L${x(v) + r},${cy + r}M${x(v) + r},${cy - r}L${x(v) - r},${cy + r}`).attr('stroke', ctx.colors.accent).attr('stroke-width', 2.5);
      } else g.append('circle').attr('cx', x(v)).attr('cy', cy).attr('r', r).attr('fill', ctx.colors.accent);
    }
    if (s.xLabel) label(ctx, g, (x(min) + x(max)) / 2, h - fs * 0.8, s.xLabel, {});
    if (s.title) label(ctx, g, w / 2, 4, s.title, { baseline: 'top', weight: 700 });
    return { x, dims: 1, y0: base, area: { x0: x(min), x1: x(max), y0: base - 20, y1: base + 20 }, min, max };
  }

  /* ------------------------------------------------------------ fraction models */
  function fractionBar(svg, s, ctx) {
    const { w, fs } = ctx;
    const rows = s.rows || [{ parts: s.parts, shaded: s.shaded, label: s.label }];
    const lw = rows.some((r) => r.label) ? (s.labelWidth || fs * 3.2) : 0;
    const rh = s.rowHeight || Math.max(36, fs * 2.1), gap = 10;
    const g = svg.append('g');
    rows.forEach((r, i) => {
      const y = 4 + i * (rh + gap), x0 = lw + 6, bw = w - x0 - 6, cw = bw / r.parts;
      const shaded = Array.isArray(r.shaded) ? r.shaded : d3.range(r.shaded || 0);
      for (let k = 0; k < r.parts; k++)
        g.append('rect').attr('x', x0 + k * cw).attr('y', y).attr('width', cw).attr('height', rh)
          .attr('fill', shaded.includes(k) ? (r.color || ctx.colors.accent) : '#fff').attr('fill-opacity', shaded.includes(k) ? 0.75 : 1)
          .attr('stroke', INK).attr('stroke-width', 2);
      if (r.label) label(ctx, g, lw, y + rh / 2, r.label, { anchor: 'end' });
      if (r.partLabels) for (let k = 0; k < r.parts; k++) label(ctx, g, x0 + (k + 0.5) * cw, y + rh / 2, r.partLabels === true ? `$\\tfrac{1}{${r.parts}}$` : r.partLabels[k], { size: fs * 0.85 });
    });
    return { dims: 0 };
  }

  function fractionCircle(svg, s, ctx) {
    const circles = s.circles || [{ parts: s.parts, shaded: s.shaded, label: s.label }];
    const { h, fs } = ctx;
    const r = s.r || (h - (circles.some((c) => c.label) ? fs * 2 : 0)) / 2 - 4;
    const g = svg.append('g');
    circles.forEach((c, i) => {
      const cx = 4 + r + i * (2 * r + (s.gap || 28)), cy = 4 + r;
      const shaded = Array.isArray(c.shaded) ? c.shaded : d3.range(c.shaded || 0);
      const arcs = d3.pie().sort(null).value(1)(d3.range(c.parts));
      arcs.forEach((a, k) => g.append('path').attr('transform', `translate(${cx},${cy})`).attr('d', d3.arc().innerRadius(0).outerRadius(r)(a))
        .attr('fill', shaded.includes(k) ? (c.color || ctx.colors.accent) : '#fff').attr('fill-opacity', shaded.includes(k) ? 0.75 : 1).attr('stroke', INK).attr('stroke-width', 2));
      if (c.parts === 1) g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', r).attr('fill', shaded.length ? (c.color || ctx.colors.accent) : '#fff').attr('fill-opacity', 0.75).attr('stroke', INK).attr('stroke-width', 2);
      if (c.label) label(ctx, g, cx, cy + r + 8, c.label, { baseline: 'top' });
    });
    return { dims: 0 };
  }

  /* ------------------------------------------------------------ geometry */
  function polygon(svg, s, ctx) {
    const { w, h, fs } = ctx;
    const pts = s.points;
    const padd = s.pad ?? fs * 2.6;
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const sx = (w - 2 * padd) / ((d3.max(xs) - d3.min(xs)) || 1), sy = (h - 2 * padd) / ((d3.max(ys) - d3.min(ys)) || 1);
    const k = Math.min(sx, sy);
    const ox = (w - k * (d3.max(xs) - d3.min(xs))) / 2, oy = (h - k * (d3.max(ys) - d3.min(ys))) / 2;
    const P = pts.map(([a, b]) => [ox + (a - d3.min(xs)) * k, h - oy - (b - d3.min(ys)) * k]);
    const g = svg.append('g');
    g.append('path').attr('d', d3.line()(P) + 'Z').attr('fill', s.fill || ctx.colors.light).attr('stroke', INK).attr('stroke-width', 2.5).attr('stroke-linejoin', 'round');
    const n = P.length;
    // centroid for outward direction
    const cx = d3.mean(P, (p) => p[0]), cy = d3.mean(P, (p) => p[1]);
    (s.right || []).forEach((i) => {
      const p = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n], sz = Math.max(12, fs * 0.8);
      const ua = unit(a[0] - p[0], a[1] - p[1]), ub = unit(b[0] - p[0], b[1] - p[1]);
      g.append('path').attr('d', `M${p[0] + ua[0] * sz},${p[1] + ua[1] * sz} L${p[0] + (ua[0] + ub[0]) * sz},${p[1] + (ua[1] + ub[1]) * sz} L${p[0] + ub[0] * sz},${p[1] + ub[1] * sz}`)
        .attr('fill', 'none').attr('stroke', INK).attr('stroke-width', 1.8);
    });
    (s.sides || []).forEach((t, i) => {
      if (t === null || t === undefined || t === '') return;
      const a = P[i], b = P[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
      if ((mx + nx - cx) ** 2 + (my + ny - cy) ** 2 < (mx - cx) ** 2 + (my - cy) ** 2) { nx = -nx; ny = -ny; }
      const off = fs * 0.9;
      label(ctx, g, mx + nx * off, my + ny * off, t, { anchor: Math.abs(nx) < 0.3 ? 'middle' : nx > 0 ? 'start' : 'end' });
    });
    (s.angles || []).forEach((t, i) => {
      if (!t) return;
      const p = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n];
      const ua = unit(a[0] - p[0], a[1] - p[1]), ub = unit(b[0] - p[0], b[1] - p[1]);
      const bis = unit(ua[0] + ub[0], ua[1] + ub[1]);
      const rr = fs * 1.4;
      const a0 = Math.atan2(ua[1], ua[0]), a1 = Math.atan2(ub[1], ub[0]);
      if (!(s.right || []).includes(i)) {
        let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        const pa = d3.path(); pa.arc(p[0], p[1], rr * 0.8, a0, a0 + d, d < 0);
        g.append('path').attr('d', pa.toString()).attr('fill', 'none').attr('stroke', INK).attr('stroke-width', 1.6);
      }
      label(ctx, g, p[0] + bis[0] * rr * 1.9, p[1] + bis[1] * rr * 1.9, t, { size: fs * 0.9 });
    });
    (s.vertices || []).forEach((t, i) => {
      if (!t) return;
      const p = P[i], d = unit(p[0] - cx, p[1] - cy);
      label(ctx, g, p[0] + d[0] * fs * 1.1, p[1] + d[1] * fs * 1.1, t, { weight: 700 });
    });
    return { dims: 0, points: P };
  }
  function unit(a, b) { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; }

  function angle(svg, s, ctx) {
    const { w, h, fs } = ctx;
    const deg = s.degrees, L = s.length || Math.min(w * 0.42, h * 0.8);
    const vx = s.vertexX ?? w / 2 - (deg > 90 ? -L * Math.cos(deg * Math.PI / 180) * 0.4 : L * 0.45), vy = h - fs * 1.2;
    const g = svg.append('g');
    const t = (-(s.rotate || 0)) * Math.PI / 180, t2 = t - deg * Math.PI / 180;
    const p1 = [vx + L * Math.cos(t), vy + L * Math.sin(t)], p2 = [vx + L * Math.cos(t2), vy + L * Math.sin(t2)];
    arrow(ctx, g, vx, vy, p1[0], p1[1], { width: 2.5 });
    arrow(ctx, g, vx, vy, p2[0], p2[1], { width: 2.5 });
    dot(g, vx, vy, { r: 4 });
    const pa = d3.path(); pa.arc(vx, vy, fs * 1.6, t, t2, true);
    if (s.arc !== false) g.append('path').attr('d', pa.toString()).attr('fill', 'none').attr('stroke', ctx.colors.accent).attr('stroke-width', 2.5);
    if (s.label) { const mid = (t + t2) / 2; label(ctx, g, vx + fs * 3 * Math.cos(mid), vy + fs * 3 * Math.sin(mid), s.label, {}); }
    return { dims: 0 };
  }

  /* ------------------------------------------------------------ early-grades pictures */
  function icon(g, kind, cx, cy, r, color) {
    const fill = color || '#e4572e';
    switch (kind) {
      case 'star': return g.append('path').attr('transform', `translate(${cx},${cy})`).attr('d', d3.symbol(d3.symbolStar, r * r * 1.6)()).attr('fill', color || '#f3a712').attr('stroke', INK).attr('stroke-width', 1.5);
      case 'square': return g.append('rect').attr('x', cx - r * 0.8).attr('y', cy - r * 0.8).attr('width', r * 1.6).attr('height', r * 1.6).attr('rx', 3).attr('fill', color || '#2a6fdb').attr('stroke', INK).attr('stroke-width', 1.5);
      case 'triangle': return g.append('path').attr('transform', `translate(${cx},${cy + r * 0.15})`).attr('d', d3.symbol(d3.symbolTriangle, r * r * 1.8)()).attr('fill', color || '#17a398').attr('stroke', INK).attr('stroke-width', 1.5);
      case 'heart': return g.append('path').attr('transform', `translate(${cx},${cy}) scale(${r / 10})`).attr('d', 'M0,9 C-12,0 -10,-10 -4.5,-10 C-1.5,-10 0,-7 0,-5.5 C0,-7 1.5,-10 4.5,-10 C10,-10 12,0 0,9 Z').attr('fill', color || '#e63946').attr('stroke', INK).attr('stroke-width', 1.2 * 10 / r);
      case 'apple': {
        const a = g.append('g').attr('transform', `translate(${cx},${cy}) scale(${r / 10})`);
        a.append('path').attr('d', 'M0,-5 C-4,-8 -10,-6 -10,1 C-10,7 -5,11 -2,10 C-1,9.5 1,9.5 2,10 C5,11 10,7 10,1 C10,-6 4,-8 0,-5 Z').attr('fill', color || '#e63946').attr('stroke', INK).attr('stroke-width', 1.2);
        a.append('path').attr('d', 'M0,-5 C0,-8 1,-10 2,-11').attr('stroke', '#6b4226').attr('stroke-width', 1.6).attr('fill', 'none');
        a.append('path').attr('d', 'M1.5,-8.5 C4,-11 7,-10 7.5,-9 C5,-7 3,-7.5 1.5,-8.5 Z').attr('fill', '#55a630').attr('stroke', INK).attr('stroke-width', 0.8);
        return a;
      }
      case 'flower': {
        const a = g.append('g').attr('transform', `translate(${cx},${cy})`);
        for (let k = 0; k < 5; k++) a.append('circle').attr('cx', Math.cos(k * 1.2566) * r * 0.5).attr('cy', Math.sin(k * 1.2566) * r * 0.5).attr('r', r * 0.45).attr('fill', color || '#ff8fab').attr('stroke', INK).attr('stroke-width', 1);
        a.append('circle').attr('r', r * 0.35).attr('fill', '#ffd60a').attr('stroke', INK).attr('stroke-width', 1);
        return a;
      }
      default: return g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', r * 0.85).attr('fill', fill).attr('stroke', INK).attr('stroke-width', 1.5);
    }
  }

  function pictures(svg, s, ctx) {
    const { h, fs } = ctx;
    const groups = s.groups || [{ count: s.count, icon: s.icon, color: s.color }];
    const r = s.size ? s.size / 2 : Math.min(18, (h - 8) / 4.5);
    const cell = r * 2.5, perRow = s.perRow || 5;
    const g = svg.append('g');
    let x = 4;
    groups.forEach((gr, i) => {
      if (i > 0) {
        const op = (s.ops && s.ops[i - 1]) || s.op || '+';
        label(ctx, g, x + fs * 0.9, h / 2, op, { size: fs * 1.6, weight: 700 });
        x += fs * 1.8;
      }
      const rows = Math.ceil(gr.count / perRow), cols = Math.min(perRow, gr.count);
      const top = (h - rows * cell) / 2;
      for (let k = 0; k < gr.count; k++) {
        const cx = x + (k % perRow) * cell + cell / 2, cy = top + Math.floor(k / perRow) * cell + cell / 2;
        icon(g, gr.icon || s.icon || 'dot', cx, cy, r, gr.color || s.color);
        if (gr.crossed && k >= gr.count - gr.crossed)
          g.append('path').attr('d', `M${cx - r},${cy - r}L${cx + r},${cy + r}M${cx + r},${cy - r}L${cx - r},${cy + r}`).attr('stroke', INK).attr('stroke-width', 3);
      }
      x += cols * cell + 6;
    });
    return { dims: 0, width: x };
  }

  function tenFrame(svg, s, ctx) {
    const frames = s.frames || Math.max(1, Math.ceil((s.filled || 0) / 10));
    const cell = s.cell || Math.min(52, (ctx.w - 8 - (frames - 1) * 16) / (5 * frames));
    const g = svg.append('g');
    let left = s.filled || 0;
    for (let f = 0; f < frames; f++) {
      const ox = 4 + f * (5 * cell + 16);
      for (let k = 0; k < 10; k++) {
        const cx = ox + (k % 5) * cell, cy = 4 + Math.floor(k / 5) * cell;
        g.append('rect').attr('x', cx).attr('y', cy).attr('width', cell).attr('height', cell).attr('fill', '#fff').attr('stroke', INK).attr('stroke-width', 2);
        if (left > 0) { icon(g, s.icon || 'dot', cx + cell / 2, cy + cell / 2, cell * 0.36, s.color || '#2a6fdb'); left--; }
      }
    }
    return { dims: 0 };
  }

  function clock(svg, s, ctx) {
    const { w, h, fs } = ctx;
    const r = Math.min(w, h) / 2 - 4, cx = w / 2, cy = h / 2;
    const g = svg.append('g');
    g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', r).attr('fill', '#fff').attr('stroke', INK).attr('stroke-width', 3);
    for (let k = 0; k < 60; k++) {
      const a = k * Math.PI / 30, l = k % 5 ? 4 : 9;
      g.append('line').attr('x1', cx + Math.sin(a) * (r - l)).attr('y1', cy - Math.cos(a) * (r - l)).attr('x2', cx + Math.sin(a) * r).attr('y2', cy - Math.cos(a) * r).attr('stroke', INK).attr('stroke-width', k % 5 ? 1 : 2);
    }
    if (s.numbers !== false) for (let k = 1; k <= 12; k++) { const a = k * Math.PI / 6; label(ctx, g, cx + Math.sin(a) * (r - fs * 1.1), cy - Math.cos(a) * (r - fs * 1.1), String(k), { size: Math.max(fs * 0.9, r / 6), noCheck: true }); }
    if (s.hour !== undefined && s.hands !== false) {
      const mins = s.minute || 0, ha = ((s.hour % 12) + mins / 60) * Math.PI / 6, ma = mins * Math.PI / 30;
      g.append('line').attr('x1', cx).attr('y1', cy).attr('x2', cx + Math.sin(ha) * r * 0.5).attr('y2', cy - Math.cos(ha) * r * 0.5).attr('stroke', INK).attr('stroke-width', 6).attr('stroke-linecap', 'round');
      g.append('line').attr('x1', cx).attr('y1', cy).attr('x2', cx + Math.sin(ma) * r * 0.78).attr('y2', cy - Math.cos(ma) * r * 0.78).attr('stroke', ctx.colors.accent).attr('stroke-width', 4).attr('stroke-linecap', 'round');
    }
    g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', 5).attr('fill', INK);
    return { dims: 0 };
  }

  function custom(svg, s, ctx) {
    if (typeof s.draw !== 'function') throw new Error('custom figure needs draw(svg, d3, ctx)');
    return s.draw(svg, d3, ctx) || { dims: 0 };
  }

  const DEFAULT_SIZE = {
    numberLine: (s, b, avail) => [avail, (s.jumps ? 120 : 64) + b.fig + (s.points && s.points.some((p) => p.label) ? 28 : 0)],
    coordPlane: (s, b) => [b.plane, b.plane],
    graph: (s, b, avail) => [Math.min(avail, 460), 300],
    barChart: (s, b, avail) => [Math.min(avail, 440), 260],
    dotPlot: (s, b, avail) => [Math.min(avail, 520), 170],
    fractionBar: (s, b, avail) => [Math.min(avail, 480), ((s.rows || [1]).length) * (Math.max(36, b.fig * 2.1) + 10) + 4],
    fractionCircle: (s, b) => { const n = (s.circles || [1]).length, r = s.r || 56; return [n * (2 * r + (s.gap || 28)) + 8, 2 * r + 8 + ((s.circles || [s]).some((c) => c.label) ? b.fig * 2 : 0)]; },
    polygon: () => [280, 210],
    angle: () => [260, 170],
    pictures: (s, b) => { const gs = s.groups || [{ count: s.count }]; const r = s.size ? s.size / 2 : 18, cell = r * 2.5, per = s.perRow || 5; const rows = Math.max(...gs.map((g) => Math.ceil(g.count / per))); return [gs.reduce((a, g) => a + Math.min(per, g.count) * cell + 6, 8) + (gs.length - 1) * b.fig * 1.8, Math.max(rows * cell + 8, 60)]; },
    tenFrame: (s) => { const f = s.frames || Math.max(1, Math.ceil((s.filled || 0) / 10)); const c = s.cell || 52; return [f * 5 * c + (f - 1) * 16 + 8, 2 * c + 8]; },
    clock: () => [190, 190],
    custom: (s) => [s.width || 300, s.height || 200],
  };

  window.HW_FIGURES = {
    kinds: { numberLine, coordPlane: (svg, s, ctx) => axes2d(svg, s, ctx, 'plane'), graph: (svg, s, ctx) => axes2d(svg, s, ctx, 'chart'), barChart, dotPlot, fractionBar, fractionCircle, polygon, angle, pictures, tenFrame, clock, custom },
    DEFAULT_SIZE, makeCtx, label, arrow, dot, fracTex, icon, KEY, INK,
  };
})();
