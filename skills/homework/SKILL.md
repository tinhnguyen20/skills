---
name: homework
description: Creates and grades practice worksheets for K–12 math, science and languages (Vietnamese, Spanish, any language a child is learning, or any subject written in another language). `create` builds a worksheet with d3 diagrams and graphs and typeset (LaTeX) equations, delivered as an offline interactive HTML page a student fills in and saves on an iPad, a printable / Apple-Pencil PDF with room to show work, and a teacher answer key with an answer bank and rubric. `check` grades a finished copy (the saved HTML, or the PDF written on with Apple Pencil or typed into) against its key and returns a marked copy with hints for the student plus a report for the parent or teacher. Use whenever someone wants practice problems, a worksheet, homework, a drill or practice sheet, a quiz for their kid or class, language practice (reading, spelling, vocabulary, grammar, writing), or wants homework checked, graded, marked or corrected, even if they only say "make my daughter some fraction practice for her iPad", "homework for my Vietnamese class" or "grade this".
argument-hint: create <subject or topic, grade, anything else> | check <path to finished homework>
---

# Homework

Two jobs:
- **`create <description>`**: make a worksheet, its answer key and rubric.
- **`check <path>`**: grade a finished copy against that key and mark it.

When the request doesn't say which job, infer it: a topic means `create`, a file of finished work means `check`.

