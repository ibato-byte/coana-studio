"""「できること」（/services/）のヒーローの文字「MENU & PRICE／サービス・料金メニュー」を、支給の画像（source.png、2172×724）の字の形どおりに SVG の輪郭にする。

・英字：字ごとに「直線はまっすぐ・丸みはなめらか」な形を用意し、画像の字のふちにいちばん合う寸法を求めて置く（トップのキャッチコピーと同じ作り。
  字の形は tools/catch/make_title.py のものを借り、N と U を足す）。「&」だけは形が複雑なので、ふちを少ない曲線でなめらかに当てはめる
・日本語：画像の字は Noto Sans JP 900 と同じ形なので、その輪郭を、画像の字ごとの場所と大きさに置く（なぞると角がまるくつぶれるため）

使い方: python3 -I tools/hero-services/make_title.py <@fontsource/noto-sans-jp の files フォルダ> 出力.svg
要るもの: pip install numpy scipy scikit-image pillow fonttools brotli
"""
import glob
import os
import re
import sys

import numpy as np
from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter1d
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from skimage.measure import find_contours, label, regionprops

HERE = os.path.dirname(os.path.abspath(__file__))
X0, Y0, X1, Y1 = 65, 226, 1197, 498      # 字のある範囲（元の画像の座標）。src/style.css の .hero-svc の % はこの数字から
BASE, JA_TOP = 146.6, 175                # 英字の行の下端・日本語の行が始まる所（箱の中の座標）
# 字の形（gE など）と、点の並びにする flat は、キャッチコピーの道具のものを使う
part = open(os.path.join(HERE, "..", "catch", "make_title.py"), encoding="utf-8").read()
exec(part[part.index("def bz("):part.index("# ── 字ごとに、寸法と場所を合わせる ──")])

g = np.asarray(Image.open(os.path.join(HERE, "source.png")).convert("RGB")).astype(float)[Y0:Y1, X0:X1]
bg = np.array([254, 212, 15.])
ink = 1 - np.clip(g @ bg / (bg @ bg), 0, 1)
f = lambda v: ("%.2f" % v).rstrip("0").rstrip(".")


def edge(m):                              # かたまり m（True／False）のふちの点（0.5 の位置）
    return [c[:, ::-1] - 0.5 for c in find_contours(np.pad(ink * binary_dilation(m, iterations=2), 1), 0.5) if len(c) > 30]


def gN(p, h): w, t, a, u, b, s = p; return [poly((0, 0), (t, 0), (t, a), (w - u, 0), (w, 0), (w, h), (w - t, h), (w - t, b), (s, h), (0, h))]
def gU(p, h):
    w, t, y, a, b, ov, yi, c, d, bt = p; m = w / 2; q = m - t   # 外の丸みの始まり y・ハンドル a,b／内の丸みの始まり yi・ハンドル c,d・底 bt
    return [[(0, h), ("L", (0, y)), ("C", (0, y - b * (y + ov)), (m - a * m, -ov), (m, -ov)), ("C", (m + a * m, -ov), (w, y - b * (y + ov)), (w, y)), ("L", (w, h)), ("L", (w - t, h)),
             ("L", (w - t, yi)), ("C", (w - t, yi - d * (yi - bt)), (m + c * q, bt), (m, bt)), ("C", (m - c * q, bt), (t, yi - d * (yi - bt)), (t, yi)), ("L", (t, h))]]


k = 125 / 77.4                            # キャッチコピーの字との大きさの比。はじめの値に掛ける（割合の値＝1 より小さい数はそのまま）
SH = {c: (SHAPES[c][0], [v * k if abs(v) >= 1 else v for v in SHAPES[c][1]]) for c in "MEPRIC"}
SH["E"] = (gE, [82, 30, 98, 76, 50, 26.5, 77]); SH["N"] = (gN, [107, 29, 69, 17, 56, 16.5]); SH["U"] = (gU, [103, 30, 48, .55, .55, 1.5, 48, .55, .55, 26.5])
lab = label(ink > .45, connectivity=2)
big = sorted([r for r in regionprops(lab) if r.bbox[2] < JA_TOP - 10 and r.area > 400], key=lambda r: r.bbox[1])
TEXT = "MENU&PRICE"; assert len(big) == len(TEXT), len(big)
data, d = {}, []
for ch, r in zip(TEXT, big): data.setdefault(ch, []).append((r.bbox[1], edge(lab == r.label)))
fits = {}
for ch, (fn, p0) in SH.items():
    ins = data[ch]; n = len(p0)
    def res(v):
        tree = cKDTree(flat(fn(v[:n], v[n]))); out = []
        for i, (x, cs) in enumerate(ins):
            q = np.concatenate(cs); out.append(tree.query(np.stack([q[:, 0] - x - v[n + 1 + 2 * i], BASE + v[n + 2 + 2 * i] - q[:, 1]], 1))[0])
        return np.concatenate(out)
    v0 = np.array(list(p0) + [125.] + [0, 0] * len(ins), float)
    s = least_squares(res, v0, loss="soft_l1", f_scale=.25, diff_step=2e-3, x_scale=np.maximum(np.abs(v0), 1), max_nfev=80)
    e = res(s.x); fits[ch] = s.x
    print(ch, "×%d 平均のずれ %.2fpx／95%% %.2fpx" % (len(ins), e.mean(), np.percentile(e, 95)), "高さ %.1f" % s.x[n])
