"""「WORKS」のSNS運用のサムネイル（sns-1＝派遣会社、sns-2＝TikTok・YouTube）を、写真から組み立てる。

ぼかした写真の上に、横向きのスマホ（同じ写真の再生画面）と再生ボタンを置く。写真の人には手を加えない（切り取りだけ）。
2026-12-30〜：出力は tools/works/phone-1.webp・phone-2.webp に置き、make_circles.py がスマホの画面だけを使う（サイトには丸いサムネイルを載せる）。
使い方: python3 -I tools/works/make_sns.py 写真 x0 y0 x1 y1 出力.webp 背景x0 y0 x1 y1
　x0〜y1 は使う範囲（スマホの画面は 620:296）。社名・ロゴが入らない範囲を選ぶ。背景の範囲は、ぼかして敷く明るい所（窓・壁）。
"""
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

src, x0, y0, x1, y1, out = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6]
S = 3  # 3倍で描いて縮める（角と線をなめらかに）
W, H = 898, 364
PW, PH, B, R = 640, 316, 10, 42
photo = Image.open(src).convert("RGB")
shot = photo.crop((x0, y0, x1, y1))
back = photo.crop(tuple(map(int, sys.argv[7:11])))


def cover(im, w, h):
    k = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    l, t = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((l, t, l + w, t + h))


def mask(w, h, r):
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255)
    return m


bg = cover(back, W, H).filter(ImageFilter.GaussianBlur(17))
bg = ImageEnhance.Brightness(bg).enhance(1.06).resize((W * S, H * S), Image.BICUBIC)
px, py = (W - PW) // 2 * S, (H - PH) // 2 * S
# 影
sh = Image.new("L", bg.size, 0)
sh.paste(mask(PW * S, PH * S, R * S), (px, py + 8 * S))
bg.paste((20, 24, 32), (0, 0), sh.filter(ImageFilter.GaussianBlur(13 * S)).point(lambda v: v * 0.42))
# ふち（外の金属の線 → 黒い枠 → 画面）
for inset, col in ((0, (150, 153, 160)), (2, (18, 19, 22))):
    w, h = (PW - inset * 2) * S, (PH - inset * 2) * S
    bg.paste(col, (px + inset * S, py + inset * S), mask(w, h, (R - inset) * S))
sw, shh = (PW - B * 2) * S, (PH - B * 2) * S
bg.paste(cover(shot, sw, shh), (px + B * S, py + B * S), mask(sw, shh, (R - B) * S))
# 切り欠き（左）
d = ImageDraw.Draw(bg)
cy = H * S // 2
d.rounded_rectangle((px + (B - 6) * S, cy - 54 * S, px + (B + 15) * S, cy + 54 * S), 11 * S, fill=(18, 19, 22))
# 再生ボタン（ほかの写真と同じ、白い輪と半透明の黒）
cx, r = W * S // 2, 33 * S
ov = Image.new("RGBA", bg.size, (0, 0, 0, 0))
o = ImageDraw.Draw(ov)
o.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(20, 20, 24, 150), outline=(255, 255, 255, 255), width=3 * S)
o.polygon([(cx - 9 * S, cy - 15 * S), (cx - 9 * S, cy + 15 * S), (cx + 17 * S, cy)], fill=(255, 255, 255, 255))
bg = Image.alpha_composite(bg.convert("RGBA"), ov).convert("RGB")
bg.resize((W, H), Image.LANCZOS).save(out, "WEBP", quality=88, method=6)
print(out, W, H)
