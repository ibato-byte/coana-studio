"""トップ「WHAT WE DO」の3つの絵を、動かせる部品に分ける（2026-12-30 オーナー指示「イラストに適当なアニメーションを」）。

入力は make_art.py が作った1枚の絵（tools/what-we-do/flat-*.webp）。部品はどれも元と同じ大きさの透過 webp で、重ねれば元の絵になる。
・back＝半円と床の影（部品の下に隠れていた所は、半円は描き直し、影は当てはめた形で埋める）
・ほかの部品は、輪郭の線を濃さの境目に合わせて（fit_edges）切り抜く。別の部品の下に隠れていた所は、動いたときに見える分だけ埋める
・画面の中の棒グラフは、消しておいて build.mjs の SVG で描く（下から伸びる動きのため）

使い方: python3 -I tools/what-we-do/make_layers.py   （リポジトリのルートで。要るもの: opencv-contrib-python numpy pillow scipy）
"""
import cv2
import numpy as np
from PIL import Image
from scipy.optimize import least_squares

MILK = np.array([253, 250, 246], np.float32); SUN = np.array([255, 214, 3], np.float32)
OUT = "public/images/what-we-do/"; S = 4


def load(n):
    a = np.asarray(Image.open(f"tools/what-we-do/flat-{n}.webp").convert("RGBA")).astype(np.float32)
    k = a[..., 3:] / 255
    return a[..., :3] * k + MILK * (1 - k)


def rounded(poly, radii, n=10):
    p = np.array(poly, float); m = len(p); out = []
    for i in range(m):
        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        a, b, c = p[i - 1], p[i], p[(i + 1) % m]
        if r <= 0: out.append(b); continue
        u = (a - b) / np.linalg.norm(a - b); v = (c - b) / np.linalg.norm(c - b)
        s, e = b + u * r, b + v * r
        for t in np.linspace(0, 1, n): out.append((1 - t) ** 2 * s + 2 * (1 - t) * t * b + t * t * e)
    return np.array(out)


def mask(shape, poly, radii=0, shrink=0.0):
    h, w = shape[:2]; m = np.zeros((h * S, w * S), np.uint8)
    cv2.fillPoly(m, [np.round((rounded(poly, radii) + 0.5) * S).astype(np.int32)], 255)
    if shrink: m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(shrink * S * 2) + 1,) * 2))
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def fit_edges(img, poly, skip=(), reach=5):
    """それぞれの辺を、法線の向きに少しずつずらして、明るさ・色の境目がいちばん強い所に合わせる。"""
    p = np.array(poly, float); m = len(p); g = cv2.GaussianBlur(img, (0, 0), 0.8); lines = []
    for i in range(m):
        a, b = p[i], p[(i + 1) % m]; d = b - a; L = np.linalg.norm(d); d /= L; nrm = np.array([d[1], -d[0]]); best = (0, 0.0, 0.0)
        if i not in skip and L > 30:
            t = np.linspace(0.12, 0.88, 60)[:, None]
            for o1 in np.arange(-reach, reach + .1, .5):
                for o2 in np.arange(-reach, reach + .1, .5):
                    c = a + (b - a) * t + nrm * (o1 * (1 - t) + o2 * t)
                    f = lambda q: cv2.remap(g, q[:, 0].astype(np.float32)[None], q[:, 1].astype(np.float32)[None], cv2.INTER_LINEAR)[0]
                    v = np.median(np.abs(f(c + nrm * 1.2) - f(c - nrm * 1.2)).sum(1)) - 0.6 * (abs(o1) + abs(o2))
                    if v > best[0]: best = (v, o1, o2)
        lines.append((a + nrm * best[1], b + nrm * best[2]))
    out = []
    for i in range(m):
        (a, b), (c, e) = lines[i - 1], lines[i]; A = np.array([b - a, -(e - c)]).T
        out.append(a + (b - a) * np.linalg.solve(A, c - a)[0] if abs(np.linalg.det(A)) > 1e-3 * np.linalg.norm(b - a) * np.linalg.norm(e - c) else (b + c) / 2)
    return np.array(out)


