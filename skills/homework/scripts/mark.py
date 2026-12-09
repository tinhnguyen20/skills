#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["pypdf>=4", "pypdfium2>=4", "pillow>=10"]
# ///
"""Turn a reviewed grading.json into the marked student copy and the parent/teacher report.

    uv run mark.py WORK/grading.json [--out DIR]

Every question needs  earned  (number) and  result  (right | wrong | partial | unread); every question that is
not right needs a  student_hint  (a nudge, never the answer). grading.json "report" holds message_to_student,
strengths, patterns and next_steps for the report.

Writes next to the submission (or in --out):
    <name>-marked.html   the student's own copy with ✓/✗, points and hints; still editable for corrections  (HTML in)
    <name>-marked.pdf    the student's PDF with marks in the margin and a feedback page at the end          (PDF in)
    <name>-report.html / .pdf   score, each question with the correct answer, skills, patterns, next steps
"""
import argparse
import datetime as dt
import html
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

RESULTS = {"right", "wrong", "partial", "unread"}
SYM = {"right": "✓", "wrong": "✗", "partial": "½", "unread": "?"}
COL = {"right": "#2b9348", "wrong": "#d62828", "partial": "#e09f3e", "unread": "#6c757d"}


def esc(s):
    return html.escape(str(s if s is not None else ""))


def tex_to_text(s):
    """Light clean-up of TeX for plain-HTML reports."""
    s = str(s if s is not None else "")
    s = re.sub(r"\\[td]?frac\{([^}]*)\}\{([^}]*)\}", r"\1/\2", s)
    s = s.replace("\\times", "×").replace("\\div", "÷").replace("\\cdot", "·").replace("\\le", "≤").replace("\\ge", "≥")
    s = s.replace("\\$", "$").replace("$", "").replace("\\%", "%").replace("\\,", " ").replace("\\pi", "π").replace("^\\circ", "°")
    s = re.sub(r"\^\{?2\}?", "²", s)
    s = re.sub(r"\^\{?3\}?", "³", s)
    s = re.sub(r"\\text\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\[a-zA-Z]+", "", s).replace("{", "").replace("}", "")
    return s.strip()


def validate(g):
    problems = []
    for q in g["questions"]:
        if not isinstance(q.get("earned"), (int, float)):
            problems.append(f"{q['id']}: set earned (0 to {q['points']})")
        elif q["earned"] < 0 or q["earned"] > float(q["points"]) + 1e-9:
            problems.append(f"{q['id']}: earned {q['earned']} is outside 0..{q['points']}")
        if q.get("result") not in RESULTS:
            problems.append(f"{q['id']}: set result to right | wrong | partial | unread")
        elif q["result"] != "right" and not (q.get("student_hint") or "").strip():
            problems.append(f"{q['id']}: {q['result']} answers need a student_hint (a nudge, not the answer)")
    return problems


def student_answer_text(q):
    bits = []
    for f in q.get("fields") or []:
        v = f.get("student")
        if v in (None, "", []):
            continue
        if isinstance(v, list):
            v = "; ".join(("(" + ", ".join(str(x) for x in p) + ")") if isinstance(p, list) and len(p) > 1 else str(p[0] if isinstance(p, list) else p) for p in v)
        bits.append(str(v))
    return " · ".join(bits) if bits else (q.get("read_as") or "")


