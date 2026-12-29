"""ヒーローの文字（COANA STUDIO／想いを、伝わるデザインに。）を、元の画像からなぞって SVG にする。

画像のままだと、大きい画面・高精細の画面で字のふちがぼける。字の形は画像のものをそのまま使う。
・英字の2行：角は角のまま（両側の線をのばした交点に立て直す）、まっすぐな辺は直線、
  まるい所は少ない曲線でなめらかに当てはめる（Schneider の曲線当てはめ）
・日本語の行：字が小さく角が多いので、potrace でそのままなぞる

要るもの: numpy・opencv-python・potracer（pip install potracer）
使い方: python3 -I fit_title.py <元画像 1672×941> <出力 SVG>      （DEBUG=1 で、見つけた角の位置を出す）
"""
import os
import sys

import cv2
import numpy as np
import potrace

src, out = sys.argv[1], sys.argv[2]
DEBUG = bool(os.environ.get("DEBUG"))
UP = 4                                  # 拡大率（輪郭を画素より細かく取るため）
X0, Y0, X1, Y1 = 40, 224, 804, 672      # 文字のある範囲（元画像 1672×941 の座標）。build.mjs・style.css の % はこの数字から
BG = np.array([254.0, 209.0, 30.0])     # 地の黄色
SPLIT_Y = 350                           # これより上＝大きな英字の2行（箱の中の座標）。下は日本語の行
TITLE = "COANA STUDIO　想いを、伝わるデザインに。"
# ほかの画像の文字にも使う（tools/what-we-do/make.sh）。何も渡さなければヒーローの値
if os.environ.get("BOX"): X0, Y0, X1, Y1 = map(int, os.environ["BOX"].split(","))
if os.environ.get("BG"): BG = np.array([float(v) for v in os.environ["BG"].split(",")])
if os.environ.get("SPLIT"): SPLIT_Y = int(os.environ["SPLIT"])
TITLE = os.environ.get("TITLE", TITLE)

bgr = cv2.imread(src, cv2.IMREAD_COLOR)
rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float32)[Y0:Y1, X0:X1]
ink = (1.0 - np.clip((rgb @ BG) / float(BG @ BG), 0.0, 1.0)).astype(np.float32)   # 0＝地、1＝黒
big = cv2.resize(ink, None, fx=UP, fy=UP, interpolation=cv2.INTER_CUBIC)
big = cv2.GaussianBlur(big, (0, 0), UP * 0.45)
mask = (big > 0.5).astype(np.uint8)
gx = cv2.Sobel(big, cv2.CV_32F, 1, 0, ksize=3) / 8.0
gy = cv2.Sobel(big, cv2.CV_32F, 0, 1, ksize=3) / 8.0

contours, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)


def refine(pts):
    """輪郭の点を、濃さがちょうど 0.5 になる位置へ寄せる（画素の階段をなくす）。"""
    xi = np.clip(pts[:, 0].round().astype(int), 0, big.shape[1] - 1)
    yi = np.clip(pts[:, 1].round().astype(int), 0, big.shape[0] - 1)
    v = big[yi, xi]; ggx = gx[yi, xi]; ggy = gy[yi, xi]
    n2 = ggx * ggx + ggy * ggy + 1e-6
    step = np.clip((0.5 - v) / n2, -1.5 / np.sqrt(n2), 1.5 / np.sqrt(n2))
    return pts + np.stack([ggx * step, ggy * step], 1)


