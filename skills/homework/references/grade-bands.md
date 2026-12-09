# Grade bands

`meta.grade` picks a band. The band sets type, spacing and work space automatically, and the build enforces its minimum text size. The content guidance below is for you: the build can't check it.

| band | grades | font, body size | answer box | default work box (print) | minimum text | typical length |
|---|---|---|---|---|---|---|
| K–2 | K, 1, 2 | Andika, 22 px | 62 px tall | 2.3 in (min 1.75) | 16 px | 4–8 questions, 1–3 pages, 10–15 min |
| 3–5 | 3, 4, 5 | Andika, 18 px | 52 px | 1.75 in (min 1.5) | 13 px | 6–10 questions, 2–4 pages, 20–30 min |
| 6 | 6 | Lexend, 15 px | 48 px | 1.55 in (min 1.25) | 12 px | 8–12 questions, 2–4 pages, 30–40 min |
| 7–8 | 7, 8 | Lexend, 15 px | 44 px | 1.7 in | 12 px | 8–12 questions, 2–4 pages, 30–40 min |
| 9–12 | 9–12, college | Lexend, 13.5 px | 44 px | 1.5 in | 11 px | 8–14 questions, 2–4 pages, 40–50 min |

Andika has the single-storey *a* and *g* that early readers learn to write. Lexend is plain and readable, and its zero has no slash. Answer boxes are at least 44 px so they can be tapped on an iPad and written in by hand.

## Room to work

Children below grade 7 write large and need room, without wasting paper.
- **One calculation per work box.** Three long divisions are three `parts` with `columns: 3`, side by side, each with its own box, never one `fill` line over a shared box.
- **Long division, multi-digit multiplication, common denominators:** the default `'M'` is enough below grade 7; use `'L'` for multi-step problems.
- **A question can't split across pages.** If its parts don't fit on one (`too-tall`), make them separate questions rather than shrinking the boxes.
- **Pages:** target 2–4. Drop a question rather than leave a last page holding only one. To save paper, set short calculations in columns, then ask fewer questions; don't shrink work space below the default.

The build raises any smaller work box up to the minimum in the table (`work-raised` warning). `work: 'none'` is still allowed where nothing needs writing.

## What changes with age

**K–2**
- **Reading load:** few words, and one instruction per question. Read-aloud-friendly prompts: "How many apples in all?"
- **Numbers:** within 10 (K), 20 (grade 1), 100 or 1000 (grade 2).
- **Pictures carry the maths:** `pictures`, `tenFrame`, `numberLine` with `jumps`, `clock`, and `fractionBar` or `fractionCircle` for halves and fourths in grade 2.
- **Answers:** big, simple `fill` blanks (`'$3 + 2 =$ {{}}'`), `choice` with pictures, counting.
- **Space:** a large work box under anything to count or draw (`work: 'L'` when they should draw); 2–4 questions per page.

**3–5**
- **Topics:** fractions on number lines and with models, multiplication and division facts and strategies, area and perimeter, place value and rounding, line plots, angles (grade 4), the coordinate plane in quadrant I (grade 5), volume.
- **Word problems:** one or two steps, everyday contexts, with work boxes. Mix in some `plot` and `table` questions.

**6–8**
- **Topics:** ratios and rates, percent, integers on the number line, expressions and equations (`math` input), the full coordinate plane, linear relationships (`slope`, `y = mx + b`), statistics (`dotPlot`, `barChart`), geometry (`polygon` with side and angle labels), the Pythagorean theorem.
- **Science (NGSS MS):** speed and distance–time graphs (`graph`), density, forces (`custom` diagrams), energy, cells, ecosystems (food webs as `custom` + `label`), weather data.
- **Structure:** multi-part problems (`parts`) that build to a conclusion.

**9–12**
- **Topics:** functions and their graphs (`coordPlane` with `functions`), systems, quadratics, exponentials, trigonometry, probability, statistics.
- **Physics and chemistry:** kinematics graphs, `\\ce{}` equations, stoichiometry with units, data analysis.
- **Answers:** expect justification. Use `lines: 2–3` or `work: 'L'` with a rubric, and give partial credit for method.

**Languages (any band)**
- Read `languages.md`. Passages: 30–50 words for K–2, 60–100 for grades 3–5, longer for older students. Instructions use words the child already knows in that language. Keep one new idea per question.

## Difficulty

- **Easy (review):** one step, familiar forms, friendly numbers, a worked example in the directions if useful.
- **On level:** what the grade's standard expects, with a little variation in form.
- **Challenge:** multiple steps, unfamiliar contexts, reasoning ("explain", "what's wrong with…"), less scaffolding.
- **Mixed (default):** start with 2–3 easy warm-ups, put most questions on level, and end with 1–2 challenge questions. Tag each question's `difficulty`.

## Printed vs electronic

- **Print:** full work boxes. The student needs room to write with a pencil, and young writers need the most.
- **Electronic:** the HTML has typed boxes, tap-to-plot figures and Pencil pads. Work boxes are 85% of the print size, because the same PDF is also written on with Apple Pencil.

Either way, never put two questions' work in one box. The checker crops by question.
