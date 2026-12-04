# Chart forms for hand-drawn explainers

The best pages use *explanatory* charts, where the form itself teaches. Pick a form by the question the panel answers, then look for a version whose shape echoes the subject.

## Question → form

| the panel answers… | strong forms |
|---|---|
| **How does it work?** | the rule drawn as data: a staircase countdown, a zigzag state line (tennis deuce ↔ advantage), a bracket or flow, nested containers, an annotated diagram of the object |
| **How big? How many?** | a unit or pictogram chart (one mark = one thing); a big number beside a tiny bar for scale; a familiar object ("size of a pen cap") |
| **How does it compare?** | sorted bars labelled at the ends; a dot plot or lollipop; **small multiples by level** (beginner / amateur / pro); a slope chart (before → after) |
| **What share?** | a waffle (10 × 10); one stacked bar; a fan or arc shaped like the subject; a pie only for 2–3 parts |
| **How has it changed?** | a line or step line with turning points annotated; one bar per season (a career); a timeline drawn as a road or track; a calendar strip |
| **Typical vs extreme?** | a histogram with the tail called out ("longest ever: 37 deuces"); a strip plot with the record circled |
| **Where?** | the subject's own place as the axes (court, field, board, floor plan); a simplified schematic or tile map with pins |

Mix forms. Five bar charts read as a dashboard. A staircase, a bracket, a pictogram, a fan and a histogram read as an explainer.

## The hero: object-as-chart

The hero is one large visual (25–35% of the sheet): the subject's own object or place, drawn with `HD` shapes, **with data on it**. It anchors the page and sets the colours.

| subject | object | data on it |
|---|---|---|
| darts | a dartboard (`d3.arc` rings × 20) | the 9-dart path; where pros aim |
| tennis, basketball, football | the court or pitch | shot zones shaded; a fan over the playing area |
| chess, board games | the board | a mobility heat map; opening frequencies |
| economics, prices | a basket, receipt or coin stack | the cost breakdown as stacked items |
| energy, water | a battery, tank or glass | the fill level shows the share |
| a company | a product silhouette or a building | revenue segments as floors |
| health | a body outline | highlighted areas with numbers |
| a journey, history or career | a road, river, rail line or mountain profile | milestones as stations |
| countries | small flags, a tile grid map | values in tiles |

**People** are stick figures or silhouettes (`icon('person')`, `icon('figure')`) or a doodled pose. Let the object or place carry the weight: a Messi page's hero is a pitch with his goals, or a trophy cabinet.

**Ready drawings.** Prefer `hd.car`, `hd.gymnast` and `hd.compass`, which are built to proportion, but use them only where they carry labels or data, or show how something works.

**Show the motion.** For a move, shot or trick, draw its path:
- the apparatus or field, in side or top view
- a dashed trajectory
- small loops or poses where it flips or twists
- a short label ("2 flips, 3 twists")

**Real shapes.** Trace tracks, fields and vehicles from the reference coordinates in `research.md`, using `hd.path` or `hd.polygon` scaled to the box. A generic oval or a toy car reads as wrong. A vehicle needs its defining parts in true proportion; for an F1 car that means a long low nose, both wings, exposed wheels about the height of the bodywork, and the helmet and halo.

**How to build one.** Write `drawBoard(g, cx, cy, r)` from primitives at roughness 0.5–0.8, then overlay the data with fills, `loop`, notes and arrows. Get the geometry right first (proportions, sector order), because fans notice a wrong board or court before anything else.

## Metaphor charts (use at least one besides the hero)

- **Iceberg** (visible vs hidden): a wavy waterline (`hd.curve`) over a `light` iceberg polygon. The famous part sits above the line and the larger rest below, ideally as a column of bars, e.g. World Cup goals on top and club goals per season underneath.
- **Nesting dolls or containers** (hierarchies): nested rounded shapes labelled from the outside in (match > set > game > point), each with its count or rule.
- **Staircase race** (countdowns): 2–3 step lines falling to a target (501 → 0), one per level of player. Mark step sizes ("T20 = 60"), the finish rule and a "bust" detour.
- **Ladder or thermometer** (thresholds on one scale): rungs are thresholds, with markers where notable cases sit.
- **Funnel** (drop-off): trapezoids sized by count, with the conversion rate at each step.
- **Road, river or track** (sequence over time): an `hd.track` with stations and short notes. Good for careers.
- **Balance scale:** a tilted beam with a weight on each side, sized by value.
- **Zigzag state line** (back-and-forth rules): position plotted against steps, annotated "can go on forever".
- **Fan shaped like the subject:** `d3.arc` wedges over a field, stadium or dial, ordered and coloured as a sequence.
- **Bracket:** boxes joined by elbow lines, with one path highlighted.

## Explanatory moves (use several per page)

- **Levels:** the same measure for a beginner, an amateur and a pro, or the average person against the record holder.
- **Scale anchors:** "about the size of a pen cap", "longer than a football pitch".
- **Extremes and records:** the fastest, the longest and the all-time leader, called out on the chart with a note and arrow.
- **Counts as icons:** for n ≤ ~60, one mark per thing.
- **Rules into consequences:** state a rule ("finish on a double"), then show its effect in data.
- **Notes that interpret:** "bunny hill", "bust: back to previous score", pointing at the exact spot.
- **A wide category set** (twenty nationalities) may use an ordered pencil sequence, but only when the categories are themselves the subject.
- **Graphite gridlines** only where they help. Tilt text only where it labels something tilted.
