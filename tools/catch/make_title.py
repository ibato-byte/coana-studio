"""トップのキャッチコピー「CREATE.／DELIVER.／EMPOWER.」を、支給の画像（source.png、1774×887）の字の形どおりに SVG の輪郭にする。

なぞるだけ（tools/hero/fit_title.py）だと、直線や丸みがごくわずかに波打つ。そこで字ごとに「直線はまっすぐ・水平と垂直はぴったり・丸みは
なめらか」な形を用意し、画像の字のふちにいちばん合う寸法を求めて置く。同じ字（E は6つ、R は3つ）は同じ形になる。
使い方: python3 -I tools/catch/make_title.py 出力.svg
要るもの: pip install numpy scipy scikit-image pillow
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from skimage.measure import find_contours, label, regionprops

X0, Y0, X1, Y1 = 67, 178, 687, 476      # 字のある範囲（build.mjs・style.css の % はこの数字から）
LINES = ["CREATE.", "DELIVER.", "EMPOWER."]
g = np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "source.png")).convert("L")).astype(float)[Y0:Y1, X0:X1]
ink = np.clip((247 - g) / 245, 0, 1)

# ── 画像から、字ごとのふちの点を取る（字どうしはつながっていないので、かたまりごとに） ──
lab = label(ink > 0.45, connectivity=2)
rows = [[], [], []]
for r in regionprops(lab):
    if r.area > 80: rows[int((r.bbox[0] + r.bbox[2]) / 2 // (ink.shape[0] / 3))].append(r)
data = {}                                 # 字 → [(行, 左端, 下端, 点)]
for i, (text, rs) in enumerate(zip(LINES, rows)):
    rs.sort(key=lambda r: r.bbox[1] + r.bbox[3])
    assert len(rs) == len(text), (text, len(rs))
    for ch, r in zip(text, rs):
        near = binary_dilation(lab == r.label, iterations=2) & ((lab == 0) | (lab == r.label))
        q = np.concatenate([c[:, ::-1] + 0.5 for c in find_contours(np.pad(ink * near, 1), 0.5)]) - 1
        data.setdefault(ch, []).append((i, q[:, 0].min(), [80.6, 187.5, 294.4][i], q))

H = 77.4                                  # 大文字の高さ（はじめの値。下で合わせる）


def bz(p0, p1, p2, p3, n=60):
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3


# 形：輪郭ごとに [始点, ("L", 点) または ("C", 点, 点, 点), …]。原点は字の左下、y は上向き。h＝大文字の高さ
def poly(*p): return [p[0]] + [("L", q) for q in p[1:]]


def gE(p, h):
    w, t, a, b, c, d, m = p               # 幅・縦棒・上の横棒の下・中の横棒の上／下・下の横棒の上・中の横棒の幅
    return [poly((0, 0), (w, 0), (w, d), (t, d), (t, c), (m, c), (m, b), (t, b), (t, a), (w - .4, a), (w - .4, h), (0, h))]
def gL(p, h): w, t, a = p; return [poly((0, 0), (w, 0), (w, a), (t, a), (t, h), (0, h))]
def gI(p, h): return [poly((0, 0), (p[0], 0), (p[0], h), (0, h))]
def gT(p, h): w, t, a = p; c = w / 2; return [poly((c - t / 2, 0), (c + t / 2, 0), (c + t / 2, a), (w, a), (w, h), (0, h), (0, a), (c - t / 2, a))]
def gV(p, h): w, a, f, v = p; c = w / 2; return [poly((c - f / 2, 0), (c + f / 2, 0), (w, h), (w - a, h), (c, v), (a, h), (0, h))]
def gA(p, h):
    w, top, foot, y1, y2, xi, ap, wi = p; c = w / 2  # 横棒の下・上、足の内側、三角の頂点・底の半幅
    return [poly((0, 0), (foot, 0), (xi, y1), (w - xi, y1), (w - foot, 0), (w, 0), (c + top / 2, h), (c - top / 2, h)), poly((c - wi, y2), (c, ap), (c + wi, y2))]
def gM(p, h):
    w, t, s, lo, y, b, up = p; c = w / 2
    return [poly((0, 0), (t, 0), (t, y), (c - b, lo), (c + b, lo), (w - t, y), (w - t, 0), (w, 0), (w, h), (w - s, h), (c, up), (s, h), (0, h))]
def gW(p, h):
    w, a, f0, f1, vx, vy, m, ap = p; c = w / 2
    return [poly((f0, 0), (f1, 0), (c, ap), (w - f1, 0), (w - f0, 0), (w, h), (w - a, h), (w - vx, vy), (c + m, h), (c - m, h), (vx, vy), (a, h), (0, h))]
def oval(cx, cy, rx, ry, kx, ky):
    P = lambda x, y: (cx + x, cy + y)
    return [P(-rx, 0), ("C", P(-rx, ky * ry), P(-kx * rx, ry), P(0, ry)), ("C", P(kx * rx, ry), P(rx, ky * ry), P(rx, 0)),
            ("C", P(rx, -ky * ry), P(kx * rx, -ry), P(0, -ry)), ("C", P(-kx * rx, -ry), P(-rx, -ky * ry), P(-rx, 0))]
def gO(p, h):
    w, ov, kx, ky, ix, iy, jx, jy = p
    return [oval(w / 2, h / 2, w / 2, h / 2 + ov, kx, ky), oval(w / 2, h / 2, ix, iy, jx, jy)]
def gdot(p, h): r, = p; k = .5523; return [oval(r, r, r, r, k, k)]
def bowl(x0, y0, xs, w, y1, a, b):        # 左の縦の線 x0 から、右の丸み（xs から先が曲線）。y0＝上、y1＝下
    m = (y0 + y1) / 2; r = (y0 - y1) / 2
    return [(x0, y1), ("L", (x0, y0)), ("L", (xs, y0)), ("C", (xs + a * (w - xs), y0), (w, m + b * r), (w, m)), ("C", (w, m - b * r), (xs + a * (w - xs), y1), (xs, y1))]
def gD(p, h):
    w, xs, a, b, t, ty, ixs, iw, c, d = p
    return [bowl(0, h, xs, w, 0, a, b), bowl(t, h - ty, ixs, iw, ty, c, d)]
def gP(p, h):
    w, xs, a, b, t, y1, ty, ixs, iw, iy, c, d = p
    o = bowl(0, h, xs, w, y1, a, b); o[0] = (0, 0)
    return [o + [("L", (t, y1)), ("L", (t, 0))], bowl(t, h - ty, ixs, iw, iy, c, d)]
def gR(p, h):
    w, xs, a, b, t, ty, ixs, iw, iy, c, d, m, jx, jy, tx, tyy, k, lx, l0, kx, ky = p  # m＝丸みの右端の高さ、j＝足の付け根、k＝付け根のハンドル、lx・l0＝足の先、kx・ky＝足の内側の付け根
    r = h - m
    return [[(0, 0), ("L", (0, h)), ("L", (xs, h)), ("C", (xs + a * (w - xs), h), (w, m + b * r), (w, m)), ("C", (w, m - k), (jx + tx, jy + tyy), (jx, jy)),
             ("L", (lx, 0)), ("L", (l0, 0)), ("L", (kx, ky)), ("L", (t, ky)), ("L", (t, 0))], bowl(t, h - ty, ixs, iw, iy, c, d)]
def gC(p, h):
    ov, xt, kl, kt, kr, tx, ty, hx, hy, L, T, ixt, jl, jt, jr, ux, uy, gx, gy = p  # 外：上の点・ハンドル・先の角／内：同じ。上下は対称
    m = h / 2; r = h / 2 + ov; q = r - T
    up = [(tx, m + ty), ("C", (tx - hx, m + ty + hy), (xt + kr, m + r), (xt, m + r)), ("C", (xt - kt, m + r), (0, m + kl), (0, m)),
          ("C", (0, m - kl), (xt - kt, m - r), (xt, m - r)), ("C", (xt + kr, m - r), (tx - hx, m - ty - hy), (tx, m - ty)),
          ("L", (ux, m - uy)), ("C", (ux - gx, m - uy - gy), (ixt + jr, m - q), (ixt, m - q)), ("C", (ixt - jt, m - q), (L, m - jl), (L, m)),
          ("C", (L, m + jl), (ixt - jt, m + q), (ixt, m + q)), ("C", (ixt + jr, m + q), (ux - gx, m + uy + gy), (ux, m + uy))]
    return [up]


SHAPES = {  # はじめの値は画像で測ったもの（px）
    "E": (gE, [59, 19, 60.5, 47.5, 31, 17, 54]), "L": (gL, [57.3, 19.4, 17.3]), "I": (gI, [19.5]), "T": (gT, [64.6, 19.3, 60.3]),
    "V": (gV, [80.8, 21.8, 19.5, 27.7]), "A": (gA, [83, 19.6, 21.3, 15, 31.6, 26.7, 53.7, 8.5]),
    "M": (gM, [86.5, 18.8, 19.3, 10.4, 44.6, 4.7, 36.7]), "W": (gW, [117.4, 21.2, 25, 43.3, 35, 31, 8.5, 46]),
    "O": (gO, [82.6, 1.5, .55, .55, 21, 22.7, .55, .55]), ".": (gdot, [12]),
    "D": (gD, [73.6, 35, .55, .55, 19.4, 17.2, 32, 52.4, .55, .55]),
    "P": (gP, [62.4, 34, .55, .55, 19.3, 25.3, 16.8, 32, 42.7, 42, .55, .55]),
    "R": (gR, [63.6, 37, .55, .55, 19, 16.8, 33, 43.3, 43.3, .55, .55, 51.5, 47.5, 28.7, 9, 4, 11, 68, 45, 27, 26.3]),
    "C": (gC, [1.2, 41, 21, 22, 15, 74.8, 23.3, 9, 11, 20.5, 18.3, 41, 12, 11.5, 8, 60, 12.2, 5, 6]),
}


def flat(contours, n=60):
    out = []
    for c in contours:
        cur = np.array(c[0], float); first = cur
        for s in list(c[1:]) + [("L", c[0])]:
            q = [np.array(v, float) for v in s[1:]]
            if s[0] == "L":
                k = max(2, int(np.hypot(*(q[0] - cur)) / .12)); out.append(cur + (q[0] - cur) * np.linspace(0, 1, k)[:, None])
            else: out.append(bz(cur, *q, n=n * 6))
            cur = q[-1]
    return np.concatenate(out)


# ── 字ごとに、寸法と場所を合わせる ──
fits, hs = {}, []
for ch, (fn, p0) in SHAPES.items():
    ins = data[ch]; n = len(p0)
    def res(v, ch=ch):
        h = v[n]; tree = cKDTree(flat(fn(v[:n], h))); out = []
        for k, (_, x, b, q) in enumerate(ins):
            z = np.stack([q[:, 0] - x - v[n + 1 + 2 * k], b + v[n + 2 + 2 * k] - q[:, 1]], 1)
            out.append(tree.query(z)[0])
        return np.concatenate(out)
    v0 = np.array(list(p0) + [H] + [0, 0] * len(ins), float)
    s = least_squares(res, v0, loss="soft_l1", f_scale=.25, diff_step=2e-3, x_scale=np.maximum(np.abs(v0), 1), max_nfev=60)
    r = res(s.x); fits[ch] = s.x
    if ch not in ".OC": hs.append(s.x[n])
    print(ch, "×%d" % len(ins), "平均のずれ %.2fpx／95%% %.2fpx" % (r.mean(), np.percentile(r, 95)), "高さ %.1f" % s.x[n])

H = float(np.median(hs)); f = lambda v: ("%.2f" % v).rstrip("0").rstrip(".")
bases = {i: np.median([b + fits[ch][len(SHAPES[ch][1]) + 2 + 2 * k] for ch in "EATLIVMWRPD" for k, (r, _, b, _) in enumerate(data[ch]) if r == i]) for i in range(3)}
print("大文字の高さ %.2f" % H, "行の下端", {k: round(float(v), 2) for k, v in bases.items()})
DOT = np.mean([b + fits["."][3 + 2 * k] - bases[r] for k, (r, _, b, _) in enumerate(data["."])])   # 点は下の線より少しだけ下に出る
d = []
for ch, (fn, p0) in SHAPES.items():
    n = len(p0)
    for k, (row, x, _, _) in enumerate(data[ch]):
        ox = x + fits[ch][n + 1 + 2 * k]; oy = bases[row] + (DOT if ch == "." else 0)
        P = lambda q: f(ox + q[0]) + " " + f(oy - q[1])
        for c in fn(fits[ch][:n], H):
            d.append("M" + P(c[0]) + "".join(s[0] + " ".join(P(q) for q in s[1:]) for s in c[1:]) + "Z")
W, HH = X1 - X0, Y1 - Y0
open(sys.argv[1], "w", encoding="utf-8").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {HH}" width="{W}" height="{HH}"><title>CREATE. DELIVER. EMPOWER.</title><path fill="#0a0a0a" fill-rule="evenodd" d="{"".join(d)}"/></svg>\n')