def smooth_closed(pts, sigma):
    if sigma <= 0: return pts
    n = len(pts); r = int(min(n // 2 - 1, max(1, round(sigma * 3))))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    ext = np.concatenate([pts[-r:], pts, pts[:r]])
    return np.stack([np.convolve(ext[:, 0], k, "valid"), np.convolve(ext[:, 1], k, "valid")], 1)


def resample(pts, step):
    """閉じた輪郭を、長さ step ごとの点に取り直す。"""
    d = np.linalg.norm(np.diff(np.concatenate([pts, pts[:1]]), axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(d)]); total = s[-1]
    n = max(8, int(round(total / step)))
    t = np.linspace(0, total, n, endpoint=False)
    p2 = np.concatenate([pts, pts[:1]])
    return np.stack([np.interp(t, s, p2[:, 0]), np.interp(t, s, p2[:, 1])], 1)


# ───── Schneider の曲線当てはめ ─────
def bez(c, t):
    t = np.asarray(t)[:, None]
    return ((1 - t) ** 3) * c[0] + 3 * ((1 - t) ** 2) * t * c[1] + 3 * (1 - t) * t * t * c[2] + (t ** 3) * c[3]


def chord(pts):
    d = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    u = np.concatenate([[0], np.cumsum(d)])
    return u / u[-1] if u[-1] > 0 else np.linspace(0, 1, len(pts))


def gen(pts, u, t1, t2):
    p0, p3 = pts[0], pts[-1]
    b0 = (1 - u) ** 3; b1 = 3 * (1 - u) ** 2 * u; b2 = 3 * (1 - u) * u * u; b3 = u ** 3
    a1 = b1[:, None] * t1; a2 = b2[:, None] * t2
    c00 = (a1 * a1).sum(); c01 = (a1 * a2).sum(); c11 = (a2 * a2).sum()
    tmp = pts - (p0 * (b0 + b1)[:, None] + p3 * (b2 + b3)[:, None])
    x0 = (a1 * tmp).sum(); x1 = (a2 * tmp).sum()
    det = c00 * c11 - c01 * c01
    seg = np.linalg.norm(p3 - p0)
    if abs(det) > 1e-9:
        al = (x0 * c11 - x1 * c01) / det; ar = (c00 * x1 - c01 * x0) / det
    else:
        al = ar = 0
    eps = 1e-6 * seg
    if al < eps or ar < eps or al > seg * 3 or ar > seg * 3:
        al = ar = seg / 3.0
    return np.array([p0, p0 + t1 * al, p3 + t2 * ar, p3])


def reparam(c, pts, u):
    d1 = 3 * (c[1:] - c[:-1]); d2 = 2 * (d1[1:] - d1[:-1])
    out = u.copy()
    for i, (p, t) in enumerate(zip(pts, u)):
        q = bez(c, [t])[0]
        q1 = ((1 - t) ** 2) * d1[0] + 2 * (1 - t) * t * d1[1] + t * t * d1[2]
        q2 = (1 - t) * d2[0] + t * d2[1]
        num = ((q - p) * q1).sum(); den = (q1 * q1).sum() + ((q - p) * q2).sum()
        if abs(den) > 1e-12: out[i] = min(1.0, max(0.0, t - num / den))
    return out


def fit(pts, t1, t2, err, depth=0):
    if len(pts) == 2:
        d = np.linalg.norm(pts[1] - pts[0]) / 3.0
        return [np.array([pts[0], pts[0] + t1 * d, pts[1] + t2 * d, pts[1]])]
    u = chord(pts)
    c = gen(pts, u, t1, t2)
    for _ in range(6):
        d = np.linalg.norm(bez(c, u) - pts, axis=1)
        k = int(d.argmax())
        if d[k] < err: return [c]
        if d[k] > err * 4: break
        u = reparam(c, pts, u); c = gen(pts, u, t1, t2)
    d = np.linalg.norm(bez(c, u) - pts, axis=1); k = int(d.argmax())
    if d[k] < err: return [c]
    k = min(max(k, 1), len(pts) - 2)
    a = pts[max(0, k - 2)]; b = pts[min(len(pts) - 1, k + 2)]
    tc = a - b; nrm = np.linalg.norm(tc)
    tc = tc / nrm if nrm > 0 else np.array([1.0, 0.0])
    return fit(pts[: k + 1], t1, tc, err, depth + 1) + fit(pts[k:], -tc, t2, err, depth + 1)


def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 0 else np.array([1.0, 0.0])


def tls(pts):
    """いちばん合う直線（通る点・向き・最大のずれ）。向きは点の並びの進む向き。"""
    c0 = pts.mean(0); c = pts - c0
    _, _, vt = np.linalg.svd(c, full_matrices=False)
    d = vt[0]
    if np.dot(d, pts[-1] - pts[0]) < 0: d = -d
    dev = np.abs(c @ np.array([-d[1], d[0]])).max()
    return c0, d, dev


def run_len(P, tol, minlen):
    """P の先頭から、直線とみなせる所まで（点の数）。なければ 0。"""
    n = len(P)
    if n < minlen: return 0
    if tls(P[:minlen])[2] > tol: return 0
    lo, hi = minlen, n
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if tls(P[:mid])[2] <= tol: lo = mid
        else: hi = mid - 1
    return lo


def cross(p1, d1, p2, d2):
    A = np.array([[d1[0], -d2[0]], [d1[1], -d2[1]]])
    if abs(np.linalg.det(A)) < 0.12: return None
    s, t = np.linalg.solve(A, p2 - p1)
    return p1 + s * d1, s, t


def process(cnt):
    """大きな英字の輪郭 1つ → 線分とベジェ曲線の並び。
    角は角のまま（両側の線をのばした交点に立て直す）、まっすぐな辺は直線、まるい所は少ない曲線でなめらかに。"""
    pts = cnt[:, 0, :].astype(np.float64)
    pts = refine(pts)
    pts = smooth_closed(pts, 1.2)                 # 画素の階段だけをならす（拡大後の画素）
    step = 0.5 * UP                               # 元画像で 0.5 画素ごとの点に取り直す
    pts = resample(pts, step)
    n = len(pts); per = 2.0                       # 元画像 1 画素あたりの点の数
    k = int(round(2.4 * per))
    idx = np.arange(n)
    v1 = pts - pts[(idx - k) % n]; v2 = pts[(idx + k) % n] - pts
    ang = np.abs(np.arctan2(v1[:, 0] * v2[:, 1] - v1[:, 1] * v2[:, 0], (v1 * v2).sum(1)))
    thr = np.deg2rad(33); win = int(round(2.0 * per))
    corners = []
    for i in range(n):
        if ang[i] < thr: continue
        nb = ang[(np.arange(i - win, i + win + 1)) % n]
        if ang[i] >= nb.max() - 1e-9 and (not corners or (i - corners[-1]) > win): corners.append(i)
    if len(corners) >= 2 and (corners[0] + n - corners[-1]) <= win: corners.pop()
    if DEBUG: print("contour x%.0f-%.0f y%.0f-%.0f n=%d corners=%s" % (pts[:,0].min()/UP, pts[:,0].max()/UP, pts[:,1].min()/UP, pts[:,1].max()/UP, n, [(round(pts[c][0]/UP), round(pts[c][1]/UP), round(float(np.rad2deg(ang[c])))) for c in corners]))
    err = 0.4 * UP                                # 曲線の当てはめの許容（元画像で 0.4 画素）
    tol = 0.25 * UP                               # 直線とみなす許容（元画像で 0.25 画素）
    minlen = int(round(16 * per))                 # 直線とみなす最短（元画像で 16 画素。大きな円弧を直線と見まちがえない長さ）
    trim = int(round(3 * per))                    # 直線の終わりは少し手前で止める（その先の曲がり始めを巻き込まない）
    skip = int(round(1.6 * per))                  # 角のまるみ（ぼけ）の分は使わない
    if not corners:
        out = []
        cuts = [int(round(n * q / 4)) % n for q in range(4)]
        for a, b in zip(cuts, cuts[1:] + [cuts[0] + n]):
            seg = pts[np.arange(a, b + 1) % n]
            ta = unit(pts[(a + 10) % n] - pts[(a - 10) % n]); tb = unit(pts[(b - 10) % n] - pts[(b + 10) % n])
            out += [("C", c) for c in fit(seg, ta, tb, err)]
        return [("M", out[0][1][0])] + out
    # 角と角の間を、頭の直線・まんなかの曲線・終わりの直線に分ける
    segs = []
    for a, b in zip(corners, corners[1:] + [corners[0] + n]):
        seg = pts[np.arange(a, b + 1) % n]; m = len(seg)
        if m < 2 * skip + 4:
            segs.append({"short": True, "p0": seg[0], "p1": seg[-1]}); continue
        P = seg[skip: m - skip]
        j = run_len(P, tol, min(minlen, len(P)))
        if j >= len(P) - 1:
            c0, d, _ = tls(P)
            segs.append({"head": (c0, d), "tail": (c0, d), "mid": None, "P": P}); continue
        jt = run_len(P[::-1], tol, min(minlen, len(P)))
        if j: j = max(0, j - trim) if j - trim >= minlen // 2 else 0
        if jt: jt = max(0, jt - trim) if jt - trim >= minlen // 2 else 0
        if j + jt > len(P) - 4:   # 2本の直線がなめらかにつながる所（ほとんど無い）：まんなかで分ける
            j = min(j, len(P) // 2); jt = min(jt, len(P) - j - 4) if len(P) - j - 4 > 0 else 0
        head = tls(P[:j])[:2] if j else None
        tail = None
        if jt:
            c0, d, _ = tls(P[len(P) - jt:]); tail = (c0, d)
        tn = int(round(3.0 * per))
        ta = head[1] if head else tls(P[:tn])[1]
        tb = tail[1] if tail else tls(P[len(P) - tn:])[1]
        segs.append({"head": head, "tail": tail, "mid": P[max(0, j - 1): len(P) - max(0, jt - 1)], "P": P, "ta": ta, "tb": tb, "j": j, "jt": jt})
    m = len(segs)
    # 角：となり合う区間の端の線をのばした交点
    ends = []
    for i in range(m):
        cur, nxt = segs[i], segs[(i + 1) % m]
        fallback = pts[corners[(i + 1) % m] % n]
        if cur.get("short") or nxt.get("short"): ends.append(fallback); continue
        pa = cur["P"][-1]; da = cur["tail"][1] if cur["tail"] else cur["tb"]
        if cur["tail"]: pa = cur["tail"][0]
        pb = nxt["P"][0]; db = nxt["head"][1] if nxt["head"] else nxt["ta"]
        if nxt["head"]: pb = nxt["head"][0]
        r = cross(pa, da, pb, db)
        c = r[0] if r is not None and np.linalg.norm(r[0] - fallback) < 2.6 * UP else fallback
        ends.append(c)
    out = []
    for i in range(m):
        cur = segs[i]; start = ends[(i - 1) % m]; end = ends[i]
        if cur.get("short") or cur["mid"] is None:
            out.append(("L", end)); continue
        mid = cur["mid"]
        # 頭の直線：角から、直線の終わりの点（線の上に落とした位置）まで
        if cur["head"]:
            c0, d = cur["head"]; q = c0 + d * np.dot(mid[0] - c0, d); out.append(("L", q)); first = q
        else:
            first = start
        if cur["tail"]:
            c0, d = cur["tail"]; last = c0 + d * np.dot(mid[-1] - c0, d)
        else:
            last = end
        body = np.concatenate([[first], mid[1:-1], [last]]) if len(mid) > 2 else np.array([first, last])
        for c in fit(body, unit(cur["ta"]), unit(-cur["tb"]), err): out.append(("C", c))
        if cur["tail"]: out.append(("L", end))
    return [("M", ends[-1])] + out


def f(p):
    return "%.2f %.2f" % (p[0] / UP, p[1] / UP)


def path_big(cnt):
    d = []
    for kind, v in process(cnt):
        if kind == "M": d.append("M" + f(v))
        elif kind == "L": d.append("L" + f(v))
        else: d.append("C" + f(v[1]) + " " + f(v[2]) + " " + f(v[3]))
    return "".join(d) + "Z"


d_all = []; nbig = 0
small = np.zeros_like(mask)
for i, cnt in enumerate(contours):
    if cv2.contourArea(cnt) < 6 * UP * UP: continue
    ys = cnt[:, 0, 1] / UP
    top = hier[0][i][3]
    ref = contours[top] if top >= 0 else cnt      # 穴は、外側の輪郭の位置で行を決める
    ry = ref[:, 0, 1] / UP
    if ry.max() < SPLIT_Y:                         # 英字の2行
        d_all.append(path_big(cnt)); nbig += 1
# 日本語の行：下の帯だけを potrace でなぞる
band = mask.copy(); band[: SPLIT_Y * UP] = 0
plist = potrace.Bitmap(band == 0).trace(turdsize=UP * UP * 4, turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY, alphamax=1.0, opticurve=True, opttolerance=0.4 * UP)
def pp(p): return "%.2f %.2f" % (p.x / UP, p.y / UP)
for curve in plist:
    d = ["M" + pp(curve.start_point)]
    for sg in curve.segments:
        d.append(("L" + pp(sg.c) + "L" + pp(sg.end_point)) if sg.is_corner else ("C" + pp(sg.c1) + " " + pp(sg.c2) + " " + pp(sg.end_point)))
    d_all.append("".join(d) + "Z")

w, h = X1 - X0, Y1 - Y0
svg = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">'
    '<title>%s</title>'
    '<path fill="#0a0a0a" fill-rule="evenodd" d="%s"/></svg>\n' % (w, h, w, h, TITLE, "".join(d_all))
)
open(out, "w", encoding="utf-8").write(svg)
print("big contours", nbig, "small curves", len(plist), "svg bytes", len(svg))
