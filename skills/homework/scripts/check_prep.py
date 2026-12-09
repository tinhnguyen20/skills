#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["pypdf>=4", "pypdfium2>=4", "pillow>=10"]
# ///
"""Prepare a finished homework for grading.

    uv run check_prep.py SUBMISSION [--key KEY] --work WORK

SUBMISSION  the student's saved .html copy, or the .pdf they wrote on (Apple Pencil, form fields or a scan).
--key       key.json, a worksheet folder (…/<slug> or …/teacher), or a teacher's answer key PDF/image.
            Optional: by default the key is found from the worksheet id (HTML meta, PDF metadata or the
            "HW-XXXXXX" in the footer) through ~/.homework/index.json and nearby teacher/key.json files.

Writes WORK/grading.json with every question: the student's typed answers, the expected answers, an
automatic result for objective boxes, and image crops (WORK/crops/) of anything that needs eyes: handwriting,
shown work, drawings, written explanations. Prints a table and the list of crops to read.

Exit status: 0 ready to review, 2 no key found (grading.json says what to do), 1 unreadable submission.
"""
import argparse
import ast
import base64
import html as htmlmod
import json
import math
import pathlib
import random
import re
import sys
import tempfile
import unicodedata

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402

ID_RE = re.compile(r"HW-[0-9A-F]{6}")


# ------------------------------------------------------------------ finding the worksheet id and its key

def html_id(text):
    m = re.search(r'<meta name="homework-id" content="([^"]+)"', text)
    return m.group(1) if m else None


def pdf_id(reader):
    meta = reader.metadata or {}
    for k in ("/HomeworkId",):
        if meta.get(k):
            return str(meta[k])
    for k in ("/Subject", "/Title", "/Keywords"):
        m = ID_RE.search(str(meta.get(k) or ""))
        if m:
            return m.group(0)
    for page in reader.pages[:4]:
        try:
            m = ID_RE.search(page.extract_text() or "")
        except Exception:  # noqa: BLE001
            m = None
        if m:
            return m.group(0)
    return None


def load_key(path):
    p = pathlib.Path(path).expanduser()
    if p.is_dir():
        for cand in (p / "teacher" / "key.json", p / "key.json"):
            if cand.exists():
                return json.loads(cand.read_text()), cand
        hits = sorted(p.glob("*/teacher/key.json")) + sorted(p.glob("*.key.json"))
        if len(hits) == 1:
            return json.loads(hits[0].read_text()), hits[0]
        return None, None
    if p.suffix.lower() == ".json" and p.exists():
        return json.loads(p.read_text()), p
    return None, None


def find_key(wid, submission, explicit):
    tried = []
    if explicit:
        k, p = load_key(explicit)
        if k:
            return k, p, tried
        ep = pathlib.Path(explicit).expanduser()
        if ep.exists():
            return None, ep, tried            # a teacher's own answer-key document: Claude reads it
        tried.append(f"--key {explicit} (not found)")
    if wid:
        reg = C.load_registry()
        if wid in reg:
            k, p = load_key(reg[wid])
            if k and k.get("id") == wid:
                return k, p, tried
            tried.append(f"registry entry {reg[wid]} (missing or different id)")
        roots = [submission.parent, *list(submission.parents)[1:3], pathlib.Path.cwd()]
        seen = set()
        for root in roots:
            for pattern in ("teacher/key.json", "teacher/key-HW-*.json", "*/teacher/key-HW-*.json", "*/*/teacher/key-HW-*.json", "*/teacher/key.json", "*/*/teacher/key.json", "*/*/*/teacher/key.json", "*.key.json"):
                for cand in root.glob(pattern):
                    if cand in seen:
                        continue
                    seen.add(cand)
                    try:
                        k = json.loads(cand.read_text())
                    except (json.JSONDecodeError, OSError):
                        continue
                    if k.get("id") == wid:
                        return k, cand, tried
        tried.append(f"searched {', '.join(str(r) for r in roots)} for teacher/key.json with id {wid}")
    # a generated key saved next to the submission by an earlier check
    side = submission.with_name(submission.stem + ".key.json")
    if side.exists():
        return json.loads(side.read_text()), side, tried
    return None, None, tried


