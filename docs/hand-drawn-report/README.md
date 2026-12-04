# hand-drawn-report

Researches a topic and turns it into a one-page hand-drawn visual explainer (US Letter), delivered as HTML and a print-ready PDF.

## Requirements

- Python 3
- Google Chrome or Chromium (set `CHROME=/path/to/chrome` if it isn't found)
- Network access
- [uv](https://docs.astral.sh/uv/), only if you give it a reference photo to trace

Install the skill as described in the [repo README](../../README.md#setup).

## Usage

Type `/hand-drawn-report <topic>`, or just ask:

- "Make a hand-drawn page comparing LeBron's years on the Cavaliers, Heat and Lakers."
- "How do planes fly? Put it all on one page I can print."

Claude asks a few questions first. Answer them in your request to skip them.

| Question | Default | Other choices |
| --- | --- | --- |
| Density | Dense: several panels | Light: a poster with a few large charts |
| Opening | Main drawing or chart | Illustrated scene, big headline numbers |
| Reference photo | None | A link or file path |

It may also ask about angle, audience, scope or facts you want included.

Pictures of people and places come only from a photo you supply. A traced photo that isn't openly licensed is for personal use unless the owner gives permission.

## Output

`<slug>.html` and `<slug>.pdf`, in the folder you name or the current directory. Print the PDF on Letter at actual size. The HTML needs a network connection to load its libraries and fonts.

## Examples

| LeBron: three jerseys | How do planes fly? | Survivor: who gets to win? |
| --- | --- | --- |
| <img src="examples/lebron.png" width="280" alt="One-page comparison of LeBron's years with three teams"> | <img src="examples/planes.png" width="280" alt="One-page explainer on how planes fly"> | <img src="examples/survivor.png" width="280" alt="One-page analysis of race and gender in Survivor challenges and votes"> |
| [PDF](examples/lebron-three-teams-v2.pdf) · [HTML](examples/lebron-three-teams-v2.html) | [PDF](examples/how-planes-fly.pdf) · [HTML](examples/how-planes-fly.html) | [PDF](examples/survivor-race-gender.pdf) · [HTML](examples/survivor-race-gender.html) |

GitHub shows HTML files as source. Download one and open it in a browser to view it.