def base_css():
    # all three subsets: a report or hint may contain names and words in any supported language
    return C.font_face_css("Lexend", subsets=("latin", "latin-ext", "vietnamese")) + """
@page { size: 8.5in 11in; margin: 0.6in; }
body { font-family: 'Lexend', Arial, sans-serif; color: #1d2433; font-size: 13px; line-height: 1.45; margin: 0; }
h1 { font-size: 24px; margin: 0 0 2px; } h2 { font-size: 16px; margin: 22px 0 8px; color: #2a6fdb; }
.muted { color: #5b6573; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; vertical-align: top; padding: 6px 8px; border-bottom: 1px solid #e3e7ec; }
th { color: #5b6573; font-weight: 700; font-size: 12px; }
.sym { display: inline-flex; width: 24px; height: 24px; border-radius: 50%; color: #fff; align-items: center; justify-content: center; font-weight: 700; }
.score { display: flex; gap: 22px; align-items: center; margin: 16px 0 6px; padding: 16px 20px; background: #f3f6fb; border-radius: 14px; }
.big { font-size: 40px; font-weight: 700; line-height: 1; }
.bar { height: 12px; background: #e3e7ec; border-radius: 6px; overflow: hidden; width: 160px; }
.bar > span { display: block; height: 100%; }
ul { margin: 4px 0; padding-left: 20px; } li { margin: 3px 0; }
tr { break-inside: avoid; } h2 { break-after: avoid; }
"""


def report_html(g, total, earned):
    sub, ws, rep = g["submission"], g["worksheet"], g.get("report") or {}
    who = sub.get("student") or "Student"
    pct = round(100 * earned / total) if total else 0
    skills = {}
    for q in g["questions"]:
        s = q.get("skill") or "other"
        e, p = skills.get(s, (0.0, 0.0))
        skills[s] = (e + float(q["earned"]), p + float(q["points"]))
    rows = []
    for q in g["questions"]:
        r = q["result"]
        correct = q.get("display") or "; ".join(f"{p.get('letter')}) {p.get('display')}" for p in (q.get("parts") or []))
        note = q.get("parent_note") or ((q.get("misconception") or {}).get("why") if q.get("misconception") else "") or ""
        rows.append(f"<tr><td><b>{q['number']}</b></td><td><span class='sym' style='background:{COL[r]}'>{SYM[r]}</span></td>"
                    f"<td>{q['earned']:g}/{float(q['points']):g}</td><td>{esc(tex_to_text(student_answer_text(q)))}</td>"
                    f"<td>{esc(tex_to_text(correct))}</td><td>{esc(tex_to_text(note))}</td></tr>")
    srows = []
    for s, (e, p) in sorted(skills.items(), key=lambda kv: kv[1][0] / max(kv[1][1], 1e-9)):
        frac = e / p if p else 0
        col = "#2b9348" if frac >= 0.85 else "#e09f3e" if frac >= 0.6 else "#d62828"
        srows.append(f"<tr><td>{esc(s)}</td><td>{e:g}/{p:g}</td><td><div class='bar'><span style='width:{frac * 100:.0f}%;background:{col}'></span></div></td></tr>")

    def lst(items):
        return "<ul>" + "".join(f"<li>{esc(tex_to_text(i))}</li>" for i in items) + "</ul>" if items else "<p class='muted'>—</p>"
    gen = ("<p class='muted'>The answer key was generated during checking (no original key was found), so double-check any "
           "answer marked wrong.</p>") if ws.get("source") == "generated" else ""
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><title>Report · {esc(ws.get('title'))} · {esc(who)}</title>
<style>{base_css()}</style></head><body>
<div class="muted">Homework report · {esc(ws.get('id') or '')} · checked {dt.date.today():%b %d, %Y}</div>
<h1>{esc(ws.get('title') or 'Homework')}</h1>
<div class="muted">{esc(who)}{(' · ' + esc(sub.get('date'))) if sub.get('date') else ''}{(' · grade ' + esc(ws.get('grade'))) if ws.get('grade') is not None else ''}</div>
<div class="score"><div class="big">{earned:g}/{total:g}</div><div><div style="font-size:20px;font-weight:700">{pct}%</div>
<div class="muted">{sum(q['result'] == 'right' for q in g['questions'])} of {len(g['questions'])} questions fully right</div></div></div>
{gen}
<h2>What went well</h2>{lst(rep.get('strengths'))}
<h2>Patterns in the mistakes</h2>{lst(rep.get('patterns'))}
<h2>What to practise next</h2>{lst(rep.get('next_steps'))}
<h2>Skills</h2><table><tr><th>Skill</th><th>Points</th><th></th></tr>{''.join(srows)}</table>
<h2>Every question</h2>
<table><thead><tr><th>#</th><th></th><th>Pts</th><th>Student's answer</th><th>Correct answer</th><th>Note</th></tr></thead>{''.join(rows)}</table>
</body></html>"""


def marks_payload(g, total, earned):
    return {"earned": earned, "total": total, "message": (g.get("report") or {}).get("message_to_student") or "",
            "questions": {q["id"]: {"result": q["result"], "earned": q["earned"], "points": q["points"],
                                    "hint": tex_to_text(q.get("student_hint") or ("Nice work!" if q["result"] == "right" else ""))} for q in g["questions"]}}


def mark_html(g, total, earned, dest):
    src = pathlib.Path(g["submission"]["path"]).read_text(encoding="utf-8")
    block = f'<script id="hw-marks" type="application/json">{C.json_for_script(marks_payload(g, total, earned))}</script>'
    src = re.sub(r'<script id="hw-marks" type="application/json">.*?</script>\n?', "", src, flags=re.S)
    m = re.search(r'<script id="hw-answers" type="application/json">.*?</script>', src, re.S)
    if not m:
        sys.exit("error: the submission has no hw-answers block; is this a saved homework copy?")
    src = src[:m.end()] + "\n" + block + src[m.end():]
    dest.write_text(src, encoding="utf-8")


def feedback_html(g, total, earned):
    who = g["submission"].get("student") or ""
    msg = (g.get("report") or {}).get("message_to_student") or ""
    items = []
    for q in g["questions"]:
        r = q["result"]
        hint = q.get("student_hint") or ("Nice work!" if r == "right" else "")
        items.append(f"<div class='fb'><span class='sym' style='background:{COL[r]}'>{SYM[r]}</span><b>{q['number']}.</b>"
                     f"<span class='pts'>{q['earned']:g}/{float(q['points']):g}</span><span>{esc(tex_to_text(hint))}</span></div>")
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>{base_css()}
.fb {{ display: flex; gap: 10px; align-items: flex-start; padding: 7px 0; border-bottom: 1px solid #e3e7ec; font-size: 15px; }}
.fb .pts {{ color: #5b6573; min-width: 44px; }} .fb b {{ min-width: 2em; }} .sym {{ flex: 0 0 auto; }}
</style></head><body><h1>Feedback{(' for ' + esc(who)) if who else ''}</h1>
<div class="score"><div class="big">{earned:g}/{total:g}</div><div style="font-size:15px">{esc(msg)}</div></div>
<p class="muted">Look again at the ones marked ✗ or ½. The hints point you in the right direction.</p>{''.join(items)}</body></html>"""


