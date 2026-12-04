# HD kit API

`HD` is a global built on d3 v7 and rough.js; `build.py` puts it on the page, and your page file only calls it.

The page is one SVG measured in page pixels: 816 × 1056 (US Letter at 96 px/in, so 1 pt ≈ 1.33 px). Keep content inside `HD.MARGIN` (36 px). Use d3 for the data math (scales, `d3.arc`, `d3.line`, `d3.stack`, `d3.pie`, `d3.hierarchy`, `d3.format`…) and pass the geometry to `HD` calls, so every mark gets the ink-and-pencil look.

```js
const DATA = { /* every number on the page, with its source */ };
HD.page({ seed: 7 }, (hd) => {       // hd === HD; drawing starts once the fonts have loaded
  hd.title('Darts, explained', { sub: 'How 501 becomes zero in nine throws' });
  const p = hd.panel(40, 110, 360, 300, 'How a leg is won');   // draw into p in panel-local coordinates
  hd.footer('Sources: PDC stats 2026 · ...');
});
```

`HD.page` options:
- `seed`: rerolls every wobble.
- `paper`: `'dots'` (the default) or `'plain'`.
- `paperColor`.

## Page structure

**`hd.panel(x, y, w, h, title?, o?)`** returns a d3 `<g>` translated to `(x, y)`.
- `p.w` and `p.h` give the size; `p.top` is the first y below the title.
- Options: `titleSize` (20), `titleAnchor: 'middle'`, `underline: true`, `titleColor`.
- The build warns when content spills more than 6 px past the panel, or when two panels overlap.

**`hd.title(text, o?)`** is centred at y = 58 and underlined.
- Options: `x`, `y`, `size` (32), `anchor`, `sub`, `subSize`, `subWidth`, `underline: false`.
- With a subtitle, start content at y ≥ 110.

**`hd.footer(text, o?)`** writes one or two small lines at the bottom left. More than 2 lines is an error.
- Options: `size` (9), `anchor: 'end'`, `bottom`.

## Shapes

Every shape takes a parent (a panel, a `<g>` or `hd.root`) and returns the drawn node. Sizes are radii.

`hd.rect(g, x, y, w, h, o)` · `hd.circle(g, cx, cy, r, o)` · `hd.ellipse(g, cx, cy, rx, ry, o)` · `hd.polygon(g, [[x,y],…], o)` (closed) · `hd.path(g, d, o)` (any SVG path; feed it `d3.arc()(…)`, `d3.area()(…)`, `d3.line().curve(d3.curveStepAfter)(…)`) · `hd.curve(g, pts, o)` (smooth) · `hd.line(g, x1, y1, x2, y2, o)` · `hd.polyline(g, pts, o)` (open, never filled)

Options for every shape:
- `fill`: a pencil name or any CSS colour. Leave it out for an outline only.
- `texture`:
  - `'pencil'` (default): dense hatching with paper grain
  - `'light'`: sparse, for backgrounds and secondary areas
  - `'heavy'`: cross-hatch, for emphasis
  - `'zigzag'`, `'dots'`
  - `'marker'`: flat colour, used sparingly
- `wash`: opacity of the soft colour under the hatching (default 0.28; `false` turns it off). Raise it for a bolder fill.
- `angle`: hatching angle (default −41°).
- `stroke`: outline colour (default ink; `false` means none). `strokeWidth` (1.1).
- `roughness` (1): 0.3–0.6 for small or precise marks, 1.5–2 for loose doodles. `bowing`.
- `dash: true | [on, off]`: for projections, estimates and "not yet".
- `rough: {…}`: raw rough.js options. For example `{ hachureGap: 1.6, fillWeight: 0.8 }`; a smaller gap gives denser colour.

## Text

