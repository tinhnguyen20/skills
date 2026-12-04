---
name: hand-drawn-report
description: Researches a question or topic and turns the findings into a one-page hand-drawn visual explainer, a dot-grid notebook page of d3.js charts rendered as fine-liner ink and coloured pencil, sized for an 8.5×11 in sheet and delivered as HTML plus a print-ready PDF. Use whenever someone wants a topic, question, sport, rule system, person's career, trend or "X explained" turned into a sketchnote, hand-drawn infographic, illustrated one-pager or printable data poster, even when they only say "make one of those hand-drawn explainer pages about…" or "put everything about X on one page I can print".
---

# Hand-drawn report

Turn a question into a **sketchnote explainer**: one US Letter page that looks hand-drawn with a fine-liner and coloured pencils on dot-grid paper. It has hand-lettered capitals, wobbly ink and pencil-stroke fills, with bold charts read top to bottom like a story. One large hero drawing and handwritten notes with arrows carry the page, built on real, sourced data. How full it is, and how it opens, are the user's choice (step 1). The reader should come away knowing how the thing works and what the numbers say. Underneath, d3 does the scales and geometry, and this skill's `HD` kit (rough.js) draws them by hand.

**Files** (relative to this skill's directory, `SKILL_DIR`):
- `references/research.md`: how to gather and record the facts (step 2).
- `scripts/tables.py`: research tables (step 2).
- `scripts/trace.py`: cuts the subject out of a reference photo and turns it into shapes the kit redraws (steps 2 and 5; OpenCV, run with `uv run`).
- `scripts/build.py`: render and check (steps 5–6).
- `references/chart-forms.md`, `kit-api.md`, `example-page.js`: read at step 4.

Run the scripts without reading them. `kit-api.md` covers everything the page code needs, so `assets/` never needs opening.

**Folders.** `WORK` holds the working files: the session scratchpad, else `mktemp -d`. It contains `research.md`, `page.js`, `tables/` and the previews. `OUT` is the folder the user named, else the current directory, and receives `OUT/<slug>.html` and `OUT/<slug>.pdf` (slug short and hyphenated, e.g. `darts-explained`).

## 1. Frame the question

Work out what the page must answer, for whom, and how it should look. Ask in one round (AskUserQuestion when available), 2–4 questions, each with a default.

**Always ask the two style questions and the photo question**, unless the request already answers them:
- **Density:** "Should the page be dense with diagrams?"
  - *Dense* (default): several panels of charts and diagrams, a reference sheet to study.
  - *Light*: a poster to take in at a glance, with an illustration, a few large charts and open space.
- **Opening:** "How should the page catch the eye?" (a preference to lean on, not a strict rule)
  - *The main drawing or chart* (default).
  - *An illustrated scene* of the subject.
  - *Big headline numbers*.
- **Reference photo:** "Is there a photo to draw from? Paste a link."
  - *No photo* (default): the page uses charts and diagrams only.
  - *I'll paste a link* (or a file path), typed as the answer.

Add these only when the answers would change the page:
- **Angle:** how it works / numbers and trends / a career / X vs Y / why it's happening.
- **Audience:** newcomer (explain the rules), fan (deep stats) or kid.
- **Scope:** period, region, league or level.
- **Must-haves:** facts, data or colours (team, brand) the user wants.

If you can't ask, pick defaults and list them as assumptions in the final message. Record the density and opening on the first line of `research.md`; step 4 depends on them.

*Done when* the first line of `WORK/research.md` gives the big question, audience, scope, density and opening.

## 2. Research

Run `cat SKILL_DIR/references/research.md` and follow it, recording into `WORK/research.md` below the framing line.

**Draw an object only when it teaches**: when it carries data or labels, or shows how something works (a circuit with lap distance, a move shown pose by pose). A picture that only names the topic is cut. Prefer the kit's `hd.car`, `hd.gymnast` and `hd.compass` where they fit. Name the real example on the page ("Silverstone") and draw from its recorded numbers, not memory.

**Pictures come only from the user's photo.** When the user gives a link or file, use it:
- Download it to `WORK/refs/`, view it, and trace it with `scripts/trace.py` as the hero or opening picture unless they say otherwise. Keep it even if it is hard to trace (crowds, small size): crop and adjust the settings.
- Credit its publisher on the page. If it is not openly licensed, say once in the final message that the tracing is for personal use and needs the owner's permission to share or sell. If the photo's date or event differs from the page's topic, say so in the caption.
- If the link fails or is not an image, say so in the final message and build the page without a picture.

**With no photo, don't look for one** and don't draw a scene or person from imagination: no image search, no traced illustration. The hero is a chart or diagram, even if the user asked for an illustrated scene (say that a photo is needed for one). The kit's `hd.icon`, `hd.flag`, `hd.car`, `hd.gymnast` and `hd.compass` are still fine.

*Done when* `WORK/research.md` has sourced data for every expected panel and 3+ datasets of 5+ values (light: 1–2).

## 3. Analyse

Compute what makes numbers meaningful:
- ratios, shares and growth rates
- per-person or per-game rates
- typical vs extreme
- one measure at different levels (beginner / amateur / pro)
- how many of one thing fit in another

When shares, payouts or scores are unequal, find the rule that makes them unequal. Research each component, who gets it and why, record it, and show it on the page: a bonus total without its reasons leaves the reader's main question open.

Do the arithmetic in code and record it in `research.md`. Then write 4–7 **findings**, each a sentence built on a surprising or clarifying number ("A pro needs 15 darts to finish a leg; an amateur needs 30–35"). Choose the big idea (title and subtitle) and the hero.

*Done when* `research.md` ends with the big idea, the hero and numbered findings traceable to table rows.

## 4. Storyboard

Run `cat SKILL_DIR/references/{chart-forms.md,kit-api.md,example-page.js}`. The example shows the mechanics; give each topic its own layout.

**Legibility beats completeness**: the page is read on a wall or in a child's hand, so keep the findings that matter and leave the rest in `research.md`. For each panel, plan its question, finding, data, chart form and box (`x, y, w, h` on the 816 × 1056 px page). Put the plan in a comment block at the top of `WORK/page.js`.

- **Bands:**
  - title y ≈ 25–100
  - opening ≈ 110 down, led by what the user chose in step 1: the hero drawing or chart, or an illustrated scene across the page width. Big numbers are optional either way: use one to three `hd.stat` numbers where they help the reader, and don't add a row of them out of habit.
  - panels fill the rest, to ≈ 1005
  - footer ≈ 1015–1040
  - 36 px side margins, 16–30 px gaps
- **Story:** 3–4 large panels, top to bottom: what it is → how it works → the numbers → the surprise. Position and size carry the order, so titles need no numbers. At most 4 titled panels, hero included. Give each question its own `hd.panel` rather than sub-headings inside one.
- **Hero:** the largest visual (25–35% of the sheet), the one that explains most: the mechanism, or the subject's own place with data on it.
- **Size follows content:** the explanation that answers the question gets the most room. A record or history chart making one point gets at most 15% of the page (one timeline strip with a key beats a row per team). Marks that must be recognised are ≥40 px. Cut a panel before shrinking text.
- **Forms:** at least two forms beyond bars, and one metaphor chart (staircase, iceberg, nesting, ladder, track, fan…) echoing the subject. Explain through data: rules as charts, levels compared, familiar scale anchors, records called out.
- **Parallel kinds get a diagram:** two or more kinds of something (championships, scoring formats, race types) are drawn side by side, from what feeds each one to who wins. A sentence is not enough.
- **Comparisons get a side-by-side panel (required):** when the request compares two or more things (old vs new, X vs Y, before and after), one titled panel, the hero or directly under the headline strip, sets them in columns under their own names. Rows follow the same aspects in the same order (the rules, how money or points flow, who gains, what happens when a rule is broken), so each difference reads straight across. Draw it as diagrams and marks, not two bullet lists. Research every cell for every side; where no reliable figure exists, say so in that cell and keep the row. Trend and ranking charts support this panel and do not replace it. It counts toward the 4 titled panels.
- **Formulas:** every equation is drawn with `hd.math` (LaTeX-style source, see `kit-api.md`), never typed as an `hd.text` string. Multiplication is `\times`, never a dot; a division is a `\frac` where there is height for it, else `\div`. Keep size 20 or more, and define each symbol beside the formula. A symbol looks the same everywhere it appears: set the symbol key, axis titles and labels that name it with `hd.math` too (`C_L \text{ lift coefficient}`), never as plain text ("CL").
- **Pictures over words:** if a symbol can say it, draw it and drop the sentence (a compass, not "north is to the right").
- **Light style** (when chosen, these override the counts, sizes and forms elsewhere in this step and the "full" checks in step 6):
  - 2–3 blocks, about 80 words outside axes and footer. A short label can replace a panel title.
  - One illustration of the subject, up to a third of the sheet. It may set the scene without carrying data.
  - One or two large charts that show every item (each match, team or race as its own mark) beat several summaries.
  - Explain with small icons, flags and short callouts placed on the data, not sentences or boxed text.
  - Leave open space around blocks; do not add a panel to fill it.
- **Words** (dense style)**:** about 150 outside axes and footer. Each panel has a short title and 1–2 handwritten notes with arrows saying what to notice ("bust: back to previous score"), short, specific and a little playful. Captions state the fact and stop, with no tails or glosses that restate a label. Write in the third person ("a driver scores 25"), even when the request names who it's for; that only sets the reading level.
- **Labels on the data:** values at bar ends, names beside lines. Label every colour and abbreviation on the mark or in a key beside it. A chart or bar with 3 or more categories (colours, segments, mark shapes) always has a legend: each swatch next to its name, in the order the marks appear, directly above or below them, with no frame. Colour names written in a sentence ("orange equal, yellow results") are not a legend. Centre stacked items (a name, its flag, the figures under it) as one block, using `hd.measure`. Nothing runs through words: end or blank a line where a note sits.
- **Give text room and centre it:** a note, legend or key that sits in open space goes in the middle of that space, horizontally and vertically, not against one neighbour. Work out the gap's edges from the boxes around it and centre on them (`anchor: 'middle'`). Keep at least 16 px between any text block and a chart, drawing or another block's text; a legend is one row, centred over its chart. If there is no room for that gap, shorten the words or shrink the chart.
- **Avoid wrapped text:** keep each label, caption, legend entry and note on one line by shortening the words, widening its box or moving it. A parenthesis never splits across lines: "(2019: none)" stays whole, on its own line if need be.
- **Clear labels on every graph:** a reader who sees one chart alone can tell what is plotted. Name the measure and its unit at each axis or in the line under the title; say what every colour, mark shape and reference line means, in a key large enough to read; define any score or ratio you computed, in plain words beside the chart ("1.00 = an equal share of each episode's confessionals"). Labels sit clear of lines, marks and axes.
- **Column headers match the cells, one to one:** every column has its own header, and the header defines what is printed under it in the same format and order. One value per column: split "26 / 142" into "BIPOC players" and "White players". Spell out group names rather than using initials ("B / W"). Never describe columns by position ("left", "right"). Define any counting unit in everyday words ("a returning player counts once per season played").
- **Decimals read cleanly:** never string numbers together with "·" or "/" ("27.2 · 7.3 · 7.3" reads as one run of dots). Give each its own sub-column under its own header (PTS, REB, AST), at 18 px or more. Show only the decimal places the comparison needs. The kit enlarges the decimal point in `hd.text` and `hd.math`.
- **Labels never run together:** neighbouring labels keep a clear gap (at least one letter's width). Where category names differ in length, place the columns from their measured widths (`hd.measure`) with equal space between them, not at equal steps.
- **Flags:** only on pages comparing countries, with `hd.flag` beside each country name. People and teams get no flags. Show a place's country (circuit, venue, host city) as a flag right after the place name: "Silverstone" + `hd.flag(…, 'GB', …)`.
- **Colour:** 2–4 pencil colours plus ink, from the subject, each with one meaning everywhere (`const C = { pro: 'red', amateur: 'sky' }`). Each category gets a clearly different hue, never shades of one.
- **Teams, countries and groups wear their own colour:** give each the colour readers already associate with it (team livery, national or flag colour, brand or party colour), recorded in research with the season or period it belongs to. `fill` takes any CSS colour. Use it on every mark for that group, in every panel. These identity colours do not count toward the 2–4 pencil colours, and category colours (types of money, eras) stay clearly apart from them. Where two groups share a colour, use each one's secondary colour for one of them; names stay printed beside the marks in ink, so nothing depends on colour alone. Pick a darker or lighter tone of the real colour if it would vanish into the paper. Groups with no recognised colour (genders, races, age bands) get neutral, distinct hues without stereotypes.
- **Lettering:** title 34 px; big numbers (if used) 44–56; panel titles 20; chart values 18–24; labels, notes and ticks 14–16 (14 is the floor); footer 10. Use one weight: emphasise with size and colour, never bold. Panels have no frames.
- **Text over colour stays readable:** the kit gives any label on a coloured or shaded shape a white border. Draw the shape before its text, and use `HD` shapes for fills (a raw d3 fill gets no border).
- **Pencil:** `pencil` texture by default, `light` for backgrounds and secondary areas, denser hatching (smaller `hachureGap`) for higher values, `marker` sparingly.
- **Honest numbers:** bars start at zero unless marked; log scales are labelled; estimates carry "≈"; compared figures print their publisher and basis beside the chart ("GW added in 2025, DC · Ember"). A ranking titled "top" or "most" lists its entries in order without skipping any; if you add others for comparison, set them apart under their own label, and state any size cutoff beside the chart. Any headline number's caption states its full period, including that of any comparison ("Jan–Oct 2026, up from 9.5% in Jan–Oct 2025"), and headlines side by side use one period where the data allow. A headline number that rests on a small sample, a wide uncertainty range or a disputed source prints that warning beside it ("52 wins; true score likely 0.54–0.99"), not only in the reply. The footer names publishers and the as-of date in ≤2 lines (~200 characters).

*Done when* every panel has all five parts and the boxes don't overlap (dense: they tile, with no unplanned hole over ~1.5 in).

## 5. Build

Write `WORK/page.js`:
1. `const DATA = {...}`: every number drawn, from `research.md`, each with a short source comment.
2. `HD.page({ seed }, (hd) => {...})`: title, hero, panels, notes, arrows and `hd.footer('Sources: … · as of Mon YYYY')`.

For each reference image:

```bash
uv run SKILL_DIR/scripts/trace.py WORK/refs/photo.jpg --out WORK/scene.js --name SCENE \
    --cutout WORK/cut.png    # then --rect / --keep / --drop, or --scene, as below
```

Without `uv`, `pip install opencv-python-headless numpy` in a venv under `WORK` and use its `python`.

**Traced pictures look drawn straight onto the page:** no background, no rectangle, no straight cut edge. The script never draws the background and breaks up and fades the edges. Don't add a frame, backdrop or fill behind the picture, and don't clip it to its box. Pick the mode from the photo, then check `cut.png` and adjust the boxes (fractions of the picture):
- **A person or object** (default): `--rect` around each subject leaves out neighbours and crowd; `--keep`, small boxes on parts that went missing (face, hair, cap, dark clothing, trophy), kept inside the subject; `--drop` removes leftovers.
- **A place** (`--scene`, in place of `--rect`): the sky is left out and the place kept. `--drop` removes sky or surroundings left behind; `--keep` restores pale roofs or walls taken as sky.
- `--fade` (default 0.045) widens the ragged edge; lower it if it eats something that matters, such as lettering near the frame.

Put the contents of `scene.js` above `HD.page` (by script, without reading it into the conversation) and draw it **softly**: each shape outlined in its own colour, never in ink, which makes faces look cracked.

```js
const s = Math.min(boxW / SCENE.w, boxH / SCENE.h);
SCENE.shapes.forEach(sh => hd.path(g,
  sh.rings.map(r => 'M' + r.map(([x, y]) => `${x * s},${y * s}`).join('L') + 'Z').join(''),
  { fill: sh.fill, wash: 0.9, stroke: sh.fill, strokeWidth: 0.5, roughness: 0.35, rough: { hachureGap: 1.7 } }));
```

Keep the photo's own colours. Compare the preview with the photo; if a face or the subject isn't recognisable, box it tighter or draw it larger.

Draw every mark through `HD`; use d3 only for math (scales, `d3.arc`, `d3.line`, `d3.stack`…).

```bash
python3 SKILL_DIR/scripts/build.py WORK/page.js --out OUT/<slug> --title "<Page title>" --png WORK/preview.png
```

This writes the HTML, the PDF and a 1× `preview.png`, then prints the layout report. It exits 1 while errors remain; use `--no-pdf` to iterate faster. It needs network access (d3, rough.js, fonts) and Chrome or Chromium (`CHROME=/path`).

## 6. Check and refine

Fix the biggest problem first with small edits to `page.js` (don't rewrite it), then rebuild. Most pages take 2–4 rounds.

**Report first.** The build enforces:
- at most 4 titled panels and 300 words
- text of 14 px or more
- a footer of 2 lines or fewer
- nothing off-page or overlapping
- valid positions

Fix `text-too-small` and `too-many-words` by cutting content or giving it room. Read every warning: `empty-area` means grow a neighbour (expected, and fine, in the light style); `panel-spill` is often a real collision.

**Then look.** Once the build exits 0, read `WORK/preview.png` (1×, cheap) and check:
- Each panel's point is clear in seconds. The eye lands on the hero first, and colours keep their meanings.
- Every number matches `research.md`.
- Read each table cell by cell: its column header alone says what the number is, and no number sits under a missing or shared header.
- Each chart, read on its own, says what is plotted, its unit, and what every colour, mark and reference line means.
- Labels are clear of lines, bars and icons; the report only checks text against text.
- Dense style: the sheet is full but breathes, with no gap over ~1.5 in, no crammed corner. Charts fill their boxes, with slack going to bigger marks and type.
- At this size the title, any headline numbers, chart values and flags still read.
- Traced images are recognisable beside their photos, credited, and blend into the page with no sky, box or straight cut edge. Drawings of real things match their references closely enough that a fan would recognise them unlabelled.
- Everything looks hand-drawn. A crisp digital line means something bypassed `HD`.

**Final round.** Rebuild with `--zoom` and read the four 2× quarter close-ups (`preview.q1.png` to `q4`) once, to catch small collisions and clipped text.

*Done when* the build exits 0 and the previews pass every check.

## 7. Deliver

Reply briefly with:
- the title and the 4–7 findings, so the user has the answer before opening the page
- the main sources, the style used and any step-1 assumptions
- both file paths, noting that the PDF prints on Letter at actual size and the HTML opens in any browser (it loads d3, rough.js and fonts from CDNs)
