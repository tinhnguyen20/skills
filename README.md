# Skills

A place for all my skills, engineering focused or for your everyday user.

# Using this skills repo

Each skill is a folder containing a `SKILL.md`. Claude Code loads personal skills from `~/.claude/skills/`, so you install a skill by linking its folder there.

## Setup

Clone the repo:

```bash
git clone https://github.com/tinhnguyen20/skills.git
cd skills
```

Link the skills you want, running these from the repo root:

```bash
mkdir -p ~/.claude/skills
ln -s "$PWD/skills/hand-drawn-report" ~/.claude/skills/hand-drawn-report
ln -s "$PWD/skills/homework" ~/.claude/skills/homework
```

Link each skill folder directly under `~/.claude/skills/`, including any nested in category folders.

To install for a single project instead, link into that project's `.claude/skills/`.

Start a new Claude Code session, then run a skill by typing `/<skill-name>` or by describing a task that matches its description. Because the installed skills are symlinks, edits and `git pull` update them in place.

To uninstall, remove the link for that skill:

```bash
rm ~/.claude/skills/hand-drawn-report
rm ~/.claude/skills/homework
```

## Adding a skill

Create `skills/<skill-name>/SKILL.md` (or `skills/<category>/<skill-name>/SKILL.md`) starting with YAML frontmatter:

```markdown
---
name: skill-name
description: What the skill does and when to use it.
---

Instructions for Claude.
```

Add `disable-model-invocation: true` to the frontmatter if the skill should only run when you type it. Keep supporting files in the skill folder (`scripts/`, `references/`, `assets/`, `evals/`), then link the folder as above and add it to the list below. Put its usage guide in `docs/<skill-name>/README.md` and sample outputs in `docs/<skill-name>/examples/`, at the repo root rather than in the skill folder, so they stay out of the installed skill.

# Reference

## hand-drawn-report

[Usage guide and examples](docs/hand-drawn-report/README.md)

Researches a topic and turns it into a one-page hand-drawn visual explainer, delivered as HTML and a print-ready PDF.

- **Example prompt:** "Make a hand-drawn page comparing LeBron's years on the Cavaliers, Heat and Lakers."
- **Requirements:** Python 3, Google Chrome or Chromium (set `CHROME=/path/to/chrome` if it isn't found), and network access.
- **Evals:** test cases and graders are in `skills/hand-drawn-report/evals/`.

## homework

[Usage guide and examples](docs/homework/README.md)

Creates and grades K–12 math and science practice worksheets. `create` builds an interactive HTML page for an iPad, a printable PDF and a teacher answer key with a rubric. `check` grades a finished copy and returns a marked copy with hints, plus a report for the parent or teacher.

- **Example prompts:**
  - `/homework create fractions on a number line for a 3rd grader, on an iPad`
  - `/homework check <path to the saved .html or written-on .pdf>`
- **Requirements:** [uv](https://docs.astral.sh/uv/) (or a Python venv with `pypdf`, `pypdfium2` and `pillow`), Google Chrome or Chromium (set `CHROME=/path/to/chrome` if it isn't found), and network access for the first build.
- **Evals:** test cases are in `skills/homework/evals/evals.json`.