# ------------------------------------------------------------------ answer comparison

def strip_marks(s):
    """Letters without accent or tone marks (Vietnamese dấu, Spanish tildes): 'ngã' -> 'nga'. đ/Đ have no mark to strip, so map them too."""
    s = unicodedata.normalize("NFD", s).replace("đ", "d").replace("Đ", "D")
    return unicodedata.normalize("NFC", "".join(c for c in s if not unicodedata.combining(c)))


def norm_text(s):
    # NFC first: an iPad keyboard may send "ã" as a + combining tilde, the key has it as one character
    s = unicodedata.normalize("NFC", htmlmod.unescape(str(s))).lower().strip()
    s = s.replace("−", "-").replace("–", "-").replace("’", "'")
    s = re.sub(r"\$([^$]*)\$", r"\1", s)
    s = re.sub(r"[\s]+", " ", s)
    return re.sub(r"[.!?;:,]+$", "", s).strip()


def parse_number(s):
    """'3', '-2.5', '3/4', '1 1/2', '$3.00', '25%', '12 cm', '1,200' -> float (None if not a number)."""
    if s is None:
        return None, False
    t = str(s).strip().lower().replace("−", "-").replace("–", "-").replace(",", "").replace("$", "").replace("\\", "")
    pct = t.endswith("%")
    t = t.rstrip("%").strip()
    t = re.sub(r"\s*[a-z°²³/ ]*[a-z°²³]+\.?$", "", t).strip()        # trailing unit words
    m = re.fullmatch(r"(-?\d+)\s+(\d+)\s*/\s*(\d+)", t)
    if m:
        w, n, d = map(int, m.groups())
        return (w + (n / d if w >= 0 else -n / d)), pct
    m = re.fullmatch(r"(-?\d*\.?\d+)\s*/\s*(-?\d*\.?\d+)", t)
    if m:
        n, d = map(float, m.groups())
        return (n / d if d else None), pct
    m = re.fullmatch(r"-?\d*\.?\d+(e-?\d+)?", t)
    if m:
        return float(t), pct
    return None, pct


def num_equal(student, answer, tol, accept):
    v, pct = parse_number(student)
    if v is None:
        return None
    ans = float(answer)
    tol = tol if tol is not None else 1e-6 * max(1.0, abs(ans))
    if abs(v - ans) <= tol + 1e-12:
        return True
    if pct and abs(v / 100 - ans) <= tol + 1e-12:
        return True
    for a in accept or []:
        av, _ = parse_number(a)
        if av is not None and abs(v - av) <= tol + 1e-12:
            return True
        if norm_text(a) == norm_text(student):
            return True
    return False


FUNCS = {"sqrt": math.sqrt, "sin": math.sin, "cos": math.cos, "tan": math.tan, "log": math.log10, "ln": math.log, "abs": abs, "exp": math.exp}
CONSTS = {"pi": math.pi}


