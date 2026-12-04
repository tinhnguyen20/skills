// Worked example, "Chess, explained": the kit's mechanics (panels, scales, notes, an
// object-as-chart hero, a metaphor chart). The layout is chess's own; give each topic its own.

// ---------- 1. Data: every number on the page, with its source ----------
const DATA = {
  // Knight moves from each square, computed, so no source is needed.
  knight: (() => {
    const jumps = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
    return d3.range(8).map((r) => d3.range(8).map((f) =>
      jumps.filter(([a, b]) => r + a >= 0 && r + a < 8 && f + b >= 0 && f + b < 8).length));
  })(),
  pieces: [ // conventional point values
    { name: 'Queen', value: 9, count: 1 },
    { name: 'Rook', value: 5, count: 2 },
    { name: 'Bishop', value: 3, count: 2 },
    { name: 'Knight', value: 3, count: 2 },
    { name: 'Pawn', value: 1, count: 8 }
  ],
  // perft: number of possible move sequences after n half-moves (chessprogramming.org)
  perft: [[1, 20], [2, 400], [3, 8902], [4, 197281], [5, 4865609], [6, 119060324]],
  // FIDE title rating floors, plus Carlsen's peak (FIDE, May 2014)
  ladder: [
    { label: 'Candidate master', r: 2200 },
    { label: 'FIDE master', r: 2300 },
    { label: 'International master', r: 2400 },
    { label: 'Grandmaster', r: 2500 },
    { label: 'Magnus Carlsen, 2014 peak', r: 2882, star: true }
  ],
  sources: 'Sources: chessprogramming.org · FIDE · Shannon (1950)'
};

// One meaning per colour, kept the same in every panel.
const C = { board: 'tan', hot: 'crimson', cool: 'gold', human: 'teal', machine: 'violet' };

HD.page({ seed: 11 }, (hd) => {
  hd.title('Chess, explained', { sub: '32 pieces, 64 squares, more games than there are atoms' });

  // ---------- 2. Headline numbers: optional, use where they help the reader ----------
  // If they add nothing, delete this block and let the hero start here.
  const keys = hd.panel(40, 112, 736, 120);
  [['20', 'opening moves', 'teal'], ['400', 'games after one move each', 'teal'], ['2882', "Carlsen's peak rating", 'crimson']]
    .forEach(([v, c, col], i) => hd.stat(keys, 122 + i * 245, 14, v, c, { size: 44, color: col, anchor: 'middle', width: 220 }));

  // ---------- 3. Hero: the board, coloured by how many moves a knight has ----------
  const hero = hd.panel(40, 240, 396, 420, 'Where a knight is strongest');
  const sq = 44, bx = 22, by = hero.top + 8;
  DATA.knight.forEach((row, r) => row.forEach((n, f) => {
    const x = bx + f * sq, y = by + (7 - r) * sq;
    hd.rect(hero, x, y, sq, sq, { fill: n >= 6 ? C.hot : n >= 4 ? 'orange' : C.cool, wash: n >= 6 ? 0.3 : 0.15, strokeWidth: 0.7, roughness: 0.5 });
    hd.text(hero, x + sq / 2, y + sq / 2, n, { size: 18, anchor: 'middle', valign: 'middle', halo: 3 });
  }));
  hd.rect(hero, bx, by, sq * 8, sq * 8, { strokeWidth: 2.2, roughness: 0.6 });
  hd.text(hero, bx + sq * 4, by + sq * 8 + 20, 'Moves available: 2 in a corner, 8 in the middle', { anchor: 'middle' });

  // ---------- 4. Piece values: unit chart ----------
  const pv = hd.panel(464, 240, 312, 200, 'What pieces are worth');
  DATA.pieces.forEach((p, i) => {
    const y = pv.top + 8 + i * 28;
    hd.text(pv, 0, y + 8, p.name, { valign: 'middle' });
    const u = hd.units(pv, 68, y, { n: p.value, cols: 9, size: 16, gap: 4, fill: C.human });
    hd.text(pv, 68 + u.w + 10, y + 8, p.value, { size: 18, valign: 'middle', color: C.human });
  });

  // ---------- 5. Rating ladder: a metaphor chart ----------
  const lad = hd.panel(464, 466, 312, 530, 'How good is good?');
  const ry = d3.scaleLinear().domain([2150, 2900]).range([lad.h - 8, lad.top + 18]);
  hd.line(lad, 50, ry(2150), 50, ry(2900), { strokeWidth: 2 });
  hd.line(lad, 96, ry(2150), 96, ry(2900), { strokeWidth: 2 });
  DATA.ladder.forEach((d) => {
    hd.rect(lad, 52, ry(d.r) - 5, 42, 10, { fill: d.star ? C.hot : C.human, roughness: 0.4 });
    hd.text(lad, 44, ry(d.r), d.r, { size: 18, anchor: 'end', valign: 'middle' });
    hd.text(lad, 108, ry(d.r), d.star ? 'Carlsen, 2014' : d.label, { valign: 'middle' });
  });
  hd.icon(lad, 'trophy', 250, ry(2882), 30);
  hd.brace(lad, 112, ry(2882) + 14, 112, ry(2500) - 14, { depth: 8, flip: true });
  hd.text(lad, 138, ry(2691), '382 points above grandmaster', { width: 140, valign: 'middle' });

  // ---------- 6. The explosion: log-scale bars ----------
  const ex = hd.panel(40, 678, 396, 320, 'Games explode (log scale)');
  const xs = d3.scaleLog().domain([10, 2e8]).range([30, ex.w - 6]);
  const ys = d3.scaleBand().domain(DATA.perft.map((d) => d[0])).range([ex.top + 6, ex.h]).padding(0.22);
  DATA.perft.forEach(([n, v]) => {
    hd.rect(ex, 30, ys(n), xs(v) - 30, ys.bandwidth(), { fill: n % 2 ? 'sky' : 'blue' });
    const label = d3.format(',')(v), size = 18;
    const inside = xs(v) - 30 > hd.measure(label, { size }) + 16;
    hd.text(ex, inside ? xs(v) - 6 : xs(v) + 8, ys(n) + ys.bandwidth() / 2, label, { size, anchor: inside ? 'end' : 'start', valign: 'middle', halo: inside ? 3 : 0 });
    hd.text(ex, 14, ys(n) + ys.bandwidth() / 2, n, { size: 18, anchor: 'middle', valign: 'middle' });
  });

  hd.footer(DATA.sources);
});
