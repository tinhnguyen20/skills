#!/usr/bin/env python3
"""Pull tables and facts out of a web page without printing the page.

    python3 tables.py SOURCE [--dir DIR]                       index of the page's tables
    python3 tables.py SOURCE --show N [--cols A,B] [--grep X]  rows of table N
    python3 tables.py SOURCE --find REGEX                      sentences that match

SOURCE is a URL, a saved .html file, or a Wikipedia article title ("Tom Brady",
"List_of_Super_Bowl_champions"). The page is fetched once and kept in DIR
(default ./tables) as <slug>.html, its readable text as <slug>.txt, and every
table as <slug>-<n>.csv, so later calls read from disk and you can also process
the CSVs with your own code. Only the short index, the rows asked for or the
matching sentences are printed.

Tables are flattened properly: rowspan/colspan are expanded, stacked header rows
are joined into one name per column ("Passing Yds"), footnote markers and hidden
sort keys are dropped, and tables hidden inside HTML comments (Sports-Reference
sites) are read too. Navigation boxes and maintenance banners are skipped.

Standard library only.
"""
import argparse
import csv
import html.parser
import os
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

UA = "hand-drawn-report-tables/1.0 (research script; python urllib)"
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
BLOCK = {"p", "div", "li", "ul", "ol", "dl", "dd", "dt", "section", "article", "blockquote", "figcaption",
         "h1", "h2", "h3", "h4", "h5", "h6", "tr", "table", "caption", "br", "hr", "pre"}
SKIP_CLASS = re.compile(r"\b(reference|mw-editsection|navbox|vertical-navbox|ambox|mbox-small|metadata|sidebar|"
                        r"sortkey|noprint|mw-cite-backlink|reflist|mw-references-wrap)\b")
CELL_MAX = 60


def slugify(s):
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return s[:60] or "page"


def resolve(source):
    """Return (url_or_path, slug, label)."""
    if re.match(r"https?://", source):
        u = urllib.parse.urlparse(source)
        m = re.match(r"/wiki/(.+)", u.path) if u.netloc.endswith("wikipedia.org") else None
        if m:  # an article URL: use the rendered-HTML endpoint, which is cleaner
            title = urllib.parse.unquote(m.group(1))
            return (f"https://{u.netloc}/api/rest_v1/page/html/{urllib.parse.quote(title, safe='')}",
                    slugify(title), title.replace("_", " "))
        return source, slugify(u.netloc.split(".")[-2] + "-" + u.path + "-" + u.query), source
    if os.path.exists(source):
        p = pathlib.Path(source)
        return str(p), slugify(p.stem), p.name
    title = source.strip().replace(" ", "_")
    return (f"https://en.wikipedia.org/api/rest_v1/page/html/{urllib.parse.quote(title, safe='')}",
            slugify(title), title.replace("_", " "))


def fetch(url):
    if not re.match(r"https?://", url):
        return pathlib.Path(url).read_text(encoding="utf-8", errors="replace")
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*"})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            raw = r.read()
            charset = r.headers.get_content_charset() or "utf-8"
    except urllib.error.HTTPError as e:
        hint = ""
        if e.code == 404 and "wikipedia" in url:
            hint = "; check the article title"
        elif e.code in (401, 403, 429):
            hint = "; the site refuses scripts, so read this page with WebFetch instead"
        sys.exit(f"error: {url} answered HTTP {e.code} ({e.reason}){hint}")
    except urllib.error.URLError as e:
        sys.exit(f"error: could not fetch {url}: {e.reason}")
    return raw.decode(charset, errors="replace")


