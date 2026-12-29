"""トップ「WHAT WE DO」の3つの絵を、オーナー支給の画像（source.png、1448×1086）から切り出して webp にする。

・切り出す範囲は、元の画像の列の左端〜右端（build.mjs・style.css の列の幅の比と同じ）。だから絵は列の幅いっぱいに置けば元と同じ位置になる
・地は透明にする（webp に色を焼き込むと 1 階調ずれて、絵のまわりに四角い継ぎ目が出る）。影は残す。CSS の地の色は --milk #fdfaf6
・高精細の画面用に 2 倍の版も作る（EDSR。モデルを渡さなければ Lanczos）

使い方: python3 -I make_art.py <source.png> <出力フォルダ> [EDSR_x2.pb]
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

src, outdir = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else ""
os.makedirs(outdir, exist_ok=True)
BG = np.array([246, 250, 253], np.float32)      # BGR
Y0, Y1 = 414, 678
COLS = {"design": (82, 435), "sns": (532, 894), "system": (994, 1376)}

img = cv2.imread(src, cv2.IMREAD_COLOR)
assert img is not None and img.shape[:2] == (1086, 1448), "元画像は 1448×1086"
sr = None
if model:
    sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel(model); sr.setModel("edsr", 2)


def clean(a, px):
    f = a.astype(np.float32)
    d = cv2.GaussianBlur(np.sqrt(((f - BG) ** 2).sum(2)), (0, 0), 1.2)
    k = np.clip((d - 4.0) / 8.0, 0, 1); k = k * k * (3 - 2 * k)
    h, w = k.shape
    r = lambda n: np.clip((np.arange(n) + 0.5) / px, 0, 1)
    k = k * np.minimum.outer(np.minimum(r(h), r(h)[::-1]), np.minimum(r(w), r(w)[::-1]))
    return np.dstack([a, np.clip(k * 255 + 0.5, 0, 255).astype(np.uint8)])


for name, (x0, x1) in COLS.items():
    a = img[Y0:Y1, x0:x1]
    big = sr.upsample(a) if sr is not None else cv2.resize(a, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
    out = clean(big, 8)
    p = os.path.join(outdir, name + ".webp")
    Image.fromarray(cv2.cvtColor(out, cv2.COLOR_BGRA2RGBA)).save(p, "WEBP", quality=88, method=6)
    e = np.asarray(Image.open(p).convert("RGBA"))[..., 3]
    print(name, out.shape[1], out.shape[0], os.path.getsize(p) // 1024, "KB ふちの透け", max(e[0].max(), e[-1].max(), e[:, 0].max(), e[:, -1].max()))
