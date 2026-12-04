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

Link the skill, running these from the repo root:

```bash
mkdir -p ~/.claude/skills
ln -s "$PWD/hand-drawn-report" ~/.claude/skills/hand-drawn-report
```

Link each skill folder directly under `~/.claude/skills/`, including any nested in category folders.

To install for a single project instead, link into that project's `.claude/skills/`.

Start a new Claude Code session, then run a skill by typing `/<skill-name>` or by describing a task that matches its description. Because the installed skills are symlinks, edits and `git pull` update them in place.

To uninstall, remove the link:

```bash
rm ~/.claude/skills/hand-drawn-report
```

## Adding a skill

Create `<skill-name>/SKILL.md` (or `<category>/<skill-name>/SKILL.md`) starting with YAML frontmatter:

```markdown
---
name: skill-name
description: What the skill does and when to use it.
---

Instructions for Claude.
```

Add `disable-model-invocation: true` to the frontmatter if the skill should only run when you type it. Keep supporting files in the skill folder (`scripts/`, `references/`, `assets/`, `evals/`), then link the folder as above and add it to the list below.

# Reference

## hand-drawn-report

Researches a topic and turns it into a one-page hand-drawn visual explainer, delivered as HTML and a print-ready PDF.

- **Example prompt:** "Make a hand-drawn explainer page about how the internet works."
- **Requirements:** Python 3, Google Chrome or Chromium (set `CHROME=/path/to/chrome` if it isn't found), and network access.
- **Evals:** test cases and graders are in `hand-drawn-report/evals/`.