def dome(shape, cx, cy, r, bottom):
    h, w = shape[:2]; m = np.zeros((h * S, w * S), np.uint8)
    cv2.circle(m, (int(cx * S), int(cy * S)), int(r * S), 255, -1); m[int(bottom * S):] = 0
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def shadow(img, hide, y0):
    """床の影：見えている所に、だ円のぼけた形を当てはめる。"""
    h, w = img.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); d = (MILK - img).mean(2); ok = (hide < .01) & (yy > y0)
    X, Y, D = xx[ok][::7], yy[ok][::7], d[ok][::7]
    f = lambda q, X, Y: q[0] * np.exp(-np.abs((X - q[1]) / q[2]) ** 2.6 - np.abs((Y - q[3]) / q[4]) ** 2)
    q = least_squares(lambda q: f(q, X, Y) - D, [90, w / 2, w * .28, 490, 12], loss="soft_l1").x
    return np.clip(f(q, xx, yy) / 140, 0, 1)


def comp(base, col, a): return base * (1 - a[..., None]) + col * a[..., None]


def save(name, rgb, a):
    Image.fromarray(np.dstack([np.clip(rgb + .5, 0, 255), a * 255 + .5]).astype(np.uint8), "RGBA").save(OUT + name + ".webp", "WEBP", quality=88, alpha_quality=95, method=6, exact=False)


def save_back(name, shape, dm, sh):
    a = np.maximum(dm, sh); rgb = np.where(dm[..., None] > 0.004, SUN, np.array([135, 118, 92], np.float32)); save(name, rgb, a)


def drop(a, dx, dy, blur, k):
    M = np.float32([[1, 0, dx], [0, 1, dy]]); return cv2.GaussianBlur(cv2.warpAffine(a, M, a.shape[::-1]), (0, 0), blur) * k


def piece(name, img, a, hidden=None, fill=None, sh=None):
    """a＝部品の形、hidden＝別の部品に隠れている所。sh＝(dx, dy, ぼけ, 濃さ) で、半円の上に落ちる影を足す。"""
    rgb = img.copy()
    if hidden is not None:
        hm = ((hidden > .003) & (a > .003)).astype(np.uint8); hm = cv2.dilate(hm, np.ones((5, 5)))
        out = (a < .5).astype(np.uint8)
        if fill is not None: rgb[hm > 0] = fill
        else:
            t = np.clip(rgb, 0, 255).astype(np.uint8); rgb = np.where(hm[..., None] > 0, cv2.inpaint(t, ((hm | cv2.dilate(out, np.ones((3, 3)))) > 0).astype(np.uint8), 5, cv2.INPAINT_TELEA), t).astype(np.float32)
    # ふちに残る地の色を、内側の色でおきかえる
    inner = cv2.erode((a > .98).astype(np.uint8), np.ones((3, 3))); w = cv2.GaussianBlur(inner.astype(np.float32), (0, 0), 1.6)[..., None]
    ext = cv2.GaussianBlur(rgb * inner[..., None], (0, 0), 1.6) / np.maximum(w, 1e-4); edge = (inner == 0) & (w[..., 0] > .02); rgb[edge] = ext[edge]
    al = a
    if sh:
        s = drop(a, *sh); al = a + s * (1 - a); rgb = np.where(a[..., None] > .001, rgb * a[..., None] / np.maximum(al[..., None], 1e-4) + np.array([110, 74, 0]) * (1 - a[..., None] / np.maximum(al[..., None], 1e-4)), np.array([110, 74, 0]))
    save(name, rgb.astype(np.float32), al)