def overlay_html(g, key, pages):
    layout = {q["q"]: q for q in (key.get("layout") or {}).get("questions", [])}
    per_page = [[] for _ in range(pages)]
    for q in g["questions"]:
        L = layout.get(q["id"])
        if not L or L["page"] >= pages:
            continue
        r = L["rect"]
        res = q["result"]
        per_page[L["page"]].append(
            f"<div class='m' style='left:{max(3, r['x'] - 42)}px;top:{r['y']}px;border-color:{COL[res]};color:{COL[res]}'>{SYM[res]}</div>"
            f"<div class='p' style='left:{max(1, r['x'] - 46)}px;top:{r['y'] + 34}px;color:{COL[res]}'>{q['earned']:g}/{float(q['points']):g}</div>")
    body = "".join(f"<div class='pg'>{''.join(items)}</div>" for items in per_page)
    return f"""<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@page {{ size: 8.5in 11in; margin: 0; }} html, body {{ margin: 0; background: transparent; }}
.pg {{ position: relative; width: 816px; height: 1056px; overflow: hidden; break-after: page; }}
.pg:last-child {{ break-after: auto; }}
.m {{ position: absolute; width: 32px; height: 32px; border: 2.5px solid; border-radius: 50%; background: #fff;
     font: 700 19px Arial, sans-serif; display: flex; align-items: center; justify-content: center; box-sizing: border-box; }}
.p {{ position: absolute; width: 42px; text-align: center; font: 700 13px Arial, sans-serif; }}
</style></head><body>{body}</body></html>"""


