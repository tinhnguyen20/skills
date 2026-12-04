---
name: hand-drawn-report
description: Researches a question or topic and turns the findings into a one-page hand-drawn visual explainer, a dot-grid notebook page of d3.js charts rendered as fine-liner ink and coloured pencil, sized for an 8.5×11 in sheet and delivered as HTML plus a print-ready PDF. Use whenever someone wants a topic, question, sport, rule system, person's career, trend or "X explained" turned into a sketchnote, hand-drawn infographic, illustrated one-pager or printable data poster, even when they only say "make one of those hand-drawn explainer pages about…" or "put everything about X on one page I can print".
---

# Hand-drawn report

Turn a question into a **sketchnote explainer**: one US Letter page that looks hand-drawn with a fine-liner and coloured pencils on dot-grid paper. It has hand-lettered capitals, wobbly ink and pencil-stroke fills, with bold charts read top to bottom like a story. One large hero drawing, big headline numbers and handwritten notes with arrows carry the page, which is packed with real, sourced data. The reader should come away knowing how the thing works and what the numbers say. Underneath, d3 does the scales and geometry, and this skill's `HD` kit (rough.js) draws them by hand.

**Files** (relative to this skill's directory, `SKILL_DIR`):
- `scripts/tables.py`: research tables (step 2).
- `scripts/build.py`: render and check (steps 5–6).
- `references/chart-forms.md`, `kit-api.md`, `example-page.js`: read at step 4.

Run the scripts without reading them. `kit-api.md` covers everything the page code needs, so `assets/` never needs opening.

**Folders.** `WORK` holds the working files: the session scratchpad, else `mktemp -d`. It contains `research.md`, `page.js`, `tables/` and the previews. `OUT` is the folder the user named, else the current directory, and receives `OUT/<slug>.html` and `OUT/<slug>.pdf` (slug short and hyphenated, e.g. `darts-explained`).

## 1. Frame the question

Work out what the page must answer and for whom. When the answers would change the page, ask in one round (AskUserQuestion when available), 2–4 questions, each with a default:
- **Angle:** how it works / numbers and trends / a career / X vs Y / why it's happening.
- **Audience:** newcomer (explain the rules), fan (deep stats) or kid.
- **Scope:** period, region, league or level.
- **Must-haves:** facts, data or colours (team, brand) the user wants.

If the request settles these, go on. If you can't ask, pick defaults and list them as assumptions in the final message.

*Done when* the first line of `WORK/research.md` gives the big question, audience and scope.

## 2. Research

Search for facts and, above all, **datasets**.
- **Sources:** primary and authoritative ones: governing bodies, official stats, statistics agencies, research organisations, and data publishers such as OWID, Ember, IEA and Basketball-Reference. Use their latest release; read PDFs with `pypdf` in a scratch venv.
- **Freshness:** take today's date. Anything that changes (records, rankings, the current season) needs its latest figure and an "as of" date. If sources disagree, note both and use the better-sourced one.
- **Comparisons:** compared figures come from one publisher on one basis (DC or AC, calendar year or last 12 months), printed beside the chart ("GW added in 2025, DC · Ember").
- **Record keeping:** list every number in a `research.md` table: fact | value | unit | source (name + URL) | as of. Unverified figures stay off the page or are marked "≈".
- **Series:** charts need series (over time, rankings, distributions, breakdowns, levels). Gather at least 3 datasets of 5+ values, plus the rules or mechanics.

**Keep raw pages out of the conversation.** Printed page source is the biggest avoidable cost of a run.
- For tables, run `python3 SKILL_DIR/scripts/tables.py "<Wikipedia title or URL>" --dir WORK/tables`. It saves the page and its tables as CSV and prints an index.
- Then `--show N --cols A,B --grep X` prints just those rows, and `--find REGEX` prints the sentences stating a fact. If a site refuses the script, use WebFetch.
- Save anything else you download under `WORK`, parse it with code and print only the values you'll use; never `cat`/`sed` page sections.
- Run independent searches in parallel. Stop when every planned panel has its data.

**Draw an object only when it teaches**: when it carries data or labels, or shows how something works (a circuit with lap distance, a move shown pose by pose). A picture that only names the topic is cut. Prefer the kit's `hd.car`, `hd.gymnast` and `hd.compass` where they fit.

**Reference every real thing you draw** (circuit, court, vehicle, apparatus, movement):
- Find its real geometry: rulebook dimensions, a named example's outline or coordinates, technical-drawing proportions.
- Record the source and key numbers in `research.md`.
- Name the example on the page ("Silverstone") and draw from the numbers, not memory.

*Done when* every expected panel has sourced data and 3+ datasets have 5+ values.

## 3. Analyse

Compute what makes numbers meaningful:
- ratios, shares and growth rates
- per-person or per-game rates
- typical vs extreme
- one measure at different levels (beginner / amateur / pro)
- how many of one thing fit in another

Do the arithmetic in code and record it in `research.md`. Then write 4–7 **findings**, each a sentence built on a surprising or clarifying number ("A pro needs 15 darts to finish a leg; an amateur needs 30–35"). Choose the big idea (title and subtitle) and the hero.

*Done when* `research.md` ends with the big idea, the hero and numbered findings traceable to table rows.

## 4. Storyboard

Run `cat SKILL_DIR/references/{chart-forms.md,kit-api.md,example-page.js}`. The example shows the mechanics; give each topic its own layout.

**Legibility beats completeness**: the page is read on a wall or in a child's hand, so keep the findings that matter and leave the rest in `research.md`. For each panel, plan its question, finding, data, chart form and box (`x, y, w, h` on the 816 × 1056 px page). Put the plan in a comment block at the top of `WORK/page.js`.

- **Bands:**
  - title y ≈ 25–100
  - headline strip ≈ 110–200: 3 big `hd.stat` numbers, the answer at a glance
  - panels ≈ 210–1005
  - footer ≈ 1015–1040
  - 36 px side margins, 16–30 px gaps
- **Story:** 3–4 large panels, top to bottom: what it is → how it works → the numbers → the surprise. Position and size carry the order, so titles need no numbers. At most 4 titled panels, hero included. Give each question its own `hd.panel` rather than sub-headings inside one.
- **Hero:** the largest visual (25–35% of the sheet), the one that explains most: the mechanism, or the subject's own place with data on it.
- **Size follows content:** the explanation that answers the question gets the most room. A record or history chart making one point gets at most 15% of the page (one timeline strip with a key beats a row per team). Marks that must be recognised are ≥40 px. Cut a panel before shrinking text.
- **Forms:** at least two forms beyond bars, and one metaphor chart (staircase, iceberg, nesting, ladder, track, fan…) echoing the subject. Explain through data: rules as charts, levels compared, familiar scale anchors, records called out.
- **Parallel kinds get a diagram:** two or more kinds of something (championships, scoring formats, race types) are drawn side by side, from what feeds each one to who wins. A sentence is not enough.
- **Pictures over words:** if a symbol can say it, draw it and drop the sentence (a compass, not "north is to the right").
- **Words:** about 150 outside axes and footer. Each panel has a short title and 1–2 handwritten notes with arrows saying what to notice ("bust: back to previous score"), short, specific and a little playful. Captions state the fact and stop, with no tails or glosses that restate a label. Write in the third person ("a driver scores 25"), even when the request names who it's for; that only sets the reading level.
- **Labels on the data:** values at bar ends, names beside lines, no legend boxes. Label every colour and abbreviation on the mark or in a key beside it. Centre stacked items (a name, its flag, the figures under it) as one block, using `hd.measure`. Nothing runs through words: end or blank a line where a note sits.
- **Flags:** only on pages comparing countries, with `hd.flag` beside each country name. People and teams get no flags. Show a place's country (circuit, venue, host city) as a flag right after the place name: "Silverstone" + `hd.flag(…, 'GB', …)`.
- **Colour:** 2–4 pencil colours plus ink, from the subject, each with one meaning everywhere (`const C = { pro: 'red', amateur: 'sky' }`). Each category gets a clearly different hue, never shades of one.
- **Lettering:** title 34 px; headline numbers 44–56; panel titles 20; chart values 18–24; labels, notes and ticks 14–16 (14 is the floor); footer 10. Use one weight: emphasise with size and colour, never bold. Panels have no frames.
- **Pencil:** `pencil` texture by default, `light` for backgrounds and secondary areas, denser hatching (smaller `hachureGap`) for higher values, `marker` sparingly.
- **Honest numbers:** bars start at zero unless marked; log scales are labelled; estimates carry "≈". The footer names publishers and the as-of date in ≤2 lines (~200 characters).

*Done when* every panel has all five parts, the boxes tile without overlapping, and no unplanned hole exceeds ~1.5 in.

## 5. Build

Write `WORK/page.js`:
1. `const DATA = {...}`: every number drawn, from `research.md`, each with a short source comment.
2. `HD.page({ seed }, (hd) => {...})`: title, hero, panels, notes, arrows and `hd.footer('Sources: … · as of Mon YYYY')`.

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

Fix `text-too-small` and `too-many-words` by cutting content or giving it room. Read every warning: `empty-area` means grow a neighbour; `panel-spill` is often a real collision.

**Then look.** Once the build exits 0, read `WORK/preview.png` (1×, cheap) and check:
- Each panel's point is clear in seconds. The eye lands on the hero first, and colours keep their meanings.
- Every number matches `research.md`.
- Labels are clear of lines, bars and icons; the report only checks text against text.
- The sheet is full but breathes: no gap over ~1.5 in, no crammed corner. Charts fill their boxes, with slack going to bigger marks and type.
- At this size the title, headline numbers, chart values and flags still read.
- Drawings of real things match their references closely enough that a fan would recognise them unlabelled.
- Everything looks hand-drawn. A crisp digital line means something bypassed `HD`.

**Final round.** Rebuild with `--zoom` and read the four 2× quarter close-ups (`preview.q1.png` to `q4`) once, to catch small collisions and clipped text.

*Done when* the build exits 0 and the previews pass every check.

## 7. Deliver

Reply briefly with:
- the title and the 4–7 findings, so the user has the answer before opening the page
- the main sources and any step-1 assumptions
- both file paths, noting that the PDF prints on Letter at actual size and the HTML opens in any browser (it loads d3, rough.js and fonts from CDNs)
