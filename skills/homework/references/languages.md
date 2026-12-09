# Language worksheets

Read this at create step 2 when the subject is a language (Vietnamese, Spanish, …) or the worksheet is written in one. It covers what to ask, how to word questions for a child, what the build does for other alphabets, and how `check` grades spelling.

## Two different things

- **Subject is a language** ("Vietnamese homework"): the child is *learning* the language, so the content is reading, spelling, vocabulary, grammar and writing.
- **Worksheet is written in a language** (math in Spanish): only `meta.lang` changes. Everything in this file about wording still applies.

Often both are true: a Vietnamese worksheet is taught and written in Vietnamese.

## What to set

```js
meta: { lang: 'vi', grade: 4, subject: 'Tiếng Việt', topic: '…', … }
```

- `lang` is a short code (`'vi'`, `'es'`, `'fr'`, …). It sets the page language, loads the right letters for the font, and uses that language's words for **Name, Date, Score, Answer:, pts, Save my work** and the other bits of the page. English and Vietnamese ship built in. For any other language, give the words yourself in `meta.ui` (keys: see `UI.en` at the top of `assets/render.js`); anything you leave out stays English.
- `subject` is written in the language, and so is everything the child reads.
- The answer key's own labels ("Answer key", "Rubric", "Goals") stay English, since the adult checking may not read the language. Write each `solution` and `rubric` entry in the language the adult reads best: usually the worksheet language, plus an English gloss in brackets for anything non-obvious, e.g. `"vẽ" (to draw)`.

## Wording for the child (this matters most)

Children get stuck on the *instruction* before they get to the skill. A question the child can't parse tells you nothing about what they know.

- **Write the way a teacher talks to that age group, not the way a textbook does.** Short sentences, everyday words, one instruction each. Address the child directly in the form that language uses with children (Vietnamese *em*, Spanish *tú*).
- **Say what to do with a plain verb:** "Circle…", "Write…", "Match…" in the language's simplest form. Avoid the formal exam register ("Hãy xác định…", "Identify and classify the following…").
- **Keep the same instruction wording across questions** (e.g. always "Nối" for match), so the child learns the pattern once.
- **Explain a grammar term in the child's words the first time it shows up** ("Động từ là việc em làm"), in the section's `instructions`.
- **Bold the one word that changes the question** (**ai**, **nhất**, **không**).
- **Check vocabulary against the grade.** If a word in an instruction would itself be new to them, swap it.
- **Heritage learners** (the home language is spoken but reading it is newer, common in after-school programs): keep passages short, put the meaning of hard words in brackets or a word bank, and don't stack two new skills in one question.

Always ask, if it isn't clear: **instructions in the language only, or with a short English line under each section?** Default to the language only, with the optional English line in `section.instructions` when the user wants support.

## Question types that work for language

| Skill | Use |
|---|---|
| Reading comprehension | `passage` on the section (below), then `choice` (who / what), `short` (copy a word from the text), `multi`, `short` with `lines` (explain) |
| Spelling, accent or tone marks | `choice` between real minimal pairs; `short` where the child writes the word (autograded, see "Spelling" below) |
| Vocabulary | `match` (word ↔ meaning or picture word), `choice` with a picture (`figure: pictures` or `custom`), `label` on a diagram with `bank: true` |
| Grammar (parts of speech, tense, agreement) | `match`, `choice`, `fill` with `{{}}` blanks |
| Word order | `short` with the words listed in the prompt; `accept` other valid orders |
| Writing | `short` with `lines: 3–5` (ruled box, handwriting on paper or Pencil, typing in the HTML) with a `rubric` |
| Handwriting practice | `work` (dotted box) |

**Reading passage.** On a section: `passage: '…'` (blank line = new paragraph) and optional `passageTitle`. It prints in a box above that section's questions. Keep it to about 60–100 words for grades 3–5 (30–50 for K–2) so it stays on one page with the questions that use it.

**Distractors from real mistakes.** For spelling and grammar, wrong options come from what children actually mix up: the other tone mark, the missing mark, the false friend, the wrong gender. Tag each with `misconceptions` and a hint that points at the mistake without giving the answer, written in the worksheet's language.

## Accent and tone marks

In many languages the marks *are* the spelling (Vietnamese `sửa` / `sữa`; Spanish `si` / `sí`). So:

- Pick pairs where **meaning** shows which mark is right, and make the sentence carry the meaning ("Ba ___ xe đạp" can only be *sửa*; you can't drink it). A child can then reason it out, not just guess.
- In `check`, a typed answer with the right letters but wrong or missing marks is marked wrong and flagged `marks_only`, so the hint can be about the marks. English is unaffected. Case and punctuation at the end are ignored, and combining forms are treated as the same letter.

## Typing and fonts

- The body fonts (Andika for grades K–5, Lexend for 6+) both cover Vietnamese and Latin-extended letters; the build embeds the needed pieces when `lang` asks for them. Other scripts (Arabic, Chinese, Cyrillic, …) are not set up: say so rather than shipping a sheet whose letters fall back to a random font.
- The PDF's built-in form font is Latin-1 only. For languages that need more (Vietnamese), the PDF gets **no typed-text boxes**: the child writes by hand (Pencil or paper) and the **HTML** is where typing works. Multiple-choice and match boxes still work in the PDF. Say this in the delivery message.
- Use proper Unicode (precomposed letters) in `worksheet.js`. Check the file is NFC (`unicodedata.normalize('NFC', text) == text`).

## Facts you must get right

A wrong key is the worst failure. For a language, verify instead of trusting memory:
- Spelling, tone marks and diacritics: check every answer and every distractor letter by letter; a "wrong" option must actually be wrong, and the right one unambiguous.
- Make sure only **one** option fits each sentence. If two words could both work, change the sentence.
- Keep passage content simple and true; it is the answer source for the comprehension questions, so each answer must appear in it.
- Grade-level fit: match what an after-school or school program at that grade actually teaches (for Vietnamese grade 4: reading comprehension, *dấu hỏi / dấu ngã*, *danh từ / động từ / tính từ*, writing complete sentences and short paragraphs).
- If you are not confident of a rule in a language, say so in the delivery message and ask the adult to review the key before handing it out.