class Page(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.skip = None          # (tag, depth) while inside an element we ignore
        self.text = []            # readable page text
        self.heading = ""         # last h2-h4 seen
        self.in_heading = None
        self.head_buf = []
        self.tables = []          # finished tables
        self.stack = []           # open tables

    # --- skipping ---------------------------------------------------------
    def _should_skip(self, tag, attrs):
        if tag in ("script", "style", "noscript", "template"):
            return True
        a = dict(attrs)
        if SKIP_CLASS.search(a.get("class") or ""):
            return True
        style = (a.get("style") or "").replace(" ", "").lower()
        return "display:none" in style

    def handle_starttag(self, tag, attrs):
        if self.skip:
            if tag == self.skip[0] and tag not in VOID:
                self.skip[1] += 1
            return
        if tag not in VOID and self._should_skip(tag, attrs):
            self.skip = [tag, 1]
            return
        if tag in BLOCK:
            self._newline()
        if tag in ("h2", "h3", "h4"):
            self.in_heading, self.head_buf = tag, []
        a = dict(attrs)
        if tag == "table":
            cls = a.get("class") or ""
            self.stack.append({"rows": [], "row": None, "cell": None, "caption": None, "in_caption": False,
                               "heading": self.heading,
                               "kind": "infobox" if "infobox" in cls else ""})
        elif self.stack:
            t = self.stack[-1]
            if tag == "tr":
                self._close_row(t)
                t["row"] = []
            elif tag in ("td", "th"):
                self._close_cell(t)
                if t["row"] is None:
                    t["row"] = []
                t["cell"] = {"buf": [], "th": tag == "th",
                             "rs": _span(a.get("rowspan"), 500), "cs": _span(a.get("colspan"), 50)}
            elif tag == "caption":
                t["in_caption"], t["caption"] = True, []
            elif tag in ("br", "li", "p") and t["cell"] is not None:
                t["cell"]["buf"].append(" ")

    def handle_endtag(self, tag):
        if self.skip:
            if tag == self.skip[0]:
                self.skip[1] -= 1
                if self.skip[1] == 0:
                    self.skip = None
            return
        if tag in BLOCK:
            self._newline()
        if tag == self.in_heading:
            self.heading = _clean("".join(self.head_buf))
            self.in_heading = None
        if not self.stack:
            return
        t = self.stack[-1]
        if tag == "table":
            self._close_row(t)
            self.stack.pop()
            self.tables.append(t)
        elif tag == "tr":
            self._close_row(t)
        elif tag in ("td", "th"):
            self._close_cell(t)
        elif tag == "caption":
            t["in_caption"] = False

    def handle_data(self, data):
        if self.skip:
            return
        self.text.append(data)
        if self.in_heading:
            self.head_buf.append(data)
        if self.stack:
            t = self.stack[-1]
            if t["in_caption"]:
                t["caption"].append(data)
            elif t["cell"] is not None:
                t["cell"]["buf"].append(data)

    def _newline(self):
        self.text.append("\n")

    @staticmethod
    def _close_cell(t):
        c = t["cell"]
        if c is not None:
            if t["row"] is None:
                t["row"] = []
            t["row"].append((_clean("".join(c["buf"])), c["rs"], c["cs"], c["th"]))
            t["cell"] = None

    def _close_row(self, t):
        self._close_cell(t)
        if t["row"]:
            t["rows"].append(t["row"])
        t["row"] = None


def _span(v, cap):
    try:
        return max(1, min(cap, int(re.sub(r"\D", "", v or "1") or 1)))
    except ValueError:
        return 1


def _clean(s):
    s = re.sub(r"\[(\d+|[a-z]|note \d+|citation needed)\]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def flatten(rows):
    """Expand rowspan/colspan into a rectangular grid; return (header, data)."""
    grid, spans, hdr_flags = [], {}, []
    for cells in rows:
        row, c, i = [], 0, 0
        while True:
            if c in spans:
                rem, txt = spans[c]
                row.append(txt)
                if rem <= 1:
                    del spans[c]
                else:
                    spans[c] = (rem - 1, txt)
                c += 1
            elif i < len(cells):
                txt, rs, cs, _ = cells[i]
                i += 1
                for _ in range(cs):
                    row.append(txt)
                    if rs > 1:
                        spans[c] = (rs - 1, txt)
                    c += 1
            elif any(k > c for k in spans):
                row.append("")
                c += 1
            else:
                break
        grid.append(row)
        hdr_flags.append(all(x[3] for x in cells))
    width = max((len(r) for r in grid), default=0)
    grid = [r + [""] * (width - len(r)) for r in grid]
    n_head = 0
    while n_head < len(grid) - 1 and hdr_flags[n_head]:
        n_head += 1
    if n_head:
        header = []
        for j in range(width):
            parts = []
            for r in grid[:n_head]:
                if r[j] and r[j] not in parts:
                    parts.append(r[j])
            header.append(" ".join(parts) or f"c{j + 1}")
    else:
        header = [f"c{j + 1}" for j in range(width)]
    data = [r for r in grid[n_head:] if r != header and any(r)]
    # Sports-Reference repeats its header row every 20 rows
    data = [r for r in data if r[: len(header)] != [h.split(" ")[-1] for h in header]]
    return header, data


def build(source, folder, refresh=False):
    url, slug, label = resolve(source)
    folder.mkdir(parents=True, exist_ok=True)
    cache = folder / f"{slug}.html"
    if refresh or not cache.exists():
        cache.write_text(fetch(url), encoding="utf-8")
        refresh = True
    csvs = sorted(folder.glob(f"{slug}-*.csv"), key=lambda p: int(p.stem.rsplit("-", 1)[1]))
    txt = folder / f"{slug}.txt"
    if refresh or not txt.exists() or not csvs:
        for old in csvs:
            old.unlink()
        doc = cache.read_text(encoding="utf-8")
        # Sports-Reference ships most tables inside HTML comments; unwrap those, drop the rest
        doc = re.sub(r"<!--(.*?)-->", lambda m: m.group(1) if "<table" in m.group(1) else "", doc, flags=re.S)
        p = Page()
        p.feed(doc)
        p.close()
        text = re.sub(r"[ \t\r\f\v]+", " ", "".join(p.text))
        text = re.sub(r"\n\s*\n+", "\n", text)
        txt.write_text(text.strip() + "\n", encoding="utf-8")
        meta = []
        for n, t in enumerate(p.tables, 1):
            header, data = flatten(t["rows"])
            with open(folder / f"{slug}-{n}.csv", "w", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                w.writerow(header)
                w.writerows(data)
            cap = _clean("".join(t["caption"])) if t["caption"] else ""
            meta.append([n, len(data), len(header), t["kind"], cap, t["heading"]])
        with open(folder / f"{slug}.index.csv", "w", newline="", encoding="utf-8") as f:
            csv.writer(f).writerows(meta)
    return url, slug, label


def read_table(folder, slug, n):
    path = folder / f"{slug}-{n}.csv"
    if not path.exists():
        sys.exit(f"error: no table #{n}; run without --show to list the tables")
    with open(path, newline="", encoding="utf-8") as f:
        rows = list(csv.reader(f))
    return path, rows[0], rows[1:]


def short(s, n=CELL_MAX):
    return s if len(s) <= n else s[: n - 1] + "…"


def cmd_index(folder, slug, label, url):
    with open(folder / f"{slug}.index.csv", newline="", encoding="utf-8") as f:
        meta = [[int(r[0]), int(r[1]), int(r[2]), r[3], r[4], r[5]] for r in csv.reader(f)]
    useful = [m for m in meta if m[1] >= 2 and m[2] >= 2 or m[3] == "infobox"]
    print(f"{label}  <- {url}")
    print(f"saved in {folder}/: {slug}.html, {slug}.txt (page text), {len(meta)} tables as {slug}-<n>.csv")
    # one line per table, but a run of look-alike tables (box scores, pool results) gets one line
    groups = []
    for n, nrows, ncols, kind, cap, head in useful:
        with open(folder / f"{slug}-{n}.csv", newline="", encoding="utf-8") as f:
            cols = next(csv.reader(f), [])
        key = (ncols, tuple(cols), kind, cap if not cap.startswith("Game") else "", head)
        if groups and groups[-1]["key"] == key and groups[-1]["last"] == n - 1:
            groups[-1]["last"] = n
            groups[-1]["count"] += 1
            groups[-1]["rows"].add(nrows)
        else:
            groups.append({"key": key, "first": n, "last": n, "count": 1, "rows": {nrows},
                           "ncols": ncols, "cols": cols, "kind": kind, "cap": cap, "head": head})
    for g in groups[:40]:
        title = " · ".join(x for x in (f"[{g['kind']}]" if g["kind"] else "", g["cap"],
                                       f"({g['head']})" if g["head"] and g["head"] != g["cap"] else "") if x)
        rows = "/".join(str(r) for r in sorted(g["rows"])[:3])
        ref = f"#{g['first']}" if g["count"] == 1 else f"#{g['first']}-{g['last']}"
        size = f"{rows}x{g['ncols']}" if g["count"] == 1 else f"{g['count']} tables of {rows}x{g['ncols']}"
        print(f"{ref:<8} {size:<9} {short(title, 70)} | {short(', '.join(g['cols']), 110)}")
    hidden = len(meta) - len(useful)
    more = len(groups) - 40
    if more > 0 or hidden:
        print("  " + " · ".join(x for x in (f"{more} more listed tables not shown" if more > 0 else "",
                                            f"{hidden} tiny tables hidden" if hidden else "") if x))
    print("next: --show N [--cols A,B] [--grep TEXT] [--rows 40]   or   --find REGEX")


def pick_cols(header, spec):
    if not spec:
        return list(range(len(header)))
    out = []
    for want in [s.strip() for s in spec.split(",") if s.strip()]:
        if want.isdigit() and 1 <= int(want) <= len(header):
            out.append(int(want) - 1)
            continue
        exact = [j for j, h in enumerate(header) if h.lower() == want.lower()]
        part = [j for j, h in enumerate(header) if want.lower() in h.lower()]
        hits = exact or part
        if not hits:
            sys.exit(f"error: no column matches '{want}'. Columns: " + ", ".join(f"{j + 1}:{h}" for j, h in enumerate(header)))
        out.extend(h for h in hits if h not in out)
    return out


def cmd_show(folder, slug, n, cols, grep, limit):
    path, header, data = read_table(folder, slug, n)
    idx = pick_cols(header, cols)
    if grep:
        rx = re.compile(grep, re.I)
        data = [r for r in data if any(rx.search(c) for c in r)]
    print(f"table #{n} ({path.name}): {len(data)} rows" + (f" matching /{grep}/" if grep else ""))
    print(" | ".join(short(header[j]) for j in idx))
    for r in data[:limit]:
        cells = [short(r[j]) if j < len(r) else "" for j in idx]
        print(cells[0] if len(set(cells)) == 1 else " | ".join(cells))  # a full-width (colspan) row prints once
    if len(data) > limit:
        print(f"... {len(data) - limit} more rows (raise --rows, or narrow with --grep)")


def cmd_find(folder, slug, pattern, limit):
    rx = re.compile(pattern, re.I)
    text = (folder / f"{slug}.txt").read_text(encoding="utf-8")
    sentences = [s.strip() for line in text.split("\n") for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])", line)]
    hits = [s for s in sentences if rx.search(s)]
    print(f"{len(hits)} sentence(s) match /{pattern}/" + (f"; first {limit}" if len(hits) > limit else ""))
    for s in hits[:limit]:
        if len(s) > 300:
            m = rx.search(s)
            a = max(0, m.start() - 140)
            s = ("…" if a else "") + s[a:a + 300] + "…"
        print("- " + s)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("source", help="URL, saved .html file, or Wikipedia article title")
    ap.add_argument("--dir", default="tables", help="where pages and CSVs are kept (default ./tables)")
    ap.add_argument("--show", type=int, metavar="N", help="print table N")
    ap.add_argument("--cols", help="comma-separated column names (substring match) or 1-based numbers")
    ap.add_argument("--grep", help="keep rows where any cell matches this regex")
    ap.add_argument("--rows", type=int, default=40, help="most rows to print (default 40)")
    ap.add_argument("--find", metavar="REGEX", help="print sentences of the page text that match")
    ap.add_argument("--max", type=int, default=20, help="most sentences for --find (default 20)")
    ap.add_argument("--refresh", action="store_true", help="fetch the page again")
    a = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except AttributeError:
        pass
    folder = pathlib.Path(a.dir).expanduser().resolve()
    url, slug, label = build(a.source, folder, a.refresh)
    if a.show:
        cmd_show(folder, slug, a.show, a.cols, a.grep, a.rows)
    elif a.find:
        cmd_find(folder, slug, a.find, a.max)
    else:
        cmd_index(folder, slug, label, url)


if __name__ == "__main__":
    main()
