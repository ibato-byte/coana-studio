"""トップ「WORKS」の丸いサムネイル9枚を、オーナー支給の画像（source.png、1672×941）から切り出して webp にする。

・丸の中心と半径は、支給の画像の丸のふちを測った値。丸の内側だけを正方形に切り、丸くするのは CSS（.wk-ph の border-radius:50%）
・四隅（丸の外）には元の地の色が入るので、ふちの色を外へのばして塗る（縮めたときに、ふちに地の色がにじまない）
・高精細の画面でぼけないよう 2 倍に拡大する（EDSR。モデルを渡さなければ Lanczos）
・sns-1（派遣会社）・sns-2（TikTok・YouTube）は、支給の画像ではスマホの画面の中の顔が崩れているので、
  同じ位置・大きさのスマホに、元の写真の画面（phone-1.webp・phone-2.webp＝make_sns.py で組み立てたもの）をはめ直す

使い方: python3 -I tools/works/make_circles.py tools/works public/images/home-works [EDSR_x2.pb]
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw

tools, outdir = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else ""
img = cv2.imread(os.path.join(tools, "source.png"), cv2.IMREAD_COLOR)
assert img is not None and img.shape[:2] == (941, 1672), "元画像は 1672×941"
R = 142  # 丸は横 287〜290・縦 292〜294。いちばん小さい半径より少し内側
CIRCLES = {
    "npo-site": (204, 207), "ad-lp": (521, 207), "anime-site": (837, 206), "sns-1": (1152, 206), "sns-2": (1472, 206),
    "sns-3": (351, 651), "crm": (672, 651), "automation": (994, 652), "ai-chat": (1318, 653),
}
PHONES = {"sns-1": ("phone-1.webp", (1024.5, 147, 1279.5, 280)), "sns-2": ("phone-2.webp", (1343, 146, 1602, 280))}  # スマホの外枠（支給の画像の座標）
sr = None
if model:
    sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel(model); sr.setModel("edsr", 2)


def phone(im, box, path):
    """支給の画像のスマホの上に、同じ大きさのスマホを描き直す（3倍で描いて縮める）"""
    S = 3
    big = im.resize((im.width * S, im.height * S), Image.BICUBIC)
    x0, y0, x1, y1 = [round(v * S) for v in box]
    w, h, r = x1 - x0, y1 - y0, 35 * S

    def put(src, inset):
        i = inset * S
        m = Image.new("L", (w - 2 * i, h - 2 * i), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, m.width - 1, m.height - 1), r - i, fill=255)
        big.paste(src if isinstance(src, tuple) else src.resize(m.size, Image.LANCZOS), (x0 + i, y0 + i), m)

    put((150, 153, 160), 0)
    put((18, 19, 22), 2)
    old = Image.open(path).convert("RGB")
    # make_sns.py の画面（139,34〜759,330）。左右は縦横比を合わせるために少し切る
    sw, sh = w / S - 18, h / S - 18
    cw = 296 * sw / sh
    put(old.crop((round(449 - cw / 2), 34, round(449 + cw / 2), 330)), 9)
    cy = (y0 + y1) // 2
    ImageDraw.Draw(big).rounded_rectangle((x0 + 3 * S, cy - 43 * S, x0 + 19 * S, cy + 43 * S), 8 * S, fill=(18, 19, 22))
    return big.resize(im.size, Image.LANCZOS)


for key, (cx, cy) in CIRCLES.items():
    a = img[cy - R:cy + R, cx - R:cx + R]
    b = sr.upsample(a) if sr is not None else cv2.resize(a, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
    n = b.shape[0]
    im = Image.fromarray(cv2.cvtColor(b, cv2.COLOR_BGR2RGB))
    if key in PHONES:
        f, (x0, y0, x1, y1) = PHONES[key]
        im = phone(im, [(x0 - cx + R) * 2, (y0 - cy + R) * 2, (x1 - cx + R) * 2, (y1 - cy + R) * 2], os.path.join(tools, f))
    # 丸の外を、ふちの色でのばす
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    c = (n - 1) / 2
    d = np.hypot(xx - c, yy - c)
    k = np.minimum(1, (n / 2 - 3) / np.maximum(d, 1e-6))
    out = cv2.remap(np.array(im), c + (xx - c) * k, c + (yy - c) * k, cv2.INTER_LINEAR)
    p = os.path.join(outdir, key + ".webp")
    Image.fromarray(out).save(p, "WEBP", quality=86, method=6)
    print(p, n, os.path.getsize(p) // 1024, "KB")