**`hd.text(g, x, y, str, o?)`** draws hand lettering, uppercased unless `upper: false`. Options:
- `size` (13)
- `anchor`: `'start' | 'middle' | 'end'`
- `valign`: `'baseline'` (default), `'top'`, `'middle'` or `'bottom'`
- `width`: wraps to that many px; `'\n'` breaks a line manually; `leading` (1.2)
- `color`, `spacing` (0.4)
- `narrow: true`: the condensed font, for tight ticks
- `rotate`: degrees; `tilt`: random wobble (±0.5° by default; `0` for axis labels)
- `halo: true | px`: a paper-coloured outline, to separate text from lines or gridlines. Text over a coloured or shaded shape gets a white border automatically (draw the shape first, then the text).

`bold` has no effect. Set text in ink, crimson, navy or forest; gold, yellow, orange and sky wash out at a distance.

**`hd.measure(str, o)`** returns the width in px. **`hd.wrap(str, width, o)`** returns the wrapped lines.

## Formulas

**`hd.math(g, x, y, tex, { size, anchor, color })`** typesets LaTeX with KaTeX, with letters and digits in the page's hand font and enlarged operators. `y` is the **top**; `size` defaults to 22. Returns `{ x, y, w, h }`: place what follows at `y + h + 16`.

```js
hd.math(p, p.w / 2, p.top + 8, [
  String.raw`L = \frac{1}{2} \times \rho \times v^2 \times S \times C_L`,
  String.raw`\text{glide ratio} = \text{distance} \div \text{height}`
], { anchor: 'middle', size: 22 });
```

- Write it with `String.raw`, so backslashes survive.
- Any KaTeX math works (`\frac`, `\sqrt`, `\sum`, `\int`, Greek…). `*` and `\cdot` are drawn as ×. Invalid source throws.
- An array stacks the lines with their first `=` (or `\approx`, `\le`…) aligned. Pass related formulas in one call.
- Letters keep their case. Put words in `\text{}`.
- No white border is added: keep formulas off coloured shapes.
- The layout report treats the whole formula as one block.

## Annotation

- **`hd.note(g, [x, y], str, { to: [x, y], width, size, bend, anchor, valign, arrowColor, dash })`**: a note with a curved arrow from its nearest edge to `to`. A negative `bend` curves the other way.
- **`hd.arrow(g, [x1, y1], [x2, y2], { bend, heads: 'end'|'both'|'none', color, strokeWidth, headSize, dash, gap, label, labelSize })`**: `label` sits at the top of the curve; the selection has `.apex`.
- **`hd.brace(g, x1, y1, x2, y2, { depth, flip })`**: a curly brace. Drawn left to right, its point faces up; drawn top to bottom, it faces right.
- **`hd.loop(g, cx, cy, rx, ry, { color })`**: a pen circle around the thing to notice.
- **`hd.underline(g, x1, x2, y, o)`**.

## Axes

**`hd.axis(g, scale, o)`** works with any d3 scale, band scales included. Options:
- `orient`: `'bottom'` (default), `'top'`, `'left'` or `'right'`
- `at`: y for horizontal axes, x for vertical ones
- `ticks`: a count or an array
- `format`
- `tickSize` (4; `0` hides ticks)
- `line: false`
- `grid: [from, to]`: graphite gridlines
- `label`, `size`, `narrow`

Two or three labelled ticks plus direct labels usually read best.

## Numbers, units, icons, flags

**`hd.stat(g, x, y, value, caption, { size, anchor, width, color, captionSize })`** draws a big number with a caption under it; `y` is the top. Returns `{ w, h }`, about 80 px tall at size 40.

**`hd.units(g, x, y, { n, cols, size, gap, fill, filled, shape, texture })`** draws `n` marks in rows of `cols` and returns `{ w, h }`.
- `filled`: how many get the fill, for "7 in 10".
- `fill` can be a function of the index.
- `shape`: `'circle'`, `'square'` or an icon name.