def compile_expr(s):
    s = str(s).strip().lower()
    s = (s.replace("−", "-").replace("–", "-").replace("×", "*").replace("·", "*").replace("÷", "/").replace("^", "**")
         .replace("π", "pi").replace("√", "sqrt").replace("\\cdot", "*").replace("\\times", "*").replace("{", "(").replace("}", ")")
         .replace("\\frac", "").replace("\\", "").replace("²", "**2").replace("³", "**3"))
    s = re.sub(r"\$", "", s)
    if "=" in s:
        parts = s.split("=")
        if len(parts) != 2:
            return None
        s = f"({parts[0]})-({parts[1]})"
    if not re.fullmatch(r"[0-9a-z+\-*/().\s]*", s):
        return None
    raw = re.findall(r"\d+\.\d+|\d+|\.\d+|[a-z]+|\*\*|[-+*/()]", s)
    if "".join(raw) != re.sub(r"\s+", "", s):
        return None
    toks = []
    for t in raw:
        if t.isalpha() and t not in FUNCS and t not in CONSTS:
            toks += list(t)          # xy -> x y
        else:
            toks.append(t)
    out = []
    for t in toks:
        if out:
            prev = out[-1]
            left = re.fullmatch(r"[\d.]+|[a-z]+|\)", prev) and prev not in FUNCS
            right = re.fullmatch(r"[\d.]+|[a-z]+|\(", t)
            if left and right:
                out.append("*")
        out.append(t)
    expr = "".join(out)
    try:
        tree = ast.parse(expr, mode="eval")
    except SyntaxError:
        return None
    for node in ast.walk(tree):
        if not isinstance(node, (ast.Expression, ast.BinOp, ast.UnaryOp, ast.Constant, ast.Name, ast.Call, ast.Load,
                                 ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow, ast.USub, ast.UAdd)):
            return None
        if isinstance(node, ast.Call) and not (isinstance(node.func, ast.Name) and node.func.id in FUNCS):
            return None
    names = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)} - set(FUNCS) - set(CONSTS)
    code = compile(tree, "<expr>", "eval")
    return code, names


def expr_equal(student, answer, accept=None):
    a = compile_expr(answer)
    for cand in [student]:
        b = compile_expr(cand)
        if not a or not b:
            return None
        names = sorted(a[1] | b[1])
        rnd = random.Random(7)
        ratios = []
        ok = 0
        is_eq = "=" in str(answer)
        for _ in range(12):
            env = {n: rnd.uniform(-3.7, 4.3) for n in names}
            try:
                va = eval(a[0], {"__builtins__": {}}, {**FUNCS, **CONSTS, **env})
                vb = eval(b[0], {"__builtins__": {}}, {**FUNCS, **CONSTS, **env})
            except (ZeroDivisionError, ValueError, OverflowError, TypeError):
                continue
            if isinstance(va, complex) or isinstance(vb, complex):
                continue
            if is_eq:
                if abs(va) < 1e-9 and abs(vb) < 1e-9:
                    ok += 1
                    continue
                if abs(va) < 1e-9 or abs(vb) < 1e-9:
                    return False
                ratios.append(vb / va)
            else:
                if abs(va - vb) > 1e-6 * max(1, abs(va)):
                    return False
            ok += 1
        if ok < 4:
            return None
        if is_eq and ratios and (max(ratios) - min(ratios)) > 1e-6 * max(1, abs(ratios[0])):
            return False
        return True
    return None


def plot_score(student, f):
    """Return (fraction correct 0..1, note)."""
    pts = [p if isinstance(p, list) else [p] for p in (student or [])]
    if not pts:
        return 0.0, "nothing plotted"
    ans = f["answer"] or {}
    tol = float(f.get("tol") or 0.25)
    if ans.get("line"):
        if len(pts) < 2:
            return 0.0, "needs two points for a line"
        (x1, y1), (x2, y2) = pts[0][:2], pts[1][:2]
        good = 0
        for ax, ay in ans["line"]:
            if abs(x2 - x1) < 1e-12:
                d = abs(ax - x1)
            else:
                k = (y2 - y1) / (x2 - x1)
                d = abs(ay - (y1 + k * (ax - x1)))
            good += d <= tol
        return (1.0 if good == 2 else 0.0), f"line through {pts[0]} and {pts[1]}"
    key_pts = ans.get("segment") or ans.get("points") or []
    key_pts = [p if isinstance(p, list) else [p] for p in key_pts]
    left = list(pts)
    hit = 0
    for kp in key_pts:
        best = None
        for sp in left:
            d = max(abs(a - b) for a, b in zip(kp, sp))
            if d <= tol + 1e-9 and (best is None or d < best[0]):
                best = (d, sp)
        if best:
            hit += 1
            left.remove(best[1])
    extra = len(left)
    frac = max(0.0, (hit - extra) / max(1, len(key_pts)))
    return frac, f"{hit}/{len(key_pts)} points right" + (f", {extra} extra" if extra else "")