H = float(np.median([fits[c][len(SH[c][1])] for c in "MENPRI"]))
base = float(np.median([BASE + fits[c][len(SH[c][1]) + 2 + 2 * i] for c in "MENPRI" for i in range(len(data[c]))]))
print("大文字の高さ %.2f 下端 %.2f" % (H, base))
for ch, (fn, p0) in SH.items():
    n = len(p0)
    for i, (x, _) in enumerate(data[ch]):
        P = lambda q: f(x + fits[ch][n + 1 + 2 * i] + q[0]) + " " + f(base - q[1])
        for c in fn(fits[ch][:n], H): d.append("M" + P(c[0]) + "".join(s[0] + " ".join(P(q) for q in s[1:]) for s in c[1:]) + "Z")


# ── 「&」：角で区切り、角と角の間を、直線か少ない曲線で当てはめる ──
def fitc(P, err):                         # P を 1〜数本の3次曲線で（始点・終点は固定、制御点は最小二乗）
    w = (P[-1] - P[0]) / max(1e-6, np.linalg.norm(P[-1] - P[0])); q = P - P[0]
    if len(P) < 5 or np.linalg.norm(q[-1]) > 1 and np.abs(q[:, 0] * w[1] - q[:, 1] * w[0]).max() < .45: return [("L", P[-1])]
    u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; u /= u[-1]
    for _ in range(30):
        B = np.stack([(1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u * u, u ** 3], 1)
        c = np.linalg.lstsq(B[:, 1:3], P - B[:, :1] * P[0] - B[:, 3:] * P[-1], rcond=None)[0]; fine = bz(P[0], c[0], c[1], P[-1], 600)
        dist, j = cKDTree(fine).query(P); u = np.maximum.accumulate(j / 599.); u[0], u[-1] = 0, 1
    return [("C", c[0], c[1], P[-1])] if dist.max() < err else None


def amp(c):
    c = c[:-1]; n0 = len(c); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([c, c[:1]]), axis=0), axis=1))]
    N = int(L[-1] / .5); t = np.linspace(0, L[-1], N, endpoint=False); cc = np.vstack([c, c[:1]])
    c = np.stack([np.interp(t, L, cc[:, 0]), np.interp(t, L, cc[:, 1])], 1)
    v = lambda w: np.roll(c, -w, 0) - c
    a, b = -v(-6), v(6); ang = np.degrees(np.abs(np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1))))
    cor = [i for i in range(N) if ang[i] > 36 and ang[i] >= max(ang[(i + j) % N] for j in range(-12, 13))]
    cor = [i for q, i in enumerate(cor) if q == 0 or i - cor[q - 1] > 6]
    sm = gaussian_filter1d(c, 5, axis=0, mode="wrap")
    if not cor: cor = [0]
    # 角は、両側の線をのばした交点に立て直す
    pt = []
    for i in cor:
        A = [c[(i - j) % N] for j in range(5, 14)]; B = [c[(i + j) % N] for j in range(5, 14)]
        if len(cor) == 1 and ang[i] <= 36: pt.append(sm[i]); continue
        (p, u), (q, w) = [(np.mean(S, 0), np.linalg.svd(np.array(S) - np.mean(S, 0))[2][0]) for S in (A, B)]
        M = np.array([u, -w]).T
        x = p + u * np.linalg.solve(M, q - p)[0] if abs(np.linalg.det(M)) > .2 else c[i]
        pt.append(x if np.linalg.norm(x - c[i]) < 4 else c[i])
    out = [pt[0]]
    for q, i in enumerate(cor):
        e = cor[(q + 1) % len(cor)]; e = e if e > i else e + N
        P = np.vstack([pt[q], [sm[j % N] if min(j - i, e - j) > 12 else c[j % N] for j in range(i + 4, e - 3)], pt[(q + 1) % len(cor)]])
        r = fitc(P, .8) if len(cor) > 1 else None   # 角が1つだけの輪郭（上の丸い穴）は、ぐるりと一周するので必ず分ける
        if r is None:                     # 分ける数を増やし、つなぎ目は両側の向きの平均にそろえる
            for m in range(2 if len(cor) > 1 else 4, 8):
                cut = [int(round(len(P) * z / m)) for z in range(m + 1)]; cut[-1] = len(P) - 1
                rs = [fitc(P[a:b + 1], .8) for a, b in zip(cut, cut[1:])]
                if all(rs): break
            r = [("C", *(np.array(P0) + (np.array(s[1]) - P0) * z for z in (1 / 3, 2 / 3)), s[1]) if s[0] == "L" else s for P0, s in zip([P[a] for a in cut], [z[0] for z in rs])]
            for z in range(len(r) - 1):
                J = r[z][3]; t1 = J - r[z][2]; t2 = r[z + 1][1] - J; t = t1 / np.linalg.norm(t1) + t2 / np.linalg.norm(t2); t /= np.linalg.norm(t)
                r[z] = (*r[z][:2], J - t * np.linalg.norm(t1), J); r[z + 1] = ("C", J + t * np.linalg.norm(t2), *r[z + 1][2:])
        out += r
    return out