**Files** (relative to this skill's directory, `SKILL_DIR`):
- `scripts/build.py`, `scripts/check_prep.py`, `scripts/mark.py`: run them, don't read them. Each prints what it wrote and what is wrong.
- `references/spec.md`: the worksheet format, question types and figures. Read at create step 4.
- `references/example-worksheet.js`: a complete worksheet. Read at create step 4.
- `references/grade-bands.md`: how grade changes length, spacing and content. Read at create step 2.
- `references/languages.md`: language subjects, worksheets written in another language, and wording for children. Read at create step 2 whenever the subject is a language or `meta.lang` isn't English.
- `references/checking.md`: scoring, partial credit and writing hints. Read at check step 3.

The scripts declare their Python packages (pypdf, pypdfium2, pillow), so run them with `uv run SKILL_DIR/scripts/<name>.py …`. Without uv, create a venv in `WORK`, `pip install pypdf pypdfium2 pillow`, and run the scripts with that python.

They also need Google Chrome or Chromium; set `CHROME=/path` if it isn't found. The first build needs the network to fetch d3, KaTeX and fonts into `~/.cache/homework-skill/`. After that, building is offline, and the finished files never need a network.

**Folders.**
- **`WORK`** holds working files: the session scratchpad, or else `mktemp -d`.
- **`OUT`** is the folder the user named, or else the current directory. Every worksheet goes in `OUT/<slug>/`:
  - `student/`: `<slug>.html` (interactive) and `<slug>.pdf` (print or Pencil). These are the only files the student gets.
  - `teacher/`: `<slug>-answer-key.pdf` and `.html`, `key.json` (answer bank, rubric and the map of where every answer sits on the page) and `worksheet.js` (the source).

---

## create

### 1. Ask what the worksheet is for

What makes a worksheet useful is fit: the right skill at the right level, in a form the child can use. So before writing, ask in **one** AskUserQuestion round. Skip any question the description already answers, and ask nothing if it answers all of them.

Ask the questions in plain, friendly words, the way you'd talk to a parent or a teacher at a school gate: short, no jargon.

0. **Subject**, only when the description names no subject or topic. Offer **Math**, **Science**, **A language** and let them type another. If they pick a language, ask in the same round which language and what the child is working on in it (reading, spelling, vocabulary, grammar, writing). If the description already names a language ("Vietnamese homework"), skip this and read `references/languages.md` before the next question.
1. **Question types** (multiSelect). Offer 3–4 options **written for this topic**: a skill plus a format, not generic labels. For "fractions on a number line" that might be:
   - "Place a fraction on the line (tap to plot)"
   - "Name the fraction at a point (fill in)"
   - "Compare two fractions with number lines (multiple choice)"
   - "Word problems with work shown"

   For science, mix reading a graph or diagram, calculations with units, vocabulary and explaining. For a language, offer skills from `languages.md` (a short reading with questions, spelling, word meanings, grammar, writing sentences).
2. **Grade.** Offer the 3–4 likeliest grades; the user can type another.
3. **Difficulty.** Easy (review), on level, challenge, or mixed. Mixed goes easy to hard and is the usual default.
4. **How it will be done.**
   - **iPad:** the interactive HTML plus a PDF to write on with Apple Pencil.
   - **Printed on paper:** the most room to show work.

   Both kinds of file are always made. This choice sets the spacing and which file you lead with.

**Wording on the worksheet.** Questions the child reads are written for that child's age, in the worksheet's language: short, friendly, everyday words, one instruction at a time, not the formal exam register. `languages.md` → "Wording for the child" has the rules; they apply to math and science too.

Length defaults by grade band (see `grade-bands.md`); say what you chose. If you can't ask, choose sensible defaults and list them as assumptions in the final message.

*Done when* you know the topic, the question types, the grade, the difficulty and the mode.

### 2. Plan the sheet

Read `references/grade-bands.md`. Then write a plan in `WORK/plan.md`:
- **Learning goals.** 1–3 goals, and the standards they match (CCSS for math, NGSS for science) when that's natural.
- **Questions.** List each with its type, skill tag, difficulty and figure, ordered so the sheet gets harder as it goes.

A good worksheet:
- **Is worded for the child.** If a nine-year-old would stop at an instruction, rewrite it.
- **Tests one skill per question,** so a mistake points at something specific to practise.
- **Leaves room to write.** One calculation per work box; below grade 7, children write large (`grade-bands.md` → "Room to work").
- **Varies the form** (a graph, a table, a word problem), so the student shows understanding, not pattern matching.
- **Uses real contexts at the child's level.** Younger children get pictures, small numbers and few words; older students get multi-step problems with units.
- **Builds multiple-choice wrong answers from real misconceptions.** Each is tagged with what the mistake means and a hint (`misconceptions`). That is how `check` later tells a child *why* B was wrong.
- **Uses a figure only when it carries the question:** a number line to plot on, a graph to read, a shape with labelled sides, a diagram to label.

### 3. Solve everything in code

Work out every answer in a scratch Python script (`WORK/solve.py`), not mentally: numbers, simplified fractions, slopes, points to plot, unit conversions. Print the results and copy them into the worksheet. A wrong key is the worst failure this skill has, because the checker would then mark a right answer wrong.

### 4. Write `WORK/worksheet.js`

Run `cat SKILL_DIR/references/{spec.md,example-worksheet.js}`. The example shows every question type; use only the types the user picked.

Each question carries its answer and a worked `solution`. Points go on anything worth more than 1. Add a `rubric` for any question with partial credit for work shown. Tag `skill` on every question, since the report groups results by skill.

Prompts use `$…$` for math (KaTeX), `\\$` for money, and `**bold**` for the word that matters.

### 5. Build

```bash
uv run SKILL_DIR/scripts/build.py WORK/worksheet.js --out OUT
```

The build:
1. draws the page in headless Chrome;
2. keeps only the drawn result for the student, so no answers ship;
3. prints both PDFs, adds fillable answer boxes to the student PDF, and writes `key.json`;
4. records the worksheet ID in `~/.homework/index.json` so `check` can find the key later. Rebuilding with changed answers or layout gives a new ID and keeps the old key as `teacher/key-<old id>.json`, so hand out the new files;
5. writes page previews to `WORK/previews/`;
6. exits 1 while errors remain. Errors include text too small for the grade, a question split across pages, a figure too wide, overlapping labels, boxes too small to tap, missing answers or rubrics, a plotted answer off the axes, and anything from the key showing up in the student file.

Fix errors by editing `worksheet.js`, not by working around the script. Add `--no-pdf` while iterating to go faster.

### 6. Look and fix

Once the build exits 0, read the student previews (`student-p*.png`) and the key previews (`key-p*.png`). Check:
- A child of this age could read every prompt and knows where to write.
- Figures are big enough to plot on, and their labels are clear.
- There is enough work space for the grade (more for younger children).
- Nothing important is cut off or crowded.
- Every key answer matches `WORK/solve.py`.
- The sheet is 2–4 pages (a short K–2 sheet may be 1), and no last page holds just one question (`lone-question`, `too-long` warnings): drop a question if reordering doesn't fix it.

A `page-gap` warning means a block didn't fit at the bottom of a page. Reorder questions or shrink a figure so pages fill. Don't shrink work space below the default for this; put short calculations in `columns`, or ask fewer questions. Make small edits and rebuild; 1–3 rounds is typical. On the final round add `--zoom` and read the 2× half-page previews once.

*Done when* the build exits 0 and the previews pass those checks.

### 7. Deliver

Reply briefly with:
- what the worksheet covers: goals, number of questions, points and pages, plus any step-1 assumptions;
- the paths: the student HTML and PDF, and the teacher answer key PDF;
- how it gets used, with only the lines that apply:
  - **iPad (HTML):** AirDrop or iCloud only the `student/` files. If tapping the file in Files shows a preview you can't type into, open it in a browser app. If none on the iPad will run it, serve it from the Mac with `cd OUT/<slug>/student && python3 -m http.server 8000` and open `http://<this-mac>.local:8000/<slug>.html` in Safari. Answers autosave on the device. **Save my work** makes a filled copy (share sheet → Save to Files, AirDrop or Mail) to send back.
  - **iPad (Apple Pencil):** open the PDF in GoodNotes, Notability or Files and write on it. Typed answers can go straight in the boxes. Export or share the PDF back. For a language whose letters don't fit the PDF form font (Vietnamese), the PDF has no typing boxes: tell them the child writes by hand on the PDF, and types only in the HTML.
  - **Paper:** print the PDF at actual size (100%).
  - **Checking:** `/homework check <the saved .html or the written-on .pdf>`.

---

## check

### 1. Prepare

```bash
uv run SKILL_DIR/scripts/check_prep.py "<path>" --work WORK/check
```

The script:
1. finds the worksheet ID from the HTML, the PDF metadata or the `HW-XXXXXX` in the footer;
2. finds the matching key, either through `~/.homework/index.json` or by searching near the file;
3. reads the typed answers and grades the objective ones (choices, numbers, fractions, expressions, table cells, plotted points);
4. crops every question from PDF pages and saves the drawings from the HTML pencil pads into `WORK/check/crops/`;
5. writes `WORK/check/grading.json`.

The table it prints lists each answer, whether it was graded automatically (`auto`) or needs review, and the images to read.

**Getting the right file.**
- If the user gives the original worksheet rather than a saved copy, the script says the file has no answers. Ask for the copy made with **Save my work**.
- If the user has their own answer key (for example, from school), pass it with `--key`.

### 2. If there is no key

Exit code 2 means no key was found, and `grading.json` lists where it looked. If the user has the teacher folder or a key file, rerun with `--key <path>`. Otherwise make the answer bank yourself, as `checking.md` → "No key" describes:
- read the page images;
- solve every question in code;
- write `<submission>.key.json` next to the submission (so a later check reuses it), then rerun with `--key`.

Tell the user that the key was generated this way.

### 3. Review

Read `references/checking.md`, then work through `grading.json`:
- **Questions marked `review`:** read every crop and work image. Read handwriting carefully: a 1 vs a 7, a circled option, dots on a grid, the work beside the answer. Score each question against its rubric, giving partial credit for correct method. Accept equivalent forms (`0.5`, `1/2`, `2/4`). Mark handwriting you truly can't read as `unread`, not wrong.
- **Questions graded automatically:** keep the score unless the work image shows something the typed box missed.
- **Every question that isn't fully right** gets a `student_hint`: a specific nudge toward the mistake that never gives the answer. Write it in the worksheet's language, in the same simple words the worksheet uses (`marks_only` means the letters were right and the accent or tone marks weren't). It also gets a `parent_note` naming the correct answer and the slip. Misconception tags are already matched where the key had them.
- **On a PDF,** set `submission.student` from the name crop.
- **The `report` block:** fill in `message_to_student` (one encouraging sentence), `strengths`, `patterns` (the mistakes that repeat, which matter more than single slips) and `next_steps`.

Edit `grading.json` with a short Python script, not by hand.

### 4. Mark

```bash
uv run SKILL_DIR/scripts/mark.py WORK/check/grading.json
```

This writes the following next to the submission:
- **HTML submission:** `<name>-marked.html`, the student's own page with ✓/✗/½ and hints. It stays editable so they can fix mistakes and save again.
- **PDF submission:** `<name>-marked.pdf`, with marks in the margin and a feedback page.
- **Both:** `<name>-report.pdf` and `.html` for the parent or teacher.

The script refuses to run while any question lacks a score or a hint, and says which ones.

### 5. Reply

Give:
- the score;
- 2–3 patterns worth knowing, kindly put;
- the paths to the marked copy and the report;
- an offer to `create` a short follow-up worksheet on the weakest skill.
