"""トップ「WORKS」の写真を、オーナー支給の画像（source.png、1534×881）から切り出して webp にする。

・枠の角の丸みは CSS（.wk-ph の border-radius）で付ける。切り出しの四隅には元の地の色が少し残るが、CSS の丸みのほうが大きいので見えない
・高精細の画面でぼけないよう 2 倍に拡大する（EDSR。モデルを渡さなければ Lanczos）

使い方: python3 -I tools/works/make_photos.py tools/works/source.png public/images/home-works [EDSR_x2.pb]
"""
import os
import sys

import cv2
from PIL import Image

src, outdir = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else ""
os.makedirs(outdir, exist_ok=True)
XS = [(56, 505), (544, 990), (1028, 1478)]
YS = [(46, 243), (318, 500), (581, 751)]
KEYS = [["npo-site", "ad-lp", "anime-site"], ["sns-1", "sns-2", "sns-3"], ["crm", "automation", "ai-chat"]]
img = cv2.imread(src, cv2.IMREAD_COLOR)
assert img is not None and img.shape[:2] == (881, 1534), "元画像は 1534×881"
sr = None
if model:
    sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel(model); sr.setModel("edsr", 2)
for r, (y0, y1) in enumerate(YS):
    for c, (x0, x1) in enumerate(XS):
        if KEYS[r][c] in ("sns-1", "sns-2"):  # 別の写真に差し替え済み（make_sns.py）。上書きしない
            continue
        a = img[y0:y1, x0:x1]
        b = sr.upsample(a) if sr is not None else cv2.resize(a, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
        p = os.path.join(outdir, KEYS[r][c] + ".webp")
        Image.fromarray(cv2.cvtColor(b, cv2.COLOR_BGR2RGB)).save(p, "WEBP", quality=84, method=6)
        print(p, b.shape[1], b.shape[0], os.path.getsize(p) // 1024, "KB")