for c in data["&"][0][1]:
    r = amp(c); P = lambda q: f(q[0]) + " " + f(q[1])
    d.append("M" + P(r[0]) + "".join(s[0] + " ".join(P(q) for q in s[1:]) for s in r[1:]) + "Z"); print("& の輪郭", len(r) - 1, "本")

# ── 日本語 ──
JA = "サービス・料金メニュー"
files = sorted(glob.glob(os.path.join(sys.argv[1], "noto-sans-jp-*-900-normal.woff2")))
font = {}
for p in files:
    if len(font) == len(set(JA)): break
    t = TTFont(p); cm = t.getBestCmap()
    for ch in JA:
        if ch not in font and ord(ch) in cm: font[ch] = (t.getGlyphSet(), cm[ord(ch)])
band = ink.copy(); band[:JA_TOP] = 0
cols = np.where((band > .5).any(0))[0]
def bounds(ch): b = BoundsPen(font[ch][0]); font[ch][0][font[ch][1]].draw(b); return b.bounds
# 字の並びの場所：左から順に、字の幅に見合うだけ横に続くかたまりを1字とする
runs = [(s[0], s[-1] + 1) for s in np.split(cols, np.where(np.diff(cols) > 1)[0] + 1)]
boxes, i = [], 0
size = None
for ch in JA:
    l, b, r, t = bounds(ch)
    if size is None: ys = np.where((band[:, runs[0][0]:runs[0][1]] > .5).any(1))[0]; size = (ys[-1] + 1 - ys[0]) / (t - b)
    a = runs[i][0]; e = runs[i][1]; i += 1
    while i < len(runs) and runs[i][1] - a <= (r - l) * size * 1.06: e = runs[i][1]; i += 1
    ys = np.where((band[:, a:e] > .5).any(1))[0]; boxes.append((a, ys[0], e, ys[-1] + 1))
assert i == len(runs), (i, len(runs), runs)
sc = np.array([[(x1 - x0) / (r - l), (y1 - y0) / (t - b)] for (x0, y0, x1, y1), (l, b, r, t) in zip(boxes, map(bounds, JA))])
print("日本語 横の比", np.round(sc[:, 0] * 1000, 1), "縦の比", np.round(sc[:, 1] * 1000, 1))
S = float(np.median(sc[[q for q, ch in enumerate(JA) if ch not in "ー・"]]))
by = float(np.median([(y0 + y1) / 2 + (t + b) / 2 * S for (x0, y0, x1, y1), (l, b, r, t) in zip(boxes, map(bounds, JA))]))
for ch, (x0, y0, x1, y1) in zip(JA, boxes):
    l, b, r, t = bounds(ch); gs, gn = font[ch]; pen = SVGPathPen(gs, ntos=f)
    gs[gn].draw(TransformPen(pen, Transform(S, 0, 0, -S, (x0 + x1) / 2 - (l + r) / 2 * S, by))); d.append(pen.getCommands())
W, HH = X1 - X0, Y1 - Y0
open(sys.argv[2], "w", encoding="utf-8").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {HH}" width="{W}" height="{HH}"><title>MENU &amp; PRICE　サービス・料金メニュー</title><path fill="#0a0a0a" d="{"".join(d[:-len(JA)])}" fill-rule="evenodd"/><path fill="#0a0a0a" d="{"".join(d[-len(JA):])}"/></svg>\n')
print("%dKB" % (os.path.getsize(sys.argv[2]) // 1024))