if __name__ == "__main__":
    # ── DESIGN：ノートPC・後ろの紙・手前の紙
    im = load("design")
    lap = fit_edges(im, [(99, 169), (400, 129), (440, 349), (558, 409), (553, 426), (242, 488), (142, 412)], skip=(4, 6))
    la = mask(im.shape, lap, [16, 16, 0, 9, 6, 8, 14], .5)
    pb = fit_edges(im, [(516, 177), (648, 211), (588, 400), (454, 357)], skip=(3,)); b = mask(im.shape, pb, 5, .5)
    pa = np.array([(426, 16), (601, 45), (529, 318), (322, 281)], float); fa = fit_edges(im, pa, skip=(1, 2, 3)); fa[1:] = pa[1:]; a = mask(im.shape, fa, 4, .5)
    print("design", np.round(lap).tolist(), np.round(pb).tolist())
    save_back("design-back", im.shape, dome(im.shape, 354.6, 347.4, 311.4, 366.6), shadow(im, cv2.dilate(la, np.ones((9, 9))), 455))
    piece("design-a", im, a, np.maximum(la, b), sh=(-3, 6, 7, .20)); piece("design-b", im, b, la, fill=np.array([242, 236, 229]), sh=(-3, 7, 7, .24)); piece("design-pc", im, la)
    # ── SNS：スマホ・左の投稿・右の投稿
    im = load("sns")
    ph = fit_edges(im, [(318, 78), (497, 103), (423, 481), (221, 446)]); p = mask(im.shape, ph, [30, 34, 36, 36], .5)
    pl = np.array([(87, 84), (246, 65), (289, 261), (126, 287)], float); l = mask(im.shape, pl, [12, 10, 10, 10], .5)
    pr = np.array([(493, 233), (647, 260), (610, 440), (450, 412)], float); r = mask(im.shape, pr, [10, 12, 12, 10], .5)
    print("sns", np.round(ph).tolist())
    save_back("sns-back", im.shape, dome(im.shape, 350.6, 346.8, 309.6, 366.8), shadow(im, cv2.dilate(p, np.ones((9, 9))), 455))
    piece("sns-l", im, l, p, fill=np.array([247, 243, 239]), sh=(-2, 8, 8, .24)); piece("sns-r", im, r, sh=(-2, 7, 8, .24)); piece("sns-phone", im, p, sh=(4, 6, 8, .16))
    # ── SYSTEM：画面と箱はそのまま、白い箱だけ浮かせる。棒グラフは消して SVG で描く
    im = load("system"); base = im.copy()
    cube = [(508, 221), (571, 202), (661, 214), (660, 318), (608, 343), (508, 331)]; c = mask(im.shape, cube, [3, 4, 6, 4, 4, 3], .5)
    hole = cv2.dilate((c > .003).astype(np.uint8), np.ones((9, 9)))
    clean = comp(comp(np.broadcast_to(MILK, im.shape).copy(), SUN, dome(im.shape, 353.2, 359.0, 324.2, 366.8)), np.array([253, 217, 62]), mask(im.shape, [(434, 337), (504, 311), (615, 336), (563, 348)]))
    clean = comp(clean, np.array([226, 180, 4]), mask(im.shape, [(563, 348), (615, 336), (615, 381), (567, 398)]))
    base[hole > 0] = clean[hole > 0]
    bars = np.zeros(im.shape[:2], np.uint8)
    for q in ([(249, 264), (284, 264), (280, 313), (245, 314)], [(297, 236), (333, 234), (328, 312), (291, 313)], [(347, 196), (385, 195), (377, 311), (339, 312)], [(399, 157), (437, 155), (427, 310), (388, 311)]):
        cv2.fillPoly(bars, [np.array(q, np.int32)], 1)
    # 棒のあった所は、画面の地の色（まわりの白い所の中央値）でならす
    bm = cv2.GaussianBlur(cv2.dilate(bars, np.ones((17, 17))).astype(np.float32), (0, 0), 3)[..., None]; bm = np.clip(bm * 1.6, 0, 1)
    base = base * (1 - bm) + np.median(base[120:240, 250:330].reshape(-1, 3), 0) * bm
    al = np.asarray(Image.open("tools/what-we-do/flat-system.webp").convert("RGBA"))[..., 3].astype(np.float32) / 255
    dm = dome(im.shape, 353.2, 359.0, 324.2, 366.8); al[hole > 0] = np.maximum(dm, (np.abs(clean - MILK).sum(2) > 8).astype(np.float32))[hole > 0]
    al[mask(im.shape, [(100, 140), (470, 104), (455, 345), (92, 350)]) > .5] = 1
    save("system-base", base, al); piece("system-cube", im, c, sh=(-2, 7, 6, .18))
