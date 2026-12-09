#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9"
# dependencies = ["pypdf>=4", "pypdfium2>=4", "pillow>=10"]
# ///
"""Build a homework worksheet from a WORKSHEET spec (worksheet.js).

    uv run build.py WORK/worksheet.js --out OUT [--no-pdf] [--zoom] [--slug NAME] [--new-id]

Writes
    OUT/<slug>/student/<slug>.html          interactive, single file, works offline (no answers inside)
    OUT/<slug>/student/<slug>.pdf           print / Apple Pencil copy with fillable answer boxes
    OUT/<slug>/teacher/<slug>-answer-key.pdf / .html   answers, worked solutions, rubric
    OUT/<slug>/teacher/key.json             answer bank + rubric + layout map, read by check_prep.py
    OUT/<slug>/teacher/worksheet.js         the source spec (rebuild or make variants from it)
    WORK/previews/student-p<N>.png, key-p<N>.png   1x page previews (2x halves with --zoom)
and registers the worksheet id in ~/.homework/index.json so /homework check can find the key later.

Exit status 1 while the layout report has errors.
"""
import argparse
import concurrent.futures as cf
import datetime as dt
import html
import json
import pathlib
import re
import secrets
import shutil
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common as C  # noqa: E402


def slugify(s):
    s = re.sub(r"\$[^$]*\$", "", s or "")
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return s[:48].strip("-") or "worksheet"


def guess(spec_text, key):
    m = re.search(rf"\b{key}\s*:\s*(['\"`])(.+?)\1", spec_text)
    return m.group(2) if m else None


def compose(view, spec_text, wid, title, lang="en"):
    t = (C.ASSETS / "template.html").read_text(encoding="utf-8")
    subs = C.lang_subsets(lang)
    fonts = C.font_face_css("Andika", subsets=subs) + "\n" + C.font_face_css("Lexend", subsets=subs)
    build = json.dumps({"view": view, "id": wid})
    parts = {
        "/*__ID__*/": wid,
        "/*__LANG__*/": html.escape(lang),
        "/*__TITLE__*/": html.escape(title),
        "/*__FONTS__*/": fonts,
        "/*__KATEX_CSS__*/": C.katex_css(None),
        "/*__STYLE__*/": (C.ASSETS / "worksheet.css").read_text(encoding="utf-8"),
        "/*__D3__*/": C.vendor("d3.min.js"),
        "/*__KATEX__*/": C.vendor("katex.min.js"),
        "/*__MHCHEM__*/": C.vendor("mhchem.min.js"),
        "/*__FIGURES__*/": (C.ASSETS / "figures.js").read_text(encoding="utf-8"),
        "/*__RENDER__*/": (C.ASSETS / "render.js").read_text(encoding="utf-8"),
        "/*__BUILD__*/": build,
        "/*__SPEC__*/": spec_text,          # last, so nothing inside the spec is treated as a placeholder
    }
    for k, v in parts.items():
        t = t.replace(k, v)
    return t


def finalize(dom, report, title, slug, wid, view, lang="en"):
    """Dumped DOM -> deliverable HTML: subset fonts, add runtime (student), drop the report block."""
    if not dom.lstrip().lower().startswith("<!doctype"):
        dom = "<!DOCTYPE html>\n" + dom
    _, dom = C.extract_json_script(dom, "hw-report")
    font = (report.get("band") or {}).get("font", "Lexend")
    dom = re.sub(r'<style id="hw-fonts">.*?</style>', lambda _: f'<style id="hw-fonts">{C.font_face_css(font, subsets=C.lang_subsets(lang))}</style>', dom, count=1, flags=re.S)
    fams = C.katex_families_used(dom)
    dom = re.sub(r'<style id="hw-katex">.*?</style>', lambda _: f'<style id="hw-katex">{C.katex_css(fams) if fams else ""}</style>', dom, count=1, flags=re.S)
    head_extra = f'<meta name="homework-slug" content="{html.escape(slug)}">\n<meta name="generator" content="homework skill">\n'
    dom = dom.replace("</title>", "</title>\n" + head_extra, 1)
    if view == "student":
        runtime = (C.ASSETS / "runtime.js").read_text(encoding="utf-8")
        tail = '<script id="hw-answers" type="application/json">{}</script>\n<script>\n' + runtime + "\n</script>\n"
        i = dom.rfind("</body>")
        dom = dom[:i] + tail + dom[i:]
    return dom