def find_misconception(f, student):
    for m in f.get("misconceptions") or []:
        if m.get("answer") is None:
            continue
        a = m["answer"]
        if isinstance(a, (int, float)) and not isinstance(a, bool):
            v, _ = parse_number(student)
            if v is not None and abs(v - float(a)) < 1e-9:
                return m
        elif norm_text(a) == norm_text(student):
            return m
    return None


def grade_field(f, student, marks_matter=False):
    """-> dict(result, earned, note, misconception).

    marks_matter: in a language worksheet (not English) the accent or tone marks are part of the spelling, so an answer with
    the right letters but wrong marks is wrong, not a wording difference for the reviewer."""
    pts = float(f.get("points") or 0)
    kind = f["kind"]
    blank = student is None or student == "" or student == []
    if blank:
        return {"result": "blank", "earned": 0.0, "note": "left blank"}
    if kind == "choice":
        ok = str(student).strip().upper() == str(f["answer"]).strip().upper()
    elif kind == "multi":
        chosen = {str(x).upper() for x in (student if isinstance(student, list) else [student])}
        correct = {str(x).upper() for x in f["answer"]}
        right, wrong = len(chosen & correct), len(chosen - correct)
        frac = max(0, right - wrong) / max(1, len(correct))
        res = "right" if frac == 1 else ("wrong" if frac == 0 else "partial")
        return {"result": res, "earned": round(pts * frac, 2), "note": f"{right} of {len(correct)} right choices" + (f", {wrong} wrong" if wrong else "")}
    elif kind == "number":
        ok = num_equal(student, f["answer"], f.get("tol"), f.get("accept"))
        if ok is None:
            return {"result": "review", "earned": None, "note": "not a plain number; read it"}
    elif kind == "text":
        cands = [f["answer"], *(f.get("accept") or [])]
        ok = norm_text(student) in {norm_text(c) for c in cands}
        if not ok and marks_matter and strip_marks(norm_text(student)) in {strip_marks(norm_text(c)) for c in cands}:
            return {"result": "wrong", "earned": 0.0, "marks_only": True, "misconception": find_misconception(f, student),
                    "note": "right letters but the accent/tone marks are wrong or missing; write the student_hint in the worksheet's language and point at the marks without giving the answer"}
        if not ok:
            return {"result": "review", "earned": None, "note": "wording differs from the key; judge it", "misconception": find_misconception(f, student)}
    elif kind == "expr":
        ok = any(expr_equal(student, c) for c in [f["answer"], *(f.get("accept") or [])])
        if ok is False or ok is None:
            eq = expr_equal(student, f["answer"])
            if eq is None:
                return {"result": "review", "earned": None, "note": "couldn't parse the expression; read it"}
            ok = bool(eq)
    elif kind == "plot":
        frac, note = plot_score(student, f)
        res = "right" if frac == 1 else ("wrong" if frac == 0 else "partial")
        return {"result": res, "earned": round(pts * frac, 2), "note": note}
    else:  # free
        return {"result": "review", "earned": None, "note": "written answer; judge it against the model answer"}
    out = {"result": "right" if ok else "wrong", "earned": pts if ok else 0.0}
    if not ok:
        m = find_misconception(f, student)
        if m:
            out["misconception"] = m
    return out


# ------------------------------------------------------------------ submission readers

def read_html(path, work):
    text = path.read_text(encoding="utf-8", errors="replace")
    data, _ = C.extract_json_script(text, "hw-answers")
    if not data or not data.get("fields"):
        return {"wid": html_id(text), "fields": {}, "images": {}, "student": "", "saved_at": None, "empty": True}
    images = {}
    crops = work / "crops"
    crops.mkdir(parents=True, exist_ok=True)
    for field, pad in (data.get("pads") or {}).items():
        png = pad.get("png") or ""
        if png.startswith("data:image/png;base64,"):
            p = crops / f"{field}.png"
            p.write_bytes(base64.b64decode(png.split(",", 1)[1]))
            images[field] = str(p)
    return {"wid": html_id(text) or data.get("id"), "fields": data.get("fields", {}), "images": images,
            "student": data.get("student") or data["fields"].get("_name", ""), "date": data.get("date") or data["fields"].get("_date", ""),
            "saved_at": data.get("savedAt")}


