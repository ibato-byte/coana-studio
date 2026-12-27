"""ヒーローの右側の絵（ノートPC・スマホ・ポスター・台）を、元の画像から切り出して webp にする。

・文字（左側）は別に SVG にしている（fit_title.py）ので、絵の範囲だけを切り出す
・地の黄色のわずかなむら（1〜4 階調）は、CSS の地の色（--lemon）と同じ 1 色にそろえる。影は残す
・ふちは地の色へなだらかにつなぐ（箱の外との継ぎ目が出ないように）
・高精細の画面用に 2 倍の版も作る（EDSR で拡大。OpenCV の dnn_superres と EDSR_x2.pb が要る。2 コアで 7 分ほど）

使い方:
  python3 -I make_art.py <元画像 1672×941> <出力フォルダ> [EDSR_x2.pb]
  → <出力フォルダ>/art.webp（1824×1882）・art-912.webp（912×941）。途中の PNG は <出力フォルダ>/_work/ に残す
  2 倍の拡大だけやり直さないとき（_work/art-2x-raw.png がある）は、モデルを渡さなければそれを使う
"""
import os
import sys
import time
import numpy as np
import cv2
from PIL import Image

src, outdir = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else ""
work = os.path.join(outdir, "_work")
os.makedirs(work, exist_ok=True)

BG = (254, 209, 30)                       # 元の画像の地の黄色（RGB）
X0, Y0, X1, Y1 = 760, 0, 1672, 941        # 絵の範囲（元の画像の座標）。build.mjs・style.css の % はこの数字から

bgr = cv2.imread(src, cv2.IMREAD_COLOR)
assert bgr is not None and bgr.shape[:2] == (941, 1672), "元画像は 1672×941"
art = bgr[Y0:Y1, X0:X1].copy()
bg_bgr = np.array(BG[::-1], np.uint8)
# 左に入り込む文字（「に。」の右端は x=791、y は 700 より上）を地の色で消す。台の左端は x=797 から
art[: 700 - Y0, : 794 - X0] = bg_bgr


def flatten(img):
    """地の色に近い所（むら・ノイズ）を、地の 1 色にそろえる。離れるほど元のまま（影は残る）。"""
    f = img.astype(np.float32)
    d = np.sqrt(((f - np.array(BG[::-1], np.float32)) ** 2).sum(2))
    d = cv2.GaussianBlur(d, (0, 0), 1.2)              # 1 画素ごとのばらつきで点々にならないように
    a = np.clip((d - 5.0) / (14.0 - 5.0), 0, 1)
    a = (a * a * (3 - 2 * a))[..., None]
    return np.clip(f * a + np.array(BG[::-1], np.float32) * (1 - a) + 0.5, 0, 255).astype(np.uint8)


def feather(img, px):
    """ふちの px 画素を、地の色へなだらかにつなぐ。"""
    h, w = img.shape[:2]
    ramp = lambda n: np.clip((np.arange(n, dtype=np.float32) + 0.5) / px, 0, 1)
    ax = np.minimum(ramp(w), ramp(w)[::-1]); ay = np.minimum(ramp(h), ramp(h)[::-1])
    a = np.minimum.outer(ay, ax)
    a = (a * a * (3 - 2 * a))[..., None]
    out = img.astype(np.float32) * a + np.array(BG[::-1], np.float32) * (1 - a)
    return np.clip(out + 0.5, 0, 255).astype(np.uint8)


def save(img, name, q):
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    p = os.path.join(outdir, name)
    Image.fromarray(rgb).save(p, "WEBP", quality=q, method=6)
    back = np.asarray(Image.open(p).convert("RGB")).astype(int)
    edge = np.concatenate([back[0], back[-1], back[:, 0], back[:, -1]])
    print("%s %dx%d %dKB ふちの色 中央値=%s 最小=%s 最大=%s" % (name, img.shape[1], img.shape[0], os.path.getsize(p) // 1024, np.median(edge, 0), edge.min(0), edge.max(0)))


# 1 倍
save(feather(flatten(art), 16), "art-912.webp", 86)

# 2 倍
raw2 = os.path.join(work, "art-2x-raw.png")
if model:
    t = time.time()
    sr = cv2.dnn_superres.DnnSuperResImpl_create()
    sr.readModel(model); sr.setModel("edsr", 2)
    big = sr.upsample(art)
    cv2.imwrite(raw2, big)
    print("EDSR で 2 倍: %.0f 秒" % (time.time() - t))
elif os.path.exists(raw2):
    big = cv2.imread(raw2, cv2.IMREAD_COLOR)
    print("前に作った 2 倍の版を使う:", raw2)
else:
    big = cv2.resize(art, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
    print("モデルがないので Lanczos で 2 倍（EDSR より少しぼける）")
save(feather(flatten(big), 32), "art.webp", 82)
