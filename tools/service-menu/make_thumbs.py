"""「サービス・料金」（/services/）のサービス一覧のサムネイル7枚を、オーナー支給の画像（source.png、1774×887）から切り出して webp にする。

・写真のふちは支給の画像で測った値。1px 内側を切る（角の丸みは CSS の border-radius で付ける。ふちに地の色がにじまないように）
・7枚とも同じ縦横比（380×245）にそろえる。足りない分だけ上下左右を切る。ゲームだけは横長で、切ると右のスマホが欠けるので、何もない上下のふちを少しのばす
・高精細の画面でぼけないよう 2 倍に拡大する（EDSR。モデルを渡さなければ Lanczos）
・画面や紙の中の小さな文字（COANA STUDIO・CRM・AI Chatbot）は、支給の画像では字がつぶれて読めないので、同じ位置・傾き・大きさで書き直す（Figtree 800）

使い方: python3 -I tools/service-menu/make_thumbs.py <figtree-latin-800-normal.woff2（npm の @fontsource/figtree）> public/images/service-menu [EDSR_x2.pb]
要るもの: pip install opencv-contrib-python numpy pillow fonttools brotli
"""
import io
import os
import sys

import cv2
import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

woff, outdir = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else ""
here = os.path.dirname(os.path.abspath(__file__))
img = cv2.imread(os.path.join(here, "source.png"), cv2.IMREAD_COLOR)
assert img is not None and img.shape[:2] == (887, 1774), "元画像は 1774×887"
W, H = 380, 245
# 写真の左上と大きさ（支給の画像の座標）
BOX = {"web": (42, 395, 190, 123), "design": (42, 555, 189, 122), "video": (42, 709, 189, 124), "sns": (628, 395, 184, 123),
       "system": (1203, 395, 198, 127), "ai": (1203, 553, 198, 124), "game": (1203, 709, 200, 123)}
# 書き直す文字：(文, 下線の左端, 下線の右端, 大文字の高さの向き, 色 RGB)。座標は 2 倍にした写真の px
WORDS = {
    "web": [("COANA STUDIO", (103, 100), (202.5, 91), (-.9, -10.4), (27, 30, 34))],
    "design": [("COANA", (154, 189), (204.5, 182.4), (-2.2, -9.2), (34, 40, 44)), ("STUDIO", (161, 203.8), (210.6, 197.4), (-2.2, -9.2), (34, 40, 44))],
    "sns": [("COANA STUDIO", (172.4, 51.6), (244.2, 67), (1.8, -8), (34, 36, 40))],
    "system": [("CRM", (97.5, 45.8), (121, 46.8), (0, -8.8), (232, 237, 250))],
    "ai": [("AI Chatbot", (83.4, 163.6), (150.4, 161.9), (-.1, -9.2), (30, 44, 68))],
}
f = TTFont(woff); f.flavor = None; buf = io.BytesIO(); f.save(buf)
CAP = f["OS/2"].sCapHeight / f["head"].unitsPerEm
S = 8  # 文字を描くときの細かさ
sr = None
if model:
    sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel(model); sr.setModel("edsr", 2)


def erase(a, quad):
    """つぶれた文字を消す：まわりの地の色を平面で当てはめて塗る（ふちは少しぼかしてなじませる）"""
    m = np.zeros(a.shape[:2], np.uint8); cv2.fillConvexPoly(m, np.round(quad).astype(np.int32), 255)
    ring = (cv2.dilate(m, np.ones((5, 5), np.uint8)) > 0) & (m == 0)
    ys, xs = np.nonzero(ring); px = a[ys, xs].astype(np.float64); keep = np.ones(len(xs), bool)
    A = np.c_[xs, ys, np.ones(len(xs))]
    for _ in range(4):  # となりの絵に当たっている所は外して当てはめ直す
        c = np.linalg.lstsq(A[keep], px[keep], rcond=None)[0]; e = np.abs(px - A @ c).max(1); keep = e < max(6, np.percentile(e[keep], 80))
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    fill = np.dstack([xx * c[0, i] + yy * c[1, i] + c[2, i] for i in range(3)])
    k = cv2.GaussianBlur(m, (0, 0), 1.1).astype(np.float64)[..., None] / 255
    return np.clip(a * (1 - k) + fill * k, 0, 255).astype(np.uint8)


def word(a, text, bl, br, up, rgb):
    bl, br, up = (np.array(v, float) for v in (bl, br, up)); run = br - bl; r1 = run / np.hypot(*run); u1 = up / np.hypot(*up)
    descend = 0
    a = erase(a, np.array([bl - r1 * 3 - u1 * (2.6 + descend), br + r1 * 3 - u1 * (2.6 + descend), br + r1 * 3 + up + u1 * 3, bl - r1 * 3 + up + u1 * 3]))
    size = 400; font = ImageFont.truetype(io.BytesIO(buf.getvalue()), size); cap = CAP * size
    x0, _, x1, _ = font.getbbox(text, anchor="ls")
    mask = Image.new("L", (x1 - x0 + 40, int(cap * 1.5)), 0); ImageDraw.Draw(mask).text((20 - x0, cap * 1.25), text, font=font, fill=255, anchor="ls")
    print("  %s 横÷高さ：書体 %.2f／写真 %.2f" % (text, (x1 - x0) / cap, np.hypot(*run) / np.hypot(*up)))
    src = np.float32([[20, cap * 1.25], [20 + x1 - x0, cap * 1.25], [20, cap * .25]]); dst = np.float32([bl, br, bl + up]) * S
    big = cv2.warpAffine(cv2.GaussianBlur(np.array(mask), (0, 0), size / 100), cv2.getAffineTransform(src, dst), (a.shape[1] * S, a.shape[0] * S), flags=cv2.INTER_AREA)
    k = cv2.GaussianBlur(cv2.resize(big, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_AREA), (0, 0), .45).astype(np.float64)[..., None] / 255
    return np.clip(a * (1 - k) + np.array(rgb[::-1], float) * k, 0, 255).astype(np.uint8)


os.makedirs(outdir, exist_ok=True)
for key, (x, y, w, h) in BOX.items():
    a = img[y:y + h, x:x + w]
    b = sr.upsample(a) if sr is not None else cv2.resize(a, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
    for t in WORDS.get(key, []):
        b = word(b, *t)
    b = b[3:-3, 3:-3]  # ふちの明るい線を外す
    bh, bw = b.shape[:2]
    if key == "game":
        add = round(bw * H / W) - bh; top = round(add * .6)
        b = cv2.copyMakeBorder(b, top, add - top, 0, 0, cv2.BORDER_REPLICATE)
    elif bw / bh > W / H:
        n = round(bh * W / H); o = (bw - n) // 2; b = b[:, o:o + n]
    else:
        n = round(bw * H / W); o = round((bh - n) * .3); b = b[o:o + n]
    b = cv2.resize(b, (W, H), interpolation=cv2.INTER_AREA if b.shape[1] > W else cv2.INTER_CUBIC)
    p = os.path.join(outdir, key + ".webp")
    Image.fromarray(cv2.cvtColor(b, cv2.COLOR_BGR2RGB)).save(p, "WEBP", quality=88, method=6)
    print(p, "%d×%d" % (W, H), os.path.getsize(p) // 1024, "KB", flush=True)
