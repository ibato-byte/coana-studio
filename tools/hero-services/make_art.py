"""「できること」（/services/）のヒーローの右の絵（チェックリスト・電卓・ノートPC・台）を、支給の画像から切り出して webp にする。

トップのヒーロー（tools/hero/make_art.py）と同じ作り。違うのは範囲と、地の黄色をトップのヒーローの --lemon（#ffd11f）にそろえること：
支給の画像の地は #fed40f でごくわずかに違うので、黄色い所だけを差の分だけずらす（白・黒・灰色はそのまま）。
地のむらは 1 色にそろえ、ふちは地の色へなだらかにつなぐ（まわりに四角い継ぎ目が出ないように）。

使い方:
  python3 -I make_art.py <元画像 2172×724> <出力フォルダ> <途中の PNG を置くフォルダ> [EDSR_x2.pb]
  → <出力フォルダ>/art.webp（1984×1448）・art-992.webp（992×724）
"""
import os
import sys
import time

import cv2
import numpy as np
from PIL import Image

src, outdir, work = sys.argv[1:4]
model = sys.argv[4] if len(sys.argv) > 4 else ""
SRC_BG = np.array([254, 212, 15], np.float32)   # 支給の画像の地（RGB）
BG = np.array([255, 209, 31], np.float32)       # --lemon
X0, Y0, X1, Y1 = 1180, 0, 2172, 724             # 絵の範囲（元の画像の座標）。src/style.css の .hero-svc の % はこの数字から

rgb = np.asarray(Image.open(src).convert("RGB"))
assert rgb.shape[:2] == (724, 2172), "元画像は 2172×724"
art = rgb[Y0:Y1, X0:X1].copy()
art[:, : 1190 - X0] = SRC_BG.astype(np.uint8)   # 左の字（E の右端 x=1178）のにじみを消す。紙の左端は x=1202


def finish(img, px):
    f = img.astype(np.float32)
    d = cv2.GaussianBlur(np.sqrt(((f - SRC_BG) ** 2).sum(2)), (0, 0), 1.2)
    a = np.clip((d - 5.0) / 9.0, 0, 1); a = (a * a * (3 - 2 * a))[..., None]
    yellow = np.clip((np.minimum(f[..., 0], f[..., 1]) - f[..., 2]) / (212 - 15), 0, 1)[..., None]
    out = (f + yellow * (BG - SRC_BG)) * a + BG * (1 - a)
    h, w = img.shape[:2]
    ramp = lambda n: np.clip((np.arange(n, dtype=np.float32) + 0.5) / px, 0, 1)
    e = np.minimum.outer(np.minimum(ramp(h), ramp(h)[::-1]), np.minimum(ramp(w), ramp(w)[::-1]))
    e = (e * e * (3 - 2 * e))[..., None]
    return np.clip(out * e + BG * (1 - e) + 0.5, 0, 255).astype(np.uint8)


def save(img, name, q):
    p = os.path.join(outdir, name)
    Image.fromarray(img).save(p, "WEBP", quality=q, method=6)
    back = np.asarray(Image.open(p).convert("RGB")).astype(int)
    edge = np.concatenate([back[0], back[-1], back[:, 0], back[:, -1]])
    print("%s %dx%d %dKB ふちの色 中央値=%s 最小=%s 最大=%s" % (name, img.shape[1], img.shape[0], os.path.getsize(p) // 1024, np.median(edge, 0), edge.min(0), edge.max(0)))


os.makedirs(outdir, exist_ok=True); os.makedirs(work, exist_ok=True)
save(finish(art, 12), "art-992.webp", 86)
raw2 = os.path.join(work, "art-2x-raw.png")
if model:
    t = time.time()
    sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel(model); sr.setModel("edsr", 2)
    big = sr.upsample(art[..., ::-1].copy())[..., ::-1]
    Image.fromarray(big).save(raw2)
    print("EDSR で 2 倍: %.0f 秒" % (time.time() - t))
elif os.path.exists(raw2):
    big = np.asarray(Image.open(raw2).convert("RGB"))
else:
    big = cv2.resize(art, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
    print("モデルがないので Lanczos で 2 倍（EDSR より少しぼける）")
save(finish(big, 24), "art.webp", 82)
