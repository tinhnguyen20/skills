# Checking homework

`check_prep.py` does the mechanical part. Your part is judgement: read what the child actually wrote, give fair credit, and write feedback that helps them fix the mistake themselves.

## `grading.json`

For each question there is:
- `status`: `auto` (scored by the script) or `review` (needs you).
- `fields`: each answer box, with `student`, `expected`, `result` (`right`, `wrong`, `partial`, `blank` or `review`), `earned` and a `note`.
- `crop`: an image of the whole question from the PDF. `work_images` are the drawings from the HTML pencil pad.
- `rubric`, `solution`, `display` (the correct answer) and `misconception` (matched from the key when the wrong answer is a known slip).
- Fields you set: `earned`, `result` (`right` | `wrong` | `partial` | `unread`), `student_hint` and `parent_note`.

The top-level `report` takes `message_to_student`, `strengths`, `patterns` and `next_steps`. On a PDF, set `submission.student` from `crops/_name.png`.

Edit `grading.json` with a short Python script (load, update, dump), not by hand.

## Scoring

- **Follow the rubric.** Its criteria add up to the question's points. When there's no rubric, credit splits evenly across the answer boxes.
- **Accept equivalent answers.** `0.5`, `1/2`, `2/4` and `50%` all count where the question didn't ask for one form. So do `3n` and `n·3`, `y = 2x + 1` and `2x − y = −1`, and a right answer with a slightly different unit wording. When the question did ask for a form ("in simplest form", "as a decimal"), follow the rubric for the form.
- **Give credit for method.** A right setup with an arithmetic slip earns the method points. A right final answer with no work, where the rubric asks for work, loses only the work points. Copying an earlier mistake forward correctly ("follow-through") earns the later steps.
- **Handle multi-select** this way: (right picks − wrong picks) / total right, floored at 0. That is the script's default.
- **Plotted points** count if they are within half a grid step. On paper, a dot clearly at the intended intersection counts even if it's a little off.
- **Blank** means 0, with a hint that invites an attempt.
- **Handwriting you genuinely can't read** is `unread`, earns 0, and its hint asks the student to rewrite it. Note it for the parent. Don't guess against the child, and don't guess for them either.

## Reading handwriting and drawings

Look at the crop at full size before deciding:
- **Digits:** 1 vs 7, 4 vs 9, 5 vs S, 0 vs 6, 2 vs Z, a decimal point vs a stray mark.
- **Fractions:** written stacked or with a slash; a mixed number vs a whole number and a fraction.
- **Multiple choice:** a circle, tick, cross or underline on an option. If two options are marked and one is scribbled out, take the one left standing.
- **Graphs:** dots at grid intersections, and lines through them. Read the coordinates off the axes.
- **Work boxes:** the method matters more than neatness. Look for the operation, the setup or the diagram.
- **Corrections:** if the answer box disagrees with the work beside it, the answer box is the answer, but the work can earn method points.

If a typed field (a PDF form field or HTML box) and handwriting disagree, the typed field wins. Mention the disagreement in the parent note.

## Feedback

**`student_hint`**, for every question that isn't fully right. It is shown next to the question.
- **Point at the step, not the answer.** "Count the jumps from 0 again: how many equal parts are there?", not "It's 3/4."
- **Be specific to what they did.** A matched `misconception.hint` is a good start; adapt it if the work shows a different slip.
- **Write for the child's age:** one short sentence for K–2, at most two for older students.
- **Stay warm and direct.** No "Wrong!", no sarcasm, no exclamation-mark praise for wrong answers.
- **For a right answer,** leave it empty (it shows "Nice work!") or note something specific they did well.

**`parent_note`**, for the parent or teacher, for questions that aren't fully right. Give the correct answer, what the child did and the slip behind it: "Answer 3/4. Marked 3/5: counted tick marks instead of spaces."

**The `report` block:**
- `message_to_student`: one encouraging sentence that names a real strength and the one thing to fix.
- `strengths`: 1–3 concrete things done well, tied to skills.
- `patterns`: mistakes that **repeat** across questions, such as adding where multiplication was needed, reversing ratio order, or dropping units. One-off slips belong in the per-question notes. Patterns are the most useful thing in the report.
- `next_steps`: 1–3 practice suggestions aimed at the patterns. You can offer to `create` a short follow-up worksheet on the weakest skill.

## No key

When `check_prep.py` exits with code 2 (no key found), the worksheet probably wasn't made by this skill, or its teacher folder is missing.

1. **Look for a key.** Ask whether the user has the original worksheet folder or an answer key (e.g., from school); if so, rerun with `--key <path>`. A key PDF or image passed with `--key` comes back as `key_document`; read it.
2. **Read the questions.** Read the page images in `WORK/check/pages/` and number the questions as they appear.
3. **Solve each question in code** (`WORK/check/solve.py`), even when a key document exists. Use the code to confirm the key, and say so if it looks wrong.
4. **Write the key** next to the submission as `<submission name>.key.json`, so the next check finds it:

   ```json
   {"schema": 1, "source": "generated", "id": null, "title": "…", "generated_from": "<submission path>",
    "questions": [{"id": "q1", "number": 1, "page": 1, "prompt": "…", "points": 1, "answer": 0.75, "display": "3/4",
                   "solution": "…", "rubric": [{"pts": 1, "desc": "…"}], "skill": "…"}]}
   ```
5. **Rerun** `check_prep.py <submission> --key <that file>`. Every question comes back as `review`, with the page images listed. Grade them as above.
6. **Tell the user** in the reply that the key was generated during checking. The report says so too.

## Before running `mark.py`

Check that:
- every question has `earned` (0 ≤ earned ≤ points) and a `result`;
- every question that isn't fully right has a `student_hint`;
- `report` has its message, strengths, patterns and next steps;
- the total matches what you'd tell the parent.