**`hd.icon(g, name, cx, cy, size = 16, o)`** draws a small doodle.
- Names: `person figure trophy medal star ball flag coin bag clock calendar check cross heart house bolt sun drop pin globe up down`.
- `o.fill` recolours it. `flag` takes `colors: [...]` for stripes; `coin` and `bag` take `symbol: '£'`.
- For anything else, doodle from primitives in a small `<g>` at roughness 0.4–0.6. A dart is a line plus a small polygon.

**`hd.track(g, [[x,y],…], { width, closed, segments: [{ share, color }] })`** draws a thick band along a path, for circuits, roads and rivers. Returns `{ at(t), normal(t), length }` with t from 0 to 1. Offset labels along `normal(t)` to keep them off the band.

**`hd.flag(g, code, x, y, w = 22)`** draws a simplified flag centred on `(x, y)`; use 22–30 px in chart rows.
- Codes: `AE AR AT AU BE BR BY CA CH CL CN CO DE DK EG ES FI FR GB GR HU ID IE IN IT JP KR MC MX NG NL NO NZ PK PL PT RO RU SA SE TH TR UA US VN ZA`.
- Aliases: `USA UK CHN IND GER JPN BRA ESP`.
- Any other code throws. For a missing country, draw its flag from `hd.rect` stripes.

## Colours

`hd.PENCILS`: `red crimson orange gold yellow lime green forest teal sky blue navy violet purple magenta pink brown tan gray black`. Also `hd.INK`, and `hd.GRAPHITE` for grids and secondary lines. Any CSS colour also works (team kits, brands).

## Referenced drawings

- **`hd.car(g, x, y, w, { color, helmet })`**: a Formula 1 car in side view, nose right. `(x, y)` is the ground under the rear; height ≈ 0.19 w. Wheelbase and tyres follow the 2026 rules.
- **`hd.gymnast(g, x, y, height, pose, { anchor, rotate, color, skin })`**: a jointed athlete facing right (Drillis & Contini proportions).
  - Poses: `stand salute hurdle handstand tuck pike layout land`, or angles `{ torso, thigh, shin, upper, fore }` in degrees clockwise from up.
  - `anchor`: `'feet'` (default), `'hands'` or `'hip'`. `rotate` turns the body for flips.
  - Returns `{ hip, head, hands, feet }`. Use a height of 90 px or more.
- **`hd.compass(g, x, y, r, { north })`**: `north` is in degrees clockwise from up.

## Layout report (printed by build.py)

- **Errors:**
  - `too-many-panels`, `off-page`, `text-too-small` (below 14 px; a lone number outside an axis below 16 px), `too-many-words` (over 300; `wordy` warns from 230), `footer-too-long`, `text-overlap` (gives both strings)
  - `shape-off-page`, `panel-off-page`
  - `js-error`: also raised for invalid positions (NaN), naming the call. Band and point scales accept only domain values.
- **Warnings:** `in-margin` (risks print trimming), `empty-area` (gives its position), `panel-spill`, `panel-overlap`.
- The check covers text against text only, so look for labels crossing bars, lines or icons on the preview.
- Open the page with `?debug` to outline panels and collisions.

## Patterns

- **Label inside or after a bar:** compare `hd.measure(label)` with the bar length, as in the example's log-scale bars.
- **Step chart:** `pts.push([x(i), y(d.before)], [x(i), y(d.after)])` per turn, then `hd.polyline(p, pts, { stroke: 'red', strokeWidth: 2 })`. Or draw each drop as a thin `hd.rect` coloured by its cause.
- **Arc or fan:** `d3.pie().value(d => d.share).startAngle(-Math.PI/2).endAngle(0)(rows).forEach((s, i) => hd.path(fan, d3.arc().innerRadius(80).outerRadius(150)(s), { fill: COLORS[i] }))`, where `fan` is a `<g>` translated to the centre.
- **Small multiples:** write the chart once as `(g, data, w, h)` and call it per panel with shared scales.
- **Intensity as density:** `rough: { hachureGap: scale(v) }` colours higher values more heavily, like pressing harder with a pencil.
