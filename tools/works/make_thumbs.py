"""トップ「WORKS」のサムネイルのうち、サイトの画面写真をそのまま使えない4枚を作る。
（NPOサイトの npo-site.webp は 2026-12-30 に公開中の画面を撮ったもの＝1284×802。ほかの4枚は public/images/works/ の実際の画面をそのまま使う）

・SNS運用の3枚：オーナー支給のリールの画面（reel-*.png。2本並び、約 484×375）。ふちの白い線を切り、2 倍に拡大（EDSR。なければ Lanczos）
・AIチャット：実際の画面（chat.webp、760×1100 の縦長）を、16:10 の地の中央に上から見せる

使い方: python3 -I tools/works/make_thumbs.py [EDSR_x2.pb]   （リポジトリのルートで）
"""
import sys

import cv2
from PIL import Image

OUT = "public/images/home-works/"
sr = None
if len(sys.argv) > 1:
    sr = cv2.dnn_superres.DnnSuperResImpl_create(); sr.readModel(sys.argv[1]); sr.setModel("edsr", 2)
for n in ("reel-horror-vr", "reel-vr", "reel-haken"):
    im = cv2.imread(f"tools/works/{n}.png", cv2.IMREAD_COLOR)[3:373, 4:479]
    b = sr.upsample(im) if sr is not None else cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4)
    Image.fromarray(cv2.cvtColor(b, cv2.COLOR_BGR2RGB)).save(OUT + n + ".webp", "WEBP", quality=86, method=6)
    print(n, b.shape[1], b.shape[0])
chat = Image.open("public/images/works/chat.webp").convert("RGB")
W, H, w = 1200, 750, 700
c = Image.new("RGB", (W, H), "#d9e6ee")
chat = chat.resize((w, round(chat.height * w / chat.width)), Image.LANCZOS)
top = 40
c.paste(chat.crop((0, 0, w, H - top)), ((W - w) // 2, top))
c.save(OUT + "ai-chat.webp", "WEBP", quality=88, method=6)