def read_pdf(path, work, key):
    from pypdf import PdfReader
    import pypdfium2 as pdfium
    reader = PdfReader(str(path))
    wid = pdf_id(reader)
    fields = {}
    try:
        raw = reader.get_fields() or {}
    except Exception:  # noqa: BLE001
        raw = {}
    names = (key or {}).get("pdf_fields") or {}
    for name, fobj in raw.items():
        v = fobj.get("/V") if isinstance(fobj, dict) else None
        if v not in (None, ""):
            fields[names.get(name, name.replace("-", "."))] = str(v).strip()
    doc = pdfium.PdfDocument(str(path))
    pages_dir = work / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    scale = 2 * 96 / 72
    page_imgs = []
    for i in range(len(doc)):
        img = doc[i].render(scale=scale, may_draw_forms=True).to_pil()
        p = pages_dir / f"p{i + 1}.png"
        img.save(p)
        page_imgs.append((img, p, float(doc[i].get_width()), float(doc[i].get_height())))
    return {"wid": wid, "fields": fields, "page_imgs": page_imgs, "student": fields.get("_name", ""), "date": fields.get("_date", ""), "pages": len(doc)}


def crop_questions(sub, key, work):
    """Crop every question block (and its work area) from rendered PDF pages using the layout map."""
    crops = work / "crops"
    crops.mkdir(parents=True, exist_ok=True)
    out = {}
    layout = (key or {}).get("layout") or {}
    for q in layout.get("questions", []):
        pi = q["page"]
        if pi >= len(sub["page_imgs"]):
            continue
        img, _, w_pt, h_pt = sub["page_imgs"][pi]
        sx, sy = img.width / C.PAGE_W, img.height / C.PAGE_H     # page may have been resized by an app
        r = q["rect"]
        pad = 10
        box = (max(0, int((r["x"] - pad) * sx)), max(0, int((r["y"] - pad) * sy)),
               min(img.width, int((r["x"] + r["w"] + pad) * sx)), min(img.height, int((r["y"] + r["h"] + pad) * sy)))
        p = crops / f"{q['q']}.png"
        img.crop(box).save(p)
        out[q["q"]] = str(p)
    head = [f for f in layout.get("header", []) if f.get("page", 0) == 0]
    if head and sub["page_imgs"]:
        img = sub["page_imgs"][0][0]
        sx, sy = img.width / C.PAGE_W, img.height / C.PAGE_H
        x0 = min(f["rect"]["x"] for f in head) - 60; y0 = min(f["rect"]["y"] for f in head) - 30
        x1 = max(f["rect"]["x"] + f["rect"]["w"] for f in head) + 10; y1 = max(f["rect"]["y"] + f["rect"]["h"] for f in head) + 8
        p = crops / "_name.png"
        img.crop((max(0, int(x0 * sx)), max(0, int(y0 * sy)), int(x1 * sx), int(y1 * sy))).save(p)
        out["_name"] = str(p)
    return out


