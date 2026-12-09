# homework

Creates and grades K–12 practice worksheets for math, science and languages (such as Vietnamese).

## Requirements

- [uv](https://docs.astral.sh/uv/), or a Python venv with `pypdf`, `pypdfium2` and `pillow`
- Google Chrome or Chromium (set `CHROME=/path/to/chrome` if it isn't found)
- Network access for the first build

Install the skill as described in the [repo README](../../README.md#setup).

## Create a worksheet

```
/homework create fractions on a number line for a 3rd grader, on an iPad
```

Claude asks about anything your request leaves out: the subject (math, science or a language), question types, grade, difficulty, and whether it will be done on an iPad or paper.

```
/homework create Vietnamese homework for a 4th grade after school program
```

For a language, the whole sheet is written in that language, in simple words for the child's age. Typed answers keep their accent marks, so `sửa` and `sữa` are marked as different words. Vietnamese is built in. Other languages work through `meta.lang` and `meta.ui`; see `skills/homework/references/languages.md`.

Output goes in `<slug>/` inside the folder you name or the current directory:

| Folder | Contents | Who gets it |
| --- | --- | --- |
| `student/` | Interactive HTML and a printable / Apple Pencil PDF | The student |
| `teacher/` | Answer key (PDF and HTML), `key.json`, `worksheet.js` | Parent or teacher only |

## Do the worksheet

- **iPad, typing:** open the HTML in a browser, then tap **Save my work** and send that copy back.
- **iPad, Apple Pencil:** write on the PDF in GoodNotes, Notability or Files, then export it.
- **Paper:** print the PDF at 100%.

## Check it

```
/homework check <path to the saved .html or written-on .pdf>
```

This writes, next to the submission, a marked copy with hints for the student (`<name>-marked.html` or `.pdf`) and a report for the adult (`<name>-report.pdf` and `.html`). Keep the `teacher/` folder, since checking uses its key.

## Example: grade 5 division, decimals and fractions

| Student worksheet (page 1) | Answer key (page 1) |
| --- | --- |
| <img src="examples/worksheet.png" width="400" alt="First page of a grade 5 worksheet"> | <img src="examples/answer-key.png" width="400" alt="First page of the answer key"> |
| [PDF](examples/division-decimals-fractions-g5.pdf) · [HTML](examples/division-decimals-fractions-g5.html) | [PDF](examples/division-decimals-fractions-g5-answer-key.pdf) |

GitHub shows HTML files as source. Download one and open it in a browser to try it.

## Example: grade 4 Vietnamese, reading and spelling

Made with `/homework create Vietnamese homework for a 4th grade after school program`. It is printed, so the PDF is the main file.

| Student worksheet (page 1) |
| --- |
| <img src="examples/vietnamese-worksheet.png" width="400" alt="First page of a grade 4 Vietnamese worksheet"> |
| [PDF](examples/vietnamese-g4-di-cho-voi-ba.pdf) · [HTML](examples/vietnamese-g4-di-cho-voi-ba.html) · [Answer key PDF](examples/vietnamese-g4-di-cho-voi-ba-answer-key.pdf) |

For Vietnamese, type answers in the HTML. The PDF is for handwriting, because its built-in form font can't show Vietnamese letters.