# ------------------------------------------------------------------ checks on the finished student file

def strip_tex(s):
    return re.sub(r"\$\$.*?\$\$|\$[^$]*\$", " ", s or "", flags=re.S)


def visible_text(doc):
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", doc, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"\s+", " ", html.unescape(t)).lower()


def leak_check(student_html, key):
    problems = []
    scripts = re.findall(r"<script\b([^>]*)>", student_html, flags=re.I)
    for attrs in scripts:
        if 'id="hw-answers"' in attrs or attrs.strip() == "":
            continue
        problems.append(f"unexpected <script{attrs}> in the student file")
    if len([a for a in scripts if a.strip() == ""]) > 1:
        problems.append("more than one code script in the student file")
    for marker in ("WORKSHEET", "HW_RENDER", "hw-report"):
        if marker in student_html:
            problems.append(f"build marker {marker} left in the student file")
    text = visible_text(student_html)
    secrets_ = []
    for q in (key or {}).get("questions", []):
        secrets_ += [q.get("solution") or ""]
        secrets_ += [(r or {}).get("desc") or "" for r in (q.get("rubric") or [])]
        secrets_ += [(m or {}).get("why") or "" for m in (q.get("misconceptions") or [])]
        secrets_ += [(m or {}).get("hint") or "" for m in (q.get("misconceptions") or [])]
        for p in q.get("parts") or []:
            secrets_ += [p.get("solution") or ""]
    for s in secrets_:
        s2 = re.sub(r"\s+", " ", strip_tex(s)).strip().lower()
        s2 = re.sub(r"\*\*?", "", s2)
        if len(s2) >= 16 and s2 in text:
            problems.append(f'key text appears in the student file: "{s2[:60]}"')
    return problems


def offline_check(doc):
    bad = []
    for m in re.finditer(r'\b(?:src|href)\s*=\s*["\'](https?:)?//[^"\']+', doc, flags=re.I):
        bad.append(m.group(0)[:80])
    for m in re.finditer(r'url\(\s*["\']?https?://[^)]+\)', doc, flags=re.I):
        bad.append(m.group(0)[:80])
    for m in re.finditer(r'@import\s+["\']?https?://', doc, flags=re.I):
        bad.append(m.group(0)[:80])
    return bad


# ------------------------------------------------------------------ pdf post-processing

def pdf_name(field):
    return field.replace(".", "-")