# ------------------------------------------------------------------ main

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("submission")
    ap.add_argument("--key")
    ap.add_argument("--work", help="working folder (default: a new temp folder)")
    a = ap.parse_args()
    sub_path = pathlib.Path(a.submission).expanduser().resolve()
    if not sub_path.exists():
        sys.exit(f"error: {sub_path} not found")
    work = pathlib.Path(a.work).expanduser().resolve() if a.work else pathlib.Path(tempfile.mkdtemp(prefix="homework-check-"))
    work.mkdir(parents=True, exist_ok=True)
    kind = "html" if sub_path.suffix.lower() in (".html", ".htm") else "pdf" if sub_path.suffix.lower() == ".pdf" else "image"

    # first pass for the id (pdf fields need the key's name map, so read the pdf twice if needed)
    wid = None
    if kind == "html":
        wid = html_id(sub_path.read_text(encoding="utf-8", errors="replace"))
    elif kind == "pdf":
        from pypdf import PdfReader
        wid = pdf_id(PdfReader(str(sub_path)))
    if not wid:
        m = ID_RE.search(sub_path.name.upper())
        wid = m.group(0) if m else None
    key, key_path, tried = find_key(wid, sub_path, a.key)

    grading = {"schema": 1, "work": str(work),
               "submission": {"path": str(sub_path), "kind": kind},
               "worksheet": {"id": wid, "key_path": str(key_path) if key_path else None}}

    if kind == "image" or key is None:
        pages = []
        if kind == "pdf":
            import pypdfium2 as pdfium
            doc = pdfium.PdfDocument(str(sub_path))
            (work / "pages").mkdir(exist_ok=True)
            for i in range(len(doc)):
                p = work / "pages" / f"p{i + 1}.png"
                doc[i].render(scale=2 * 96 / 72, may_draw_forms=True).to_pil().save(p)
                pages.append(str(p))
        elif kind == "image":
            pages = [str(sub_path)]
        grading["status"] = "no-key" if key is None else "image"
        grading["pages"] = pages
        grading["key_document"] = str(key_path) if key_path else None
        grading["tried"] = tried
        grading["next"] = ("Read the page images. If a teacher's answer key document was given (key_document), read it; otherwise solve every "
                           "question yourself in code. Write a key next to the submission as <name>.key.json (see references/checking.md, "
                           "'No key'), then rerun check_prep.py with --key pointing at it.")
        (work / "grading.json").write_text(json.dumps(grading, indent=1, ensure_ascii=False))
        print(f"worksheet id {wid or '(none found)'}: no answer key found.")
        for t in tried:
            print("  tried", t)
        if key_path:
            print(f"  answer-key document supplied: {key_path}")
        print(f"page images: {' '.join(pages)}")
        print(f"grading.json: {work / 'grading.json'}  (status {grading['status']})")
        sys.exit(2)

    if kind == "html":
        sub = read_html(sub_path, work)
        if sub.get("empty"):
            sys.exit("error: this HTML has no saved answers in it. The student needs to tap 'Save my work' and send the saved copy, "
                     "not the original worksheet file.")
        crops = {}
    else:
        sub = read_pdf(sub_path, work, key)
        crops = crop_questions(sub, key, work)
    page_images = [str(pi[1]) for pi in sub.get("page_imgs", [])]
    if page_images:
        grading["pages"] = page_images

    generated = key.get("source") == "generated" or not key.get("fields")
    grading["worksheet"].update({"title": key.get("title"), "grade": (key.get("meta") or {}).get("grade"),
                                 "source": "generated" if generated else "homework-skill"})
    grading["submission"].update({"student": sub.get("student", ""), "date": sub.get("date", ""), "saved_at": sub.get("saved_at"),
                                  "pages": sub.get("pages")})
    fields_by_q = {}
    for f in key.get("fields") or []:
        fields_by_q.setdefault(f["q"], []).append(f)
    layout_q = {q["q"]: q for q in ((key.get("layout") or {}).get("questions") or [])}

    questions = []
    for q in key.get("questions") or []:
        qid = q["id"]
        entry = {k: q.get(k) for k in ("id", "number", "type", "prompt", "points", "skill", "display", "rubric", "solution", "parts")}
        entry["fields"] = []
        review = False
        work_imgs = []
        for f in fields_by_q.get(qid, []):
            student = sub["fields"].get(f["field"])
            g = grade_field(f, student, marks_matter=str((key.get("meta") or {}).get("lang") or "en").lower().split("-")[0] != "en")
            if kind == "pdf" and g["result"] == "blank":
                g = {"result": "review", "earned": None, "note": "no typed answer; read the handwriting in the crop"}
            entry["fields"].append({"field": f["field"], "kind": f["kind"], "student": student,
                                    "expected": f.get("answer"), "points": f.get("points"), **g})
            if g["result"] == "review":
                review = True
        for fld, img in sub.get("images", {}).items():
            if fld.split(".")[0] == qid:
                work_imgs.append(img)
        if qid in crops:
            entry["crop"] = crops[qid]
        elif q.get("page") and page_images and 0 < int(q["page"]) <= len(page_images):
            entry["page_image"] = page_images[int(q["page"]) - 1]
        entry["work_images"] = work_imgs
        auto = [x["earned"] for x in entry["fields"] if x["earned"] is not None]
        entry["auto_earned"] = round(sum(auto), 2) if auto else None
        all_right = entry["fields"] and all(x["result"] == "right" for x in entry["fields"])
        rubric_has_work = bool(q.get("rubric")) and len(q.get("rubric")) > 1
        # wrong answers on questions with a work rubric (partial credit for method) or any pencil work go to review
        if not entry["fields"] or (not all_right and (rubric_has_work or work_imgs)) or (kind == "pdf" and not all_right):
            review = True
        if kind == "pdf" and qid in layout_q and any(x["result"] != "right" for x in entry["fields"]):
            review = True
        entry["status"] = "review" if review else "auto"
        if review:
            entry.update({"earned": None, "result": None})
        else:
            pts = float(q.get("points") or 0)
            earned = entry["auto_earned"] or 0.0
            entry.update({"earned": earned, "result": "right" if abs(earned - pts) < 1e-9 else ("wrong" if earned == 0 else "partial")})
        mis = [x.get("misconception") for x in entry["fields"] if x.get("misconception")]
        entry["misconception"] = mis[0] if mis else None
        entry["student_hint"] = (mis[0].get("hint") if mis else None)
        entry["parent_note"] = None
        questions.append(entry)

    total = sum(float(q.get("points") or 0) for q in questions)
    auto_done = [q for q in questions if q["status"] == "auto"]
    grading["questions"] = questions
    grading["status"] = "ready"
    grading["summary"] = {"total": total, "auto_earned": round(sum(q["earned"] for q in auto_done), 2),
                          "auto_points": sum(float(q["points"] or 0) for q in auto_done),
                          "needs_review": [q["id"] for q in questions if q["status"] == "review"]}
    grading["report"] = {"message_to_student": None, "strengths": [], "patterns": [], "next_steps": []}
    out = work / "grading.json"
    out.write_text(json.dumps(grading, indent=1, ensure_ascii=False))

    # ---- print the table
    print(f"{grading['worksheet'].get('title')}  ·  {wid}  ·  key {key_path}")
    who = sub.get('student') or (f"(handwritten: read {crops['_name']} and set submission.student)" if crops.get('_name') else '(no name)')
    print(f"student {who}  ·  {kind} submission  ·  {len(questions)} questions, {total:g} points\n")
    print(f"{'Q':>3}  {'status':7} {'pts':>9}  field / student → expected")
    for q in questions:
        e = q["earned"]
        pts = f"{e:g}/{q['points']:g}" if e is not None else f"?/{q['points']:g}"
        print(f"{q['number']:>3}  {q['status']:7} {pts:>9}")
        for x in q["fields"]:
            st = json.dumps(x["student"], ensure_ascii=False) if x["student"] is not None else "—"
            ex = json.dumps(x["expected"], ensure_ascii=False)
            mis = f"  [misconception: {x['misconception'].get('why')}]" if x.get("misconception") else ""
            print(f"       {x['field']:<10} {x['result']:<7} {st[:40]} → {ex[:40]}  {x.get('note') or ''}{mis}")
        for img in ([q["crop"]] if q.get("crop") else []) + ([q["page_image"]] if q.get("page_image") else []) + q["work_images"]:
            print(f"       image {img}")
    if page_images and not crops:
        print("\nno layout map for this worksheet: read the page images  " + "  ".join(page_images))
    s = grading["summary"]
    print(f"\nauto-graded {len(auto_done)} questions: {s['auto_earned']:g}/{s['auto_points']:g}")
    print(f"needs review ({len(s['needs_review'])}): {', '.join(s['needs_review']) or 'none'}")
    print(f"grading.json: {out}")


if __name__ == "__main__":
    main()
