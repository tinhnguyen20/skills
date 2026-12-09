"""Shared helpers for the homework scripts: Chrome, the vendor cache, small HTML utilities."""
import base64
import glob
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request

SKILL = pathlib.Path(__file__).resolve().parent.parent
ASSETS = SKILL / "assets"
CACHE = pathlib.Path(os.environ.get("HOMEWORK_CACHE", pathlib.Path.home() / ".cache" / "homework-skill"))
REGISTRY = pathlib.Path(os.environ.get("HOMEWORK_REGISTRY", pathlib.Path.home() / ".homework" / "index.json"))
PAGE_W, PAGE_H = 816, 1056          # US Letter at 96 px/in
PX_TO_PT = 72 / 96

KATEX = "https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/"
FONTSOURCE = "https://cdn.jsdelivr.net/fontsource/fonts/"
VENDOR = {
    "d3.min.js": "https://cdn.jsdelivr.net/npm/d3@7.9.0/dist/d3.min.js",
    "katex.min.js": KATEX + "katex.min.js",
    "katex.min.css": KATEX + "katex.min.css",
    "mhchem.min.js": KATEX + "contrib/mhchem.min.js",
}
BODY_FONTS = {
    "Andika": "andika",
    "Atkinson Hyperlegible": "atkinson-hyperlegible",
    "Lexend": "lexend",
    "Caveat": "caveat",
}


# ---------------------------------------------------------------- vendor cache

def _fetch(url, dest):
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "homework-skill/1.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    tmp = dest.with_suffix(dest.suffix + ".part")
    tmp.write_bytes(data)
    tmp.replace(dest)


def vendor(name):
    """Return the text of a cached vendor file, downloading it the first time."""
    path = CACHE / name
    if not path.exists():
        url = VENDOR[name]
        print(f"downloading {url} (first run only)", file=sys.stderr)
        _fetch(url, path)
    return path.read_text(encoding="utf-8")


def _b64_file(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def katex_css(needed_families=None):
    """KaTeX CSS with its woff2 fonts inlined as data URLs.

    needed_families: set of KaTeX font family names to keep (e.g. {"KaTeX_Main"}); None keeps all.
    Other @font-face blocks are dropped, which keeps the student file small.
    """
    css = vendor("katex.min.css")
    out = []
    pos = 0
    for m in re.finditer(r"@font-face\{[^}]*\}", css):
        out.append(css[pos:m.start()])
        block = m.group(0)
        fam = re.search(r"font-family:\s*([A-Za-z0-9_]+)", block)
        weight = re.search(r"font-weight:\s*(\w+)", block)
        style = re.search(r"font-style:\s*(\w+)", block)
        fam = fam.group(1) if fam else ""
        key = f"{fam}|{weight.group(1) if weight else 'normal'}|{style.group(1) if style else 'normal'}"
        if needed_families is not None and fam not in needed_families and key not in needed_families:
            pos = m.end()
            continue
        woff2 = re.search(r"url\((fonts/[^)]+\.woff2)\)", block)
        if woff2:
            rel = woff2.group(1)
            path = CACHE / "katex" / rel
            if not path.exists():
                _fetch(KATEX + rel, path)
            src = f"src:url(data:font/woff2;base64,{_b64_file(path)}) format(\"woff2\")"
            block = re.sub(r"src:[^;}]*", src, block)
        out.append(block)
        pos = m.end()
    out.append(css[pos:])
    return "".join(out)


# unicode-range of each fontsource subset, so the browser only uses a file for the letters it covers
SUBSET_RANGES = {
    "latin": "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
    "latin-ext": "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
    "vietnamese": "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB",
}
# worksheet languages that need more than the plain latin subset (English and other Latin-1 languages need only latin)
LANG_SUBSETS = {"vi": ("latin", "latin-ext", "vietnamese")}
# languages whose letters all fit the PDF form fields' built-in font (Latin-1). Others get handwriting-only text boxes in the PDF.
LATIN1_LANGS = {"en", "es", "fr", "de", "it", "pt", "nl", "ca", "da", "sv", "nb", "no", "fi", "id", "ms", "sw"}


def lang_subsets(lang):
    return LANG_SUBSETS.get((lang or "en").lower().split("-")[0], ("latin",))


def font_face_css(family, weights=(400, 700), subsets=("latin",)):
    slug = BODY_FONTS[family]
    parts = []
    for sub in subsets:
        for w in weights:
            path = CACHE / "fonts" / f"{slug}-{sub}-{w}.woff2"
            if not path.exists():
                _fetch(f"{FONTSOURCE}{slug}@latest/{sub}-{w}-normal.woff2", path)
            parts.append(
                f"@font-face{{font-family:'{family}';font-style:normal;font-weight:{w};font-display:block;"
                f"src:url(data:font/woff2;base64,{_b64_file(path)}) format('woff2');unicode-range:{SUBSET_RANGES[sub]};}}"
            )
    return "\n".join(parts)


# KaTeX classes -> extra font families they need beyond the base set
KATEX_BASE = {"KaTeX_Main", "KaTeX_Math", "KaTeX_Size1", "KaTeX_Size2", "KaTeX_AMS"}
KATEX_BY_CLASS = {
    "mathcal": "KaTeX_Caligraphic", "mathfrak": "KaTeX_Fraktur", "mathscr": "KaTeX_Script",
    "mathsf": "KaTeX_SansSerif", "mathtt": "KaTeX_Typewriter", "size3": "KaTeX_Size3", "size4": "KaTeX_Size4",
    "mathboldsf": "KaTeX_SansSerif", "textsf": "KaTeX_SansSerif", "texttt": "KaTeX_Typewriter",
}


def katex_families_used(html_text):
    if 'class="katex' not in html_text:
        return set()
    fams = set(KATEX_BASE)
    for cls, fam in KATEX_BY_CLASS.items():
        if re.search(rf'class="[^"]*\b{cls}\b', html_text):
            fams.add(fam)
    return fams


# ---------------------------------------------------------------- chrome

def find_chrome():
    env = os.environ.get("CHROME") or os.environ.get("CHROME_PATH")
    if env and os.path.exists(env):
        return env
    for c in (
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    ):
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


def require_chrome():
    chrome = find_chrome()
    if not chrome:
        sys.exit("error: no Chrome/Chromium found; set CHROME=/path/to/chrome")
    return chrome


def run_chrome(chrome, args, url, timeout=120):
    with tempfile.TemporaryDirectory(prefix="hw-chrome-") as profile:
        cmd = [
            chrome, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
            "--hide-scrollbars", "--mute-audio", f"--user-data-dir={profile}",
            "--run-all-compositor-stages-before-draw", "--virtual-time-budget=20000",
            "--allow-file-access-from-files",
            *args, url,
        ]
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)


