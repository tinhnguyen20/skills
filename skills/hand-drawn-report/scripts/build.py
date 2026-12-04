#!/usr/bin/env python3
"""Assemble a hand-drawn report page and render it with headless Chrome.

    python3 build.py PAGE_JS --out OUT_BASE [--title "Page title"] [--png PATH] [--zoom] [--no-pdf] [--scale N]

PAGE_JS is the page's own code (data + HD.page(...) drawing). The script wraps it
in assets/template.html together with assets/hd-kit.js and writes:

    OUT_BASE.html          single self-contained page (d3, rough.js and fonts load from CDNs)
    OUT_BASE.pdf           one US Letter page, print-ready            (skip with --no-pdf)
    <png>                  full-page preview at 1x, 816x1056 (default: next to PAGE_JS)
    <png stem>.q1..q4.png  four quarter-page close-ups at 2x, 816x1056 each (only with --zoom)

The previews are sized for reading with an image tool: a 1x page costs about a
quarter of the tokens of a 2x one, and the 2x close-ups show the fine detail.

It then prints the kit's layout report. Exit status is 1 when the page has errors
(a script error, text off the page or overlapping other text, or a PDF that is
not exactly one page), so you can loop until it exits 0.

Needs Google Chrome or Chromium (set CHROME=/path/to/chrome to choose one) and network
access for the CDN scripts and Google Fonts.
"""
import argparse
import concurrent.futures as cf
import glob
import html
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

SKILL = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE = SKILL / "assets" / "template.html"
KIT = SKILL / "assets" / "hd-kit.js"
W, H = 816, 1056


def find_chrome():
    env = os.environ.get("CHROME") or os.environ.get("CHROME_PATH")
    if env and os.path.exists(env):
        return env
    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"):
        p = shutil.which(name)
        if p:
            return p
    home = pathlib.Path.home()
    for pattern in (
        "Library/Caches/ms-playwright/chromium-*/chrome-mac*/Chromium.app/Contents/MacOS/Chromium",
        "Library/Caches/ms-playwright/chromium-*/chrome-mac*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
        ".cache/ms-playwright/chromium-*/chrome-linux*/chrome",
    ):
        hits = sorted(glob.glob(str(home / pattern)))
        if hits:
            return hits[-1]
    return None


def run_chrome(chrome, args, url, timeout=120):
    with tempfile.TemporaryDirectory(prefix="hd-chrome-") as profile:
        cmd = [
            chrome, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
            "--hide-scrollbars", "--mute-audio", f"--user-data-dir={profile}",
            "--run-all-compositor-stages-before-draw", "--virtual-time-budget=25000",
            *args, url,
        ]
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)


