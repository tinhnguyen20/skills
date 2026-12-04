#!/usr/bin/env python3
# /// script
# requires-python = ">=3.9,<3.14"
# dependencies = ["opencv-python-headless>=4.8", "numpy"]
# ///
"""Trace a reference photo into coloured shapes, background removed, for the HD kit to redraw.

    uv run trace.py IMAGE --out WORK/scene.js [--name SCENE] [--crop X,Y,W,H]
                    [--rect X,Y,W,H]... [--keep X,Y,W,H]... [--drop X,Y,W,H]...
                    [--scene] [--fade 0.045]
                    [--colors 16] [--size 600] [--min-area 20] [--cutout PNG]

(Without uv: pip install opencv-python-headless numpy in a venv, then run with python.)

IMAGE is a local file. All boxes are fractions (0-1). --crop trims the photo first;
--rect and --drop are measured on the cropped picture.

The background is never drawn; it stays transparent.
- A person or object: cut out with GrabCut. By default the subject is looked for inside a
  3% margin. Box each subject with --rect (repeatable) when that picks up too much; force
  parts that must stay (face, cap, dark clothing, trophy) with small --keep boxes, and
  force areas out with --drop. A PNG that already has transparency is used as it is.
- A place (--scene): the sky is removed and the place itself kept. Use --drop for sky or
  surroundings left behind, --keep for pale parts of the place that were taken as sky.
Edges at the frame are broken up and faded (--fade) so there is no ruled border.
--cutout saves the result to check before drawing.

Writes `const SCENE = {w, h, shapes: [{fill, rings}]};` cropped to the subject, largest
shapes first. rings[0] is the outline, the rest are holes. Draw it, softly, with:

    const s = Math.min(boxW / SCENE.w, boxH / SCENE.h);
    SCENE.shapes.forEach(sh => hd.path(g,
      sh.rings.map(r => 'M' + r.map(([x, y]) => `${x * s},${y * s}`).join('L') + 'Z').join(''),
      { fill: sh.fill, wash: 0.9, stroke: sh.fill, strokeWidth: 0.5, roughness: 0.35,
        rough: { hachureGap: 1.7 } }));
"""
import argparse
import json
import pathlib

import cv2
import numpy as np


def box(text):
    v = [float(n) for n in text.split(",")]
    if len(v) != 4:
        raise argparse.ArgumentTypeError("expected X,Y,W,H")
    return v


def pixels(b, w, h):
    x, y, bw, bh = b
    return slice(max(0, int(y * h)), min(h, int((y + bh) * h))), slice(max(0, int(x * w)), min(w, int((x + bw) * w)))


def subject_mask(img, rects, drops, keeps):
    h, w = img.shape[:2]
    mask = np.full((h, w), cv2.GC_BGD, np.uint8)
    for r in rects or [[0.03, 0.03, 0.94, 0.97]]:
        mask[pixels(r, w, h)] = cv2.GC_PR_FGD
    mask[(mask == cv2.GC_BGD)] = cv2.GC_PR_BGD if not rects else cv2.GC_BGD
    for f in keeps or []:
        mask[pixels(f, w, h)] = cv2.GC_FGD
    for d in drops or []:
        mask[pixels(d, w, h)] = cv2.GC_BGD
    cv2.setRNGSeed(1)
    cv2.grabCut(img, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    # drop stray islands: keep pieces at least 8% the size of the largest
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg)
    if n <= 1:
        return fg
    biggest = stats[1:, cv2.CC_STAT_AREA].max()
    keep = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= 0.08 * biggest]
    return np.isin(lab, keep).astype(np.uint8)