def mark_pdf(g, key, total, earned, dest, work):
    from pypdf import PdfReader, PdfWriter, Transformation
    chrome = C.require_chrome()
    src = PdfReader(g["submission"]["path"])
    writer = PdfWriter(clone_from=src)
    n = len(writer.pages)
    if key and key.get("layout"):
        ov_html = work / "overlay.html"
        ov_html.write_text(overlay_html(g, key, min(n, key.get("pages") or n)), encoding="utf-8")
        ov_pdf = C.print_pdf(chrome, ov_html.as_uri(), work / "overlay.pdf")
        ov = PdfReader(str(ov_pdf))
        for i, op in enumerate(ov.pages):
            if i >= n:
                break
            page = writer.pages[i]
            sx = float(page.mediabox.width) / float(op.mediabox.width)
            sy = float(page.mediabox.height) / float(op.mediabox.height)
            page.merge_transformed_page(op, Transformation().scale(sx, sy))
    fb_html = work / "feedback.html"
    fb_html.write_text(feedback_html(g, total, earned), encoding="utf-8")
    fb_pdf = C.print_pdf(chrome, fb_html.as_uri(), work / "feedback.pdf")
    for p in PdfReader(str(fb_pdf)).pages:
        writer.add_page(p)
    with open(dest, "wb") as fh:
        writer.write(fh)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("grading")
    ap.add_argument("--out", help="folder for the outputs (default: next to the submission)")
    a = ap.parse_args()
    gpath = pathlib.Path(a.grading).expanduser().resolve()
    g = json.loads(gpath.read_text())
    if g.get("status") != "ready":
        sys.exit(f"error: grading.json status is {g.get('status')!r}; run check_prep.py with a key first")
    problems = validate(g)
    if problems:
        print("grading.json is not finished:")
        for p in problems:
            print("  -", p)
        sys.exit(1)
    total = sum(float(q["points"]) for q in g["questions"])
    earned = round(sum(float(q["earned"]) for q in g["questions"]), 2)
    sub = pathlib.Path(g["submission"]["path"])
    out = pathlib.Path(a.out).expanduser().resolve() if a.out else sub.parent
    out.mkdir(parents=True, exist_ok=True)
    stem = re.sub(r"-marked$", "", sub.stem)
    work = pathlib.Path(g.get("work") or gpath.parent)
    key = None
    if g["worksheet"].get("key_path"):
        try:
            key = json.loads(pathlib.Path(g["worksheet"]["key_path"]).read_text())
        except (OSError, json.JSONDecodeError):
            key = None

    if g["submission"]["kind"] == "html":
        marked = out / f"{stem}-marked.html"
        mark_html(g, total, earned, marked)
    else:
        marked = out / f"{stem}-marked.pdf"
        mark_pdf(g, key, total, earned, marked, work)
    rep_html = out / f"{stem}-report.html"
    rep_html.write_text(report_html(g, total, earned), encoding="utf-8")
    rep_pdf = C.print_pdf(C.require_chrome(), rep_html.as_uri(), out / f"{stem}-report.pdf")
    g["summary"]["final"] = {"earned": earned, "total": total, "marked": str(marked), "report_pdf": str(rep_pdf)}
    gpath.write_text(json.dumps(g, indent=1, ensure_ascii=False))
    print(f"score    {earned:g}/{total:g} ({round(100 * earned / total) if total else 0}%)")
    print(f"marked   {marked}")
    print(f"report   {rep_pdf}")
    print(f"report   {rep_html}")


if __name__ == "__main__":
    main()
