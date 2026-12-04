# Research rules

The goal is facts and, above all, **datasets**: the page is made of charts, so look for series (over time, rankings, distributions, breakdowns, levels) as well as the rules or mechanics.

## Sources
- **Primary and authoritative:** governing bodies, official stats, statistics agencies, research organisations, and data publishers such as OWID, Ember, IEA and Basketball-Reference. Use their latest release; read PDFs with `pypdf` in a scratch venv.
- **Freshness:** take today's date. Anything that changes (records, rankings, the current season) needs its latest figure and an "as of" date. If sources disagree, note both and say which is better sourced.
- **Comparisons:** compared figures come from one publisher on one basis (DC or AC, calendar year or last 12 months). Record the basis, because the page prints it beside the chart.

## Keep raw pages out of the conversation
Printed page source is the biggest avoidable cost of a run.
- For tables, run `python3 SKILL_DIR/scripts/tables.py "<Wikipedia title or URL>" --dir WORK/tables`. It saves the page and its tables as CSV and prints an index.
- Then `--show N --cols A,B --grep X` prints just those rows, and `--find REGEX` prints the sentences stating a fact. If a site refuses the script, use WebFetch.
- Save anything else you download under `WORK`, parse it with code and print only the values you'll use; never `cat`/`sed` page sections.
- Run independent searches in parallel. Stop when every planned panel has its data.

## Drawing references
For any real thing to be drawn (circuit, court, vehicle, apparatus, movement), find its real geometry: rulebook dimensions, a named example's outline or coordinates, technical-drawing proportions. Record the named example, source and key numbers.

## Record
List every number in a table in `WORK/research.md`, as fact | value | unit | source (name + URL) | as of, with each series written out in full. Mark unverified figures "≈"; they stay off the page otherwise. The page is drawn only from what is recorded here, so a figure left in your head or in a CSV is lost.