def add_form_fields(pdf_path, layout, wid, title, font_pt, typed_text=True):
    from pypdf import PdfReader, PdfWriter
    from pypdf.generic import (ArrayObject, BooleanObject, DictionaryObject, FloatObject, NameObject,
                               NumberObject, TextStringObject)
    reader = PdfReader(str(pdf_path))
    writer = PdfWriter(clone_from=reader)
    helv = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"), NameObject("/Encoding"): NameObject("/WinAnsiEncoding"),
    })
    helv_ref = writer._add_object(helv)
    fields = ArrayObject()
    entries = []
    for q in layout["questions"]:
        for f in q["fields"]:
            # The PDF's built-in form font is Latin-1. For other alphabets (Vietnamese marks, Cyrillic, ...)
            # typed text would show as blanks, so those answers are handwritten on the PDF and typed in the HTML.
            if f["kind"] == "select" or (typed_text and f["kind"] in ("text", "textarea")):
                entries.append((q["page"], f))
    for f in layout.get("header", []) if typed_text else []:
        entries.append((f.get("page", 0), f))
    names = {}
    for page_i, f in entries:
        if page_i >= len(writer.pages):
            continue
        page = writer.pages[page_i]
        pw, ph = float(page.mediabox.width), float(page.mediabox.height)
        s = pw / C.PAGE_W
        r = f["rect"]
        inset = 2.5
        rect = [r["x"] * s + inset, ph - (r["y"] + r["h"]) * s + inset, (r["x"] + r["w"]) * s - inset, ph - r["y"] * s - inset]
        name = pdf_name(f["field"])
        names[name] = f["field"]
        multiline = f["kind"] == "textarea"
        size = min(font_pt, max(8.0, (rect[3] - rect[1]) * 0.62)) if not multiline else font_pt * 0.9
        annot = DictionaryObject({
            NameObject("/Type"): NameObject("/Annot"), NameObject("/Subtype"): NameObject("/Widget"),
            NameObject("/FT"): NameObject("/Tx"), NameObject("/T"): TextStringObject(name),
            NameObject("/TU"): TextStringObject(f"Answer {f['field']}"),
            NameObject("/Rect"): ArrayObject([FloatObject(round(v, 2)) for v in rect]),
            NameObject("/F"): NumberObject(4),
            NameObject("/DA"): TextStringObject(f"/Helv {size:.1f} Tf 0.106 0.31 0.839 rg"),
            NameObject("/Q"): NumberObject(0 if multiline or f["field"].startswith("_") else 1),
            NameObject("/P"): page.indirect_reference,
        })
        if multiline:
            annot[NameObject("/Ff")] = NumberObject(4096)
        ref = writer._add_object(annot)
        if "/Annots" not in page:
            page[NameObject("/Annots")] = ArrayObject()
        page["/Annots"].append(ref)
        fields.append(ref)
    acro = DictionaryObject({
        NameObject("/Fields"): fields, NameObject("/NeedAppearances"): BooleanObject(True),
        NameObject("/DA"): TextStringObject("/Helv 0 Tf 0 g"),
        NameObject("/DR"): DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/Helv"): helv_ref})}),
    })
    writer._root_object[NameObject("/AcroForm")] = writer._add_object(acro)
    writer.add_metadata({"/Title": title, "/Subject": f"Homework {wid}", "/HomeworkId": wid, "/Creator": "homework skill"})
    with open(pdf_path, "wb") as fh:
        writer.write(fh)
    return names


def pdf_page_count(path):
    from pypdf import PdfReader
    r = PdfReader(str(path))
    p = r.pages[0]
    return len(r.pages), (round(float(p.mediabox.width) / 72, 2), round(float(p.mediabox.height) / 72, 2))