def sky_mask(img):
    """Sky: bright, blue or colourless, smooth pixels connected to the top edge."""
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    h, s, v = (hsv[:, :, i].astype(np.int16) for i in range(3))
    grey = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    rough = cv2.blur(np.abs(cv2.Laplacian(grey, cv2.CV_32F)), (9, 9))
    like = (((s < 60) & (v > 120)) | ((h >= 90) & (h <= 135) & (v > 110))) & (rough < 14)
    like = cv2.morphologyEx(like.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    _, lab = cv2.connectedComponents(like)
    top = np.unique(lab[0][like[0] > 0])
    sky = np.isin(lab, top[top > 0]).astype(np.uint8)
    return cv2.dilate(sky, np.ones((3, 3), np.uint8))


def edge_fade(shape, width):
    """0 at the frame, 1 inside, with a wavy, uneven boundary like strokes petering out."""
    h, w = shape
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.minimum.reduce([x, w - 1 - x, y, h - 1 - y])
    rng = np.random.default_rng(7)
    noise = sum(cv2.resize(rng.random((max(2, h // c), max(2, w // c))).astype(np.float32), (w, h),
                           interpolation=cv2.INTER_CUBIC) * a for c, a in ((60, 0.65), (14, 0.35)))
    band = max(1.0, width * max(h, w))
    return np.clip(dist / band - (noise - 0.35) * 1.3, 0, 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("--out", required=True)
    ap.add_argument("--name", default="SCENE")
    ap.add_argument("--crop", type=box, default=[0, 0, 1, 1])
    ap.add_argument("--rect", type=box, action="append")
    ap.add_argument("--drop", type=box, action="append")
    ap.add_argument("--keep", type=box, action="append")
    ap.add_argument("--scene", action="store_true")
    ap.add_argument("--fade", type=float, default=0.045, help="width of the ragged edge fade, 0 for none")
    ap.add_argument("--colors", type=int, default=20)
    ap.add_argument("--size", type=int, default=700, help="longer side of the traced subject")
    ap.add_argument("--min-area", type=int, default=20)
    ap.add_argument("--cutout", help="save the cut-out as a PNG to check the mask")
    a = ap.parse_args()

    raw = cv2.imread(a.image, cv2.IMREAD_UNCHANGED)
    if raw is None:
        raise SystemExit(f"cannot read {a.image} as an image")
    if raw.dtype != np.uint8:
        raw = (raw / 256).astype(np.uint8)
    if raw.ndim == 2:
        raw = cv2.cvtColor(raw, cv2.COLOR_GRAY2BGR)
    raw = raw[pixels(a.crop, raw.shape[1], raw.shape[0])]
    # find the subject at a modest working size
    k = min(1.0, 1000 / max(raw.shape[:2]))
    raw = cv2.resize(raw, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    img = raw[:, :, :3].copy()

    if a.scene:
        mask = 1 - sky_mask(img)
        for d in a.drop or []:
            mask[pixels(d, img.shape[1], img.shape[0])] = 0
        for f in a.keep or []:
            mask[pixels(f, img.shape[1], img.shape[0])] = 1
        # drop cloud specks left floating in the removed sky
        _, lab, stats, _ = cv2.connectedComponentsWithStats(mask)
        keep = np.nonzero(stats[:, cv2.CC_STAT_AREA] >= 0.01 * mask.size)[0]
        mask = (np.isin(lab, keep[keep > 0])).astype(np.uint8)
    elif raw.shape[2] == 4 and (raw[:, :, 3] < 128).mean() > 0.02:
        mask = (raw[:, :, 3] >= 128).astype(np.uint8)
    else:
        mask = subject_mask(img, a.rect, a.drop, a.keep)
    if mask.sum() < 0.01 * mask.size:
        raise SystemExit("no subject found: give --rect around it")

    ys, xs = np.nonzero(mask)
    img = img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    mask = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    # then give the subject itself the full tracing resolution
    k = a.size / max(mask.shape)
    img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    mask = (cv2.resize(mask * 255, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_LINEAR) > 127).astype(np.uint8)
    h, w = mask.shape
    # no ruled border: break up the frame edges and let colours pale into the paper
    fade = edge_fade(mask.shape, a.fade) if a.fade > 0 else np.ones(mask.shape, np.float32)
    mask = mask & (fade > 0.12).astype(np.uint8)
    alpha = (0.25 + 0.75 * fade)[:, :, None]
    paper = np.array([245, 252, 253], np.float32)  # BGR of the page
    if a.cutout:
        cv2.imwrite(a.cutout, np.dstack([img, (mask * alpha[:, :, 0] * 255).astype(np.uint8)]))

    # smooth skin and cloth while keeping edges, then reduce to a few colours
    smooth = cv2.bilateralFilter(img, 9, 40, 7)
    smooth = (smooth * alpha + paper * (1 - alpha)).astype(np.uint8)
    lab = cv2.cvtColor(smooth, cv2.COLOR_BGR2LAB)
    data = lab[mask > 0].astype(np.float32)
    n_colors = min(a.colors, len(data))
    cv2.setRNGSeed(1)
    _, labels, centres = cv2.kmeans(data, n_colors, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 0.5),
                                    3, cv2.KMEANS_PP_CENTERS)
    index = np.zeros((h, w), np.uint8)
    index[mask > 0] = labels.ravel() + 1
    index = cv2.medianBlur(index, 5)
    index[mask == 0] = 0
    colours = cv2.cvtColor(centres.reshape(1, -1, 3).astype(np.uint8), cv2.COLOR_LAB2BGR)[0]

    def hexed(c):
        return "#%02x%02x%02x" % (int(c[2]), int(c[1]), int(c[0]))

    def shapes_of(region, fill):
        contours, tree = cv2.findContours(region, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
        if tree is None:
            return
        for i, c in enumerate(contours):
            if tree[0][i][3] != -1 or cv2.contourArea(c) < a.min_area:
                continue
            rings, j = [c], tree[0][i][2]
            while j != -1:
                if cv2.contourArea(contours[j]) >= a.min_area:
                    rings.append(contours[j])
                j = tree[0][j][0]
            pts = [cv2.approxPolyDP(r, 1.0, True).reshape(-1, 2).tolist() for r in rings]
            if len(pts[0]) >= 3:
                yield cv2.contourArea(c), {"fill": fill, "rings": [p for p in pts if len(p) >= 3]}

    # an underlay in the subject's median colour, with the same holes, so seams never show paper
    core = mask & cv2.erode((fade > 0.95).astype(np.uint8), np.ones((5, 5), np.uint8))
    base = list(shapes_of(core, hexed(np.median(img[mask > 0], axis=0))))
    parts = []
    for i in range(n_colors):
        region = (index == i + 1).astype(np.uint8)
        parts += list(shapes_of(cv2.dilate(region, np.ones((2, 2), np.uint8)) & mask, hexed(colours[i])))
    shapes = [s for _, s in base] + [s for _, s in sorted(parts, key=lambda p: -p[0])]

    out = pathlib.Path(a.out)
    out.write_text(f"const {a.name} = " + json.dumps({"w": w, "h": h, "shapes": shapes}, separators=(",", ":")) + ";\n")
    print(f"{out}: {w}x{h}, {len(shapes)} shapes, {out.stat().st_size // 1024} KB, "
          f"{'sky removed' if a.scene else 'background removed'}, edges faded")


if __name__ == "__main__":
    main()
