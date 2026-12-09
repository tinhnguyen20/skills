# Worksheet format (`worksheet.js`)

`worksheet.js` is plain JavaScript defining `const WORKSHEET = { meta, sections }`. It is JavaScript rather than JSON so custom figures can be functions. The build runs it in Chrome; nothing in it reaches the student file except the drawn page.

## Contents
- [meta](#meta)
- [Sections and questions](#sections-and-questions)
- [Question types](#question-types)
- [Key fields: answers, partial credit, misconceptions](#key-fields)
- [Text and math](#text-and-math)
- [Figures](#figures)
- [Custom figures](#custom-figures)
- [Work space](#work-space)

## meta

| field | meaning |
|---|---|
| `title` (required) | worksheet title; `$…$` allowed |
| `subtitle` | one line under the title |
| `slug` | file and folder name, e.g. `fractions-number-line-g3`; derived from the title if missing |
| `grade` | `'K'`, `1`–`12` or `'college'`; picks the grade band (type size, spacing, work space, font) |
| `lang` | `'en'` (default), `'vi'`, `'es'`, …: page language, letters loaded for the font, and the words the page itself uses (Name, Date, Score, Answer:, …). English and Vietnamese are built in; for another language add `ui: {…}` (see `languages.md`). Also changes how `check` treats accent marks |
| `ui` | `{ name: 'Nombre', date: 'Fecha', … }` overrides single words; keys are listed at the top of `assets/render.js` (`UI.en`) |
| `subject`, `topic` | shown in the header ("Grade 3 · Math · Fractions"); write them in the worksheet's language |
| `difficulty` | `easy` · `on-level` · `challenge` · `mixed` (for the key; you write the questions to match) |
| `mode` | `electronic` (iPad HTML plus Pencil PDF; work boxes at 85%) or `print` (paper; full work boxes) |
| `minutes` | estimated time, shown in the header |
| `standards`, `objectives` | arrays, shown on the answer key |
| `directions` | short note in a box under the name line (student copy only) |
| `showPoints` | default `true`: points beside each question and a score box |

## Sections and questions

```js
sections: [
  { title: 'Part A · Place fractions', instructions: 'Use the number lines.', questions: [ … ] },
]
```

A worksheet without parts can use `questions: [ … ]` in place of `sections`.

A section can also carry `passage: '…'` (blank line = new paragraph) and `passageTitle`: a short text in a box under the section title, for reading questions. Keep it to what fits on a page with its questions (60–100 words for grades 3–5).

Questions are numbered automatically, and their ids are `q1, q2, …` unless you set `id`.

**Common fields:**
- `prompt` (text with math) and `type` (below).
- `points`: default 1, or the sum of the parts.
- `skill`: a short tag; the report groups results by skill.
- `difficulty`.
- `solution`: worked steps for the key. Always write it.
- `table`: a static data table shown above the answers, as `{ columns: [...], rows: [[...]] }`.
- `figure`: one figure, or an array of figures side by side.
- `work`: see [Work space](#work-space).

**Columns:** `columns: 2` or `3` on a question with `parts` sets them side by side. Use it for short calculations (short prompt, no figure).

**Multi-part questions** use `parts: [ {prompt, type, answer, points, solution, …}, … ]`. Parts are lettered a), b)… and each takes any type below. Put a shared figure or table on the question itself. Questions with parts and partial credit need a `rubric` on the question.

## Question types

| type | student does | answer (key) | graded by `check` |
|---|---|---|---|
| `choice` | taps or circles one option | `'B'` (letter), or the option text | automatically |
| `multi` | picks every option that applies | `['A','C']` | automatically, (right − wrong picks) / total right |
| `short` | types a number or word; `lines: n` gives a ruled answer box | number, or text | numbers automatically (fractions, mixed numbers, `$`, `%` and units are understood); words and `lines` answers are reviewed |
| `math` | types an expression or equation (`3n+2`, `y = 2x - 1`) | `'3n+2'` | automatically by algebraic equivalence; reviewed if it can't parse |
| `fill` | fills blanks inside a sentence or equation | array, one per `{{}}` | per blank |
| `match` | writes or picks a letter for each left item | `['B','C','A']` | per item |
| `table` | fills blank cells | cells written as `{answer: 6}` | per cell |
| `plot` | taps (iPad) or draws (paper) points on a figure | `{points: [[x,y],…]}`, `{line: [[x1,y1],[x2,y2]]}` or `{segment: …}`; on a number line `{points: [[0.75]]}` | automatically within `tol` |
| `label` | writes in boxes placed on a diagram | `labels: [{at: [x, y], answer}]` | per box |
| `work` | the answer *is* the work: draw, explain, show steps | `answer`: a model answer | reviewed against the rubric |

**Options for each type:**
- **`choice` and `multi`:**
  - `options` holds strings or `{text, figure}`. Pictures as options suit young children: `{ figure: {kind: 'pictures', …} }`.
  - `columns` overrides the layout. By default short options go in one row and long ones one per line.
- **`short` and `math`:**
  - `label` (default `'Answer:'`; `false` hides it), `unit` (shown after the box, e.g. `'cm'`), `width` (in em).
  - `numeric: true` gives the iPad number keypad. It is on by default when the answer is a number.
  - `accept`: other forms you'd take, e.g. `['3/4', '0.75']`. Numbers already match any equivalent form.
  - `tol`: allowed numeric error, e.g. `0.05` when a value is read off a graph. The default is exact.
  - `display`: how the answer appears in the key, e.g. `'$\\frac{3}{4}$'`.
  - `exact`: compare text only, with no numeric matching.
- **`fill`:** `text` holds the line or lines, using `{{}}` for each blank, e.g. `'$\\frac{3}{4} = $ {{}} $\\div 8$'` or `'$4 + 3 =$ {{}}'`. Optional `widths` (em per blank). The `answer` array may hold objects `{answer, accept, tol, display}`. Spacing and `\n` line breaks in `text` are kept.
- **`match`:** `left` and `right` lists. `answer[i]` is the letter (A, B, C…) of the right-hand item matching `left[i]`. Write the right column shuffled.
- **`table`:** `columns` (header row) and `rows`. A cell that is `{answer: 15}` becomes an input; any other cell is text.
- **`plot`:**
  - `figure` must be a `numberLine`, `coordPlane`, `graph` or `dotPlot`.
  - `plot: { mode: 'points' | 'line' | 'segment', max: n, snap: 0.25 }`.
  - `snap` defaults to the smallest tick on a number line and the grid step on a plane. `max` defaults to the number of answer points (2 for line and segment).
  - `tol` defaults to half the snap.
  - `hint` overrides the line under the figure ("Mark your point on the number line.").
- **`label`:** `labels: [{at: [x, y], answer, accept, width}]`. `at` is the box centre in the figure's own pixels. `bank: true` shows a word bank built from the answers plus `extra: [...]` distractors; `bank: [...]` gives the bank explicitly.
- **`work`:** `workPrompt` sets the text in the box (default "Show your work here."); the default size is large (`work: 'L'`).

## Key fields

- `answer` (above), plus `accept`, `tol` and `display` where useful.
- `solution`: worked steps. It appears in the key and in the parent report.
- `points`: default 1 (the sum of the parts for multi-part questions).
- `rubric`: `[{pts, desc}, …]`, criteria that **add up to `points`**.

  It is required when partial credit can't come from the boxes alone. That means a question worth more than 1 point with a work box and fewer boxes than points, or with a written answer (`lines`, `work`).

  Write criteria a grader can check: "Sets up $12 \\div 4$ (1)", "Correct answer \\$3 with units (1)". A criterion can take points off: `{pts: 0, desc: 'Take 1 point off for each wrong choice'}`.
- `misconceptions`: `[{answer, why, hint}]`.
  - `answer` is a wrong answer that a specific mistake produces: an option letter, or a value.
  - `why` names the mistake, for the parent.
  - `hint` is the nudge shown to the student; it must not give the answer away.

  Write one for every multiple-choice distractor and for the common wrong numbers.

The build fails when an answer is missing, a choice answer isn't one of the options, the blanks and answers don't match up, a plot answer lies outside the axes, a rubric doesn't add up, or a question that needs a rubric has none.

## Text and math

Any text field (prompts, options, cells, labels, captions) supports:
- `$…$` inline math and `$$…$$` display math, rendered with KaTeX. In a JS string, backslashes double: `'$\\frac{3}{4}$'`, `'$\\sqrt{x}$'`, `'$3 \\times 4$'`.
- `\\ce{…}` chemistry (mhchem): `'$\\ce{2H2 + O2 -> 2H2O}$'`.
- `\\$` for a dollar sign: `'4 notebooks cost \\$12.'` A bare `$` starts math.
- `**bold**`, `*italic*`, and `\n` for a line break.

Keep prompts short and concrete. Bold the one word that changes the question ("**not**", "**one**").

## Figures

`figure: { kind, …options }`. `width` and `height` are in px; most kinds pick a size for the grade band. The usable width is about 670 px, less inside parts. Several figures side by side: `figure: [ {…}, {…} ]`, each with an optional `caption`.

| kind | options |
|---|---|
| `numberLine` | `min`, `max`, `step` (tick spacing) or `denominator` (ticks at 1/d with fraction labels), `minor` (sub-ticks per step), `labels: 'all' \| 'ends' \| 'whole' \| 'none' \| [values] \| [{at, text}]`, `format: 'fraction' \| 'mixed' \| 'decimal' \| 'percent'`, `points: [{at, label, color, open}]`, `jumps: [{from, to, label}]` (hops for adding or subtracting), `arrows: false` |
| `coordPlane` | `xMin`, `xMax`, `yMin`, `yMax`, `step` or `xStep`/`yStep`, `labelEvery` (in axis units, for both axes; `xLabelEvery`/`yLabelEvery` for one; numbers that would collide are thinned automatically), `xLabel`, `yLabel`, `equal` (default true: square units), `functions: [{fn: x => 2*x + 1, domain, label, color, dashed}]`, `lines: [{through: [[x1,y1],[x2,y2]]}]`, `points: [{at: [x,y], label, pos: 'ne'\|'nw'\|'se'\|'sw', open}]`, `segments: [{from, to, label, dashed}]`, `polygons: [{points, fill}]`, `grid: false`. Quadrant I only when `xMin` and `yMin` are ≥ 0 |
| `graph` | data graph with axes on the edges and titles centred: the same options as `coordPlane` (default `equal: false`), plus `series: [{name, points: [[x,y],…], color, line: false, markers: false, dashed}]`, `title`. Use it for distance–time, temperature, growth |
| `barChart` | `data: [{label, value, color}]`, `yMax`, `yStep`, `xLabel`, `yLabel`, `title`, `showValues` (leave off when the question asks for the values) |
| `dotPlot` | `values: [...]`, `min`, `max`, `step`, `xLabel`, `mark: 'x'` |
| `fractionBar` | `parts`, `shaded` (a count or an index list), or `rows: [{parts, shaded, label, partLabels: true}]` for fraction strips |
| `fractionCircle` | `parts`, `shaded`, or `circles: [{parts, shaded, label}]`, `r` |
| `polygon` | `points: [[x,y],…]` in any units (scaled to fit), `sides: ['5 cm', null, …]` (side i joins point i to i+1), `angles: ['$60^\\circ$', …]`, `vertices: ['A','B','C']`, `right: [i]` (right-angle marks), `fill` |
| `angle` | `degrees`, `label`, `rotate`, `arc: false` |
| `pictures` | counting pictures for K–2: `groups: [{count, icon: 'apple'\|'star'\|'dot'\|'heart'\|'square'\|'triangle'\|'flower', color, crossed}]`, `ops: ['+']` between groups, `perRow` (default 5), `size` |
| `tenFrame` | `filled`, `frames`, `icon`, `color`, `cell` |
| `clock` | `hour`, `minute`; `hands: false` draws a blank face for "draw the hands" |
| `custom` | `width`, `height`, `draw(svg, d3, ctx)`: see below |

Colours: the shared palette lives in `ctx.colors` (`ink`, `accent`, `light`, `series[0..5]`, `key`). Use `color: '#2a6fdb'` on series, points and functions when two things must be told apart, and name each in a label, not only by colour.

Sheets are often printed in black and white. Several lines on one plot get different dash patterns and markers automatically. Elsewhere (custom figures, bar or fraction colours), tell things apart by label, shade, dash or shape, and never refer to a colour in a prompt.

## Custom figures

Use a custom figure for anything the library lacks: forces on a block, a circuit, a food web, a cell, a balance scale, a tape diagram, an area model.

```js
figure: { kind: 'custom', width: 420, height: 200, draw: (svg, d3, ctx) => {
  const g = svg.append('g');
  g.append('rect').attr('x', 160).attr('y', 80).attr('width', 100).attr('height', 60)
    .attr('fill', ctx.colors.light).attr('stroke', ctx.colors.ink).attr('stroke-width', 2);
  ctx.arrow(g, 260, 110, 360, 110, { color: ctx.colors.accent, width: 3 });   // also { curve: 30, dashed, both }
  ctx.label(g, 310, 95, '$F = 12$ N', { baseline: 'bottom' });               // anchor: start|middle|end, baseline: top|middle|bottom
  // return scales to make it a plot target: { x, y, dims: 2, area: {x0, x1, y0, y1} }
} }
```

How custom drawing works:
- Draw with d3 in the figure's pixel space; (0, 0) is the top-left.
- Put text on through `ctx.label`. It sets the type size for the grade, renders `$…$` math, and registers the label so the build can catch overlaps. Raw `<text>` smaller than the grade minimum fails the build.
- Also available: `ctx.fs` (figure font size), `ctx.w` and `ctx.h`, `ctx.frac(v, d)` (TeX for a fraction), `ctx.view` (`'student'` or `'key'`), and `d3` for scales and shapes.

Draw real things from real numbers, such as an actual circuit layout or correct angles. A diagram that's wrong teaches the wrong thing.

## Work space

`work` sets the dotted box under a question where the student shows work: pencil on paper or the PDF, finger or Apple Pencil in the HTML.

- **Sizes:** `'none'`, `'S'` (half the band default), `'M'` (the band default), `'L'` (1.6×), `'XL'` (2.2×), or a number in inches.
- **Defaults by type:** `M` for `short`, `math` and `fill`; `L` for `work`; none for choice, match, table, plot and label, where the answer already sits in the figure or options.
- **Grade:** the default grows for younger grades, and below grade 7 each band has a minimum size; smaller values are raised to it (`grade-bands.md`).
- **Mode:** `mode: 'print'` gives the full size; `electronic` gives 85%.
- **Label:** `workLabel` changes the text in the box.

Give multi-step problems `'L'`, and written algorithms (long division, multi-digit multiplication) at least `'M'`. Give one-step facts `'S'`, or `'none'` when nothing needs showing. Put one calculation in each box: separate calculations go in separate questions or `parts`.