def pdf_pages(pdf_path):
    data = pathlib.Path(pdf_path).read_bytes()
    pages = len(re.findall(rb"/Type\s*/Page(?![a-zA-Z])", data))
    box = re.search(rb"/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]", data)
    size = None
    if box:
        x0, y0, x1, y1 = (float(v) for v in box.groups())
        size = (round((x1 - x0) / 72, 2), round((y1 - y0) / 72, 2))
    return pages, size


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("page_js")
    ap.add_argument("--out", required=True, help="output path without extension, e.g. ./darts-explained")
    ap.add_argument("--title", help="document <title> (default: derived from --out)")
    ap.add_argument("--png", help="where to write the preview PNG (default: next to PAGE_JS)")
    ap.add_argument("--zoom", action="store_true", help="also write four 2x quarter-page close-ups (for the final check)")
    ap.add_argument("--scale", type=float, default=1, help="device scale of the full-page preview (default 1)")
    ap.add_argument("--no-pdf", action="store_true", help="skip the PDF (faster while iterating)")
    a = ap.parse_args()

    page_js = pathlib.Path(a.page_js).read_text(encoding="utf-8")
    if re.search(r"</script", page_js, re.I):
        sys.exit("error: the page code contains '</script'; split it, e.g. '<\\/script'")
    out = pathlib.Path(a.out).expanduser().resolve()
    if out.suffix.lower() in (".html", ".pdf"):
        out = out.with_suffix("")
    out.parent.mkdir(parents=True, exist_ok=True)
    title = a.title or out.name.replace("-", " ").replace("_", " ").title()

    doc = (TEMPLATE.read_text(encoding="utf-8")
           .replace("__TITLE__", html.escape(title))
           .replace("/*__KIT__*/", KIT.read_text(encoding="utf-8"))
           .replace("/*__PAGE__*/", page_js))
    html_path = out.with_suffix(".html")
    html_path.write_text(doc, encoding="utf-8")

    chrome = find_chrome()
    if not chrome:
        print(f"wrote {html_path}")
        sys.exit("error: no Chrome/Chromium found; set CHROME=/path/to/chrome (the HTML is written, but nothing was rendered or checked)")

    url = html_path.as_uri()
    png = pathlib.Path(a.png).expanduser().resolve() if a.png else pathlib.Path(a.page_js).resolve().with_name(out.name + ".preview.png")
    png.parent.mkdir(parents=True, exist_ok=True)
    pdf = out.with_suffix(".pdf")

    jobs = {
        "dom": (["--dump-dom", f"--window-size={W},{H}"], url + "?shot"),
        "png": ([f"--screenshot={png}", f"--window-size={W},{H}", f"--force-device-scale-factor={a.scale:g}"], url + "?shot"),
    }
    if not a.no_pdf:
        jobs["pdf"] = ([f"--print-to-pdf={pdf}", "--no-pdf-header-footer", "--print-to-pdf-no-header"], url + "?shot")
    if a.zoom:
        for i, (cx, cy) in enumerate([(0, 0), (W // 2, 0), (0, H // 2), (W // 2, H // 2)], 1):
            q = png.with_name(png.stem + f".q{i}.png")
            jobs[f"q{i}"] = ([f"--screenshot={q}", f"--window-size={W // 2},{H // 2}", "--force-device-scale-factor=2"], url + f"?shot&crop={cx},{cy}")

    with cf.ThreadPoolExecutor(max_workers=len(jobs)) as ex:
        futs = {k: ex.submit(run_chrome, chrome, args, u) for k, (args, u) in jobs.items()}
        res = {k: f.result() for k, f in futs.items()}

    dom = res["dom"].stdout
    m = re.search(r'<script id="layout-report" type="application/json">(.*?)</script>', dom, re.S)
    try:
        rep = json.loads(m.group(1)) if m else {}
    except json.JSONDecodeError:
        rep = {}
    errors = list(rep.get("errors", []))
    warnings = list(rep.get("warnings", []))
    if not rep.get("rendered"):
        errors.insert(0, {"type": "not-rendered", "message": "the page never finished drawing (script error, or d3/rough/fonts failed to load)"})

    pages = size = None
    if not a.no_pdf:
        if pdf.exists():
            pages, size = pdf_pages(pdf)
            if pages != 1:
                errors.append({"type": "pdf-pages", "message": f"PDF has {pages} pages; it must be exactly 1"})
            if size and size != (8.5, 11.0):
                warnings.append({"type": "pdf-size", "message": f"PDF page is {size[0]}x{size[1]} in, expected 8.5x11"})
        else:
            errors.append({"type": "pdf-missing", "message": res["pdf"].stderr[-400:]})

    print(f"html   {html_path}")
    if not a.no_pdf:
        print(f"pdf    {pdf}  ({pages} page{'s' if pages != 1 else ''}{f', {size[0]}x{size[1]} in' if size else ''})")
    print(f"png    {png}")
    if a.zoom:
        print("zoom   " + "  ".join(str(png.with_name(png.stem + f'.q{i}.png')) for i in range(1, 5)) + "   (q1 top-left, q2 top-right, q3 bottom-left, q4 bottom-right)")
    st = rep.get("stats") or {}
    if st:
        print(f"stats  {st.get('panels')} panels, {st.get('texts')} text items, {st.get('shapes')} shapes, "
              f"{st.get('words')} words, content y {st.get('contentTop')}..{st.get('contentBottom')} of {H}, smallest text {st.get('smallestText')}px")
    print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
    for e in errors:
        print("  ERROR  ", json.dumps(e, ensure_ascii=False))
    for w in warnings[:40]:
        print("  warn   ", json.dumps(w, ensure_ascii=False))
    if len(warnings) > 40:
        print(f"  ... {len(warnings) - 40} more warnings")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