def dump_dom(chrome, url, width=PAGE_W, height=PAGE_H):
    return run_chrome(chrome, ["--dump-dom", f"--window-size={width},{height}"], url).stdout


def print_pdf(chrome, url, pdf_path):
    pdf_path = pathlib.Path(pdf_path)
    if pdf_path.exists():
        pdf_path.unlink()
    res = run_chrome(chrome, [f"--print-to-pdf={pdf_path}", "--no-pdf-header-footer", "--print-to-pdf-no-header"], url)
    if not pdf_path.exists():
        raise RuntimeError(f"Chrome did not write {pdf_path}: {res.stderr[-500:]}")
    return pdf_path


# ---------------------------------------------------------------- html helpers

def extract_json_script(html_text, script_id):
    m = re.search(rf'<script id="{script_id}" type="application/json">(.*?)</script>', html_text, re.S)
    if not m:
        return None, html_text
    try:
        data = json.loads(m.group(1))
    except json.JSONDecodeError:
        data = None
    return data, html_text[:m.start()] + html_text[m.end():]


def json_for_script(obj):
    """JSON safe to place inside <script type="application/json">."""
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace(">", "\\u003e")


def set_json_script(html_text, script_id, obj):
    """Replace (or insert before </body>) a JSON data block."""
    payload = json_for_script(obj)
    block = f'<script id="{script_id}" type="application/json">{payload}</script>'
    pat = re.compile(rf'<script id="{script_id}" type="application/json">.*?</script>', re.S)
    if pat.search(html_text):
        return pat.sub(lambda _: block, html_text, count=1)
    i = html_text.rfind("</body>")
    return html_text[:i] + block + "\n" + html_text[i:]


def load_registry():
    try:
        return json.loads(REGISTRY.read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def save_registry(reg):
    REGISTRY.parent.mkdir(parents=True, exist_ok=True)
    REGISTRY.write_text(json.dumps(reg, indent=2))