def previews(pdf_path, prefix, outdir, zoom):
    import pypdfium2 as pdfium
    outdir.mkdir(parents=True, exist_ok=True)
    for old in outdir.glob(f"{prefix}-p*.png"):
        old.unlink()
    doc = pdfium.PdfDocument(str(pdf_path))
    out = []
    for i in range(len(doc)):
        page = doc[i]
        img = page.render(scale=96 / 72, may_draw_forms=False).to_pil()
        p = outdir / f"{prefix}-p{i + 1}.png"
        img.save(p)
        out.append(p)
        if zoom:
            big = page.render(scale=2 * 96 / 72, may_draw_forms=False).to_pil()
            w, h = big.size
            for k, box in enumerate([(0, 0, w, h // 2), (0, h // 2, w, h)], 1):
                zp = outdir / f"{prefix}-p{i + 1}.half{k}.png"
                big.crop(box).save(zp)
                out.append(zp)
    return out


# ------------------------------------------------------------------ main

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("spec", help="worksheet.js defining const WORKSHEET = {...}")
    ap.add_argument("--out", default=".", help="folder that receives <slug>/student and <slug>/teacher (default: .)")
    ap.add_argument("--slug", help="folder and file name (default: meta.slug or the title)")
    ap.add_argument("--work", help="working folder for previews (default: the spec's folder)")
    ap.add_argument("--no-pdf", action="store_true", help="skip PDFs and previews (faster while iterating)")
    ap.add_argument("--zoom", action="store_true", help="also write 2x half-page previews (final check)")
    ap.add_argument("--new-id", action="store_true", help="give the worksheet a new id instead of reusing the existing key's id")
    ap.add_argument("--no-register", action="store_true", help="don't record the id in ~/.homework/index.json")
    a = ap.parse_args()

    spec_path = pathlib.Path(a.spec).expanduser().resolve()
    spec_text = spec_path.read_text(encoding="utf-8")
    for asset in ("runtime.js", "render.js", "figures.js"):
        if re.search(r"</script", (C.ASSETS / asset).read_text(encoding="utf-8"), re.I):
            sys.exit(f"error: assets/{asset} contains '</script', which would end its inline script early")
    if re.search(r"</script", spec_text, re.I):
        sys.exit("error: worksheet.js contains '</script'; write '<\\/script' instead")
    title = guess(spec_text, "title") or "Worksheet"
    lang = (guess(spec_text, "lang") or "en").lower()
    slug = slugify(a.slug or guess(spec_text, "slug") or title)
    work = pathlib.Path(a.work).expanduser().resolve() if a.work else spec_path.parent
    base = pathlib.Path(a.out).expanduser().resolve() / slug
    student_dir, teacher_dir = base / "student", base / "teacher"
    student_dir.mkdir(parents=True, exist_ok=True)
    teacher_dir.mkdir(parents=True, exist_ok=True)
    build_dir = work / "_build"
    build_dir.mkdir(parents=True, exist_ok=True)

    key_path = teacher_dir / "key.json"
    wid = None
    if key_path.exists() and not a.new_id:
        try:
            wid = json.loads(key_path.read_text()).get("id")
        except json.JSONDecodeError:
            wid = None
    wid = wid or "HW-" + secrets.token_hex(3).upper()

    chrome = C.require_chrome()
    srcs = {}
    for view in ("student", "key"):
        p = build_dir / f"{view}.src.html"
        p.write_text(compose(view, spec_text, wid, re.sub(r"\$", "", title), lang), encoding="utf-8")
        srcs[view] = p
    with cf.ThreadPoolExecutor(2) as ex:
        doms = dict(zip(srcs, ex.map(lambda v: C.dump_dom(chrome, srcs[v].as_uri()), srcs)))

    errors, warnings = [], []
    reports = {}
    for view, dom in doms.items():
        rep, _ = C.extract_json_script(dom, "hw-report")
        if not rep:
            errors.append({"type": "not-rendered", "message": f"{view} view never finished rendering (open {srcs[view]} in Chrome and check the console)"})
            rep = {}
        reports[view] = rep
        if view == "student":
            errors += rep.get("errors", [])
            warnings += rep.get("warnings", [])
        else:
            errors += [e for e in rep.get("errors", []) if e.get("type") in ("script-error", "not-rendered", "too-tall", "overflow")]
    srep, krep = reports["student"], reports["key"]
    if not srep.get("rendered") or not krep.get("rendered"):
        print_report(errors, warnings, {}, None)
        sys.exit(1)

    # Copies already handed out must keep matching their own key: if answers or positions changed,
    # this is a different worksheet, so it gets a new id and the old key is kept beside the new one.
    old = None
    if key_path.exists():
        try:
            old = json.loads(key_path.read_text())
        except json.JSONDecodeError:
            old = None
    if old and old.get("id") == wid:
        new_key = krep.get("key") or {}
        now = {"fields": new_key.get("fields"), "layout": srep.get("layout")}
        if json.loads(json.dumps(now)) != {k: old.get(k) for k in now}:
            previous, wid = wid, "HW-" + secrets.token_hex(3).upper()
            doms = {v: d.replace(previous, wid) for v, d in doms.items()}
            reg = C.load_registry()
            if previous in reg:
                archive = teacher_dir / f"key-{previous}.json"
                archive.write_text(json.dumps(old, indent=1, ensure_ascii=False), encoding="utf-8")
                reg[previous] = str(archive)
                C.save_registry(reg)
            warnings.append({"type": "new-id", "message": f"the worksheet changed, so its id is now {wid} (was {previous}); hand out the new files"})

    student_html = finalize(doms["student"], srep, title, slug, wid, "student", lang)
    key_html = finalize(doms["key"], krep, title, slug, wid, "key", lang)
    shtml = student_dir / f"{slug}.html"
    khtml = teacher_dir / f"{slug}-answer-key.html"
    shtml.write_text(student_html, encoding="utf-8")
    khtml.write_text(key_html, encoding="utf-8")

    for p in leak_check(student_html, krep.get("key")):
        errors.append({"type": "answer-leak", "message": p})
    for p in offline_check(student_html):
        errors.append({"type": "not-offline", "message": f"external reference in the student file: {p}"})

    spdf = student_dir / f"{slug}.pdf"
    kpdf = teacher_dir / f"{slug}-answer-key.pdf"
    pdf_names = {}
    shots = []
    if not a.no_pdf:
        with cf.ThreadPoolExecutor(2) as ex:
            list(ex.map(lambda x: C.print_pdf(chrome, x[0].as_uri(), x[1]), [(shtml, spdf), (khtml, kpdf)]))
        n, size = pdf_page_count(spdf)
        if n != srep.get("pages"):
            errors.append({"type": "pdf-pages", "message": f"student PDF has {n} pages but the layout has {srep.get('pages')}; something overflowed in print"})
        if size != (8.5, 11.0):
            warnings.append({"type": "pdf-size", "message": f"student PDF page is {size[0]}x{size[1]} in"})
        font_pt = srep["band"].get("font") and {"k2": 16, "g35": 13.5, "g68": 12, "g912": 11}.get(srep["band"]["id"], 12)
        pdf_names = add_form_fields(spdf, srep["layout"], wid, re.sub(r"\$", "", title), font_pt,
                                    typed_text=lang.split("-")[0] in C.LATIN1_LANGS)
        shots = previews(spdf, "student", work / "previews", a.zoom) + previews(kpdf, "key", work / "previews", a.zoom)

    key = krep.get("key") or {}
    keyjson = {
        "schema": 1,
        "id": wid,
        "slug": slug,
        "title": re.sub(r"\$", "", title),
        "built": dt.datetime.now().isoformat(timespec="seconds"),
        "source": "homework-skill",
        "meta": key.get("meta"),
        "band": srep.get("band"),
        "mode": srep.get("mode"),
        "pages": srep.get("pages"),
        "questions": key.get("questions"),
        "fields": key.get("fields"),
        "layout": srep.get("layout"),
        "pdf_fields": pdf_names,
        "files": {
            "student_html": str(shtml), "student_pdf": str(spdf) if not a.no_pdf else None,
            "key_html": str(khtml), "key_pdf": str(kpdf) if not a.no_pdf else None,
        },
    }
    key_path.write_text(json.dumps(keyjson, indent=1, ensure_ascii=False), encoding="utf-8")
    shutil.copyfile(spec_path, teacher_dir / "worksheet.js")
    if not a.no_register and not errors:
        reg = C.load_registry()
        reg[wid] = str(key_path)
        C.save_registry(reg)

    print_report(errors, warnings, srep, {
        "id": wid, "student_html": shtml, "student_pdf": None if a.no_pdf else spdf,
        "key_pdf": None if a.no_pdf else kpdf, "key_json": key_path, "previews": shots,
        "size_kb": round(shtml.stat().st_size / 1024),
    })
    sys.exit(1 if errors else 0)


def print_report(errors, warnings, srep, files):
    if files:
        print(f"id       {files['id']}")
        print(f"student  {files['student_html']}  ({files['size_kb']} KB, offline)")
        if files["student_pdf"]:
            print(f"student  {files['student_pdf']}")
            print(f"key      {files['key_pdf']}")
        print(f"key      {files['key_json']}")
        if files["previews"]:
            print("preview  " + "  ".join(str(p) for p in files["previews"]))
    st = srep.get("stats") or {}
    if st:
        b = srep.get("band") or {}
        print(f"stats    band {b.get('name')} ({b.get('font')}), mode {srep.get('mode')}, {st.get('questions')} questions, "
              f"{st.get('points')} points, {st.get('fields')} answer fields, {st.get('figures')} figures, {st.get('katex')} equations, {st.get('pages')} page(s)")
    print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
    for e in errors:
        print("  ERROR  ", json.dumps(e, ensure_ascii=False))
    for w in warnings[:40]:
        print("  warn   ", json.dumps(w, ensure_ascii=False))
    if len(warnings) > 40:
        print(f"  ... {len(warnings) - 40} more warnings")


if __name__ == "__main__":
    main()
