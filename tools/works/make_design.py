"""「つくったもの」の制作例（ロゴ・パッケージ・チラシ）の画像を、サイト用の webp と共有画像にする。
使い方: python3 tools/works/make_design.py <もとの PNG のフォルダ>
もとの絵は、ランサーズ・クラウドワークス・ココナラの作品と同じ物（「ひばり台商店街」のシリーズ）。立体の絵は Blender で描く。
"""
import pathlib, sys
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[2]
WORKS, OG = ROOT / "public/images/works", ROOT / "public/images/og"
S = pathlib.Path(sys.argv[1])


def crop(im, w, h, cy=.5):
    """横幅いっぱいで、縦を cy の位置で切る"""
    hh = round(im.width * h / w)
    if hh > im.height: ww = round(im.height * w / h); x = (im.width - ww) // 2; return im.crop((x, 0, x + ww, im.height)).resize((w, h), Image.LANCZOS)
    y = round((im.height - hh) * cy); return im.crop((0, y, im.width, y + hh)).resize((w, h), Image.LANCZOS)


def save(im, name, q=86):
    im.save(WORKS / f"{name}.webp", quality=q, method=6)
    im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS).save(WORKS / f"{name}-800.webp", quality=84, method=6)
    print(name, im.size, (WORKS / f"{name}.webp").stat().st_size // 1024, "KB")


# 名前: (もとの PNG, 大きさ, 縦の位置, 共有画像の名前)
for name, (src, (w, h), cy, share) in {
    "mawari-sign": ("W16_sign", (1600, 1000), .5, "mawarimichi"), "nori-three": ("F_nori", (1600, 1000), .48, "onigiri-nori"), "soroban-stand": ("W16_fly", (1600, 1000), .5, "soroban-flyer"),
    "mawari-logo": ("X_logo", (1600, 1200), .5, None), "mawari-site": ("F_lp", (1600, 1200), .6, None), "mawari-cards": ("F_cards", (1600, 1000), .5, None), "mawari-page": ("X_site", (1400, 2000), .5, None),
    "nori-fold": ("X_fold", (1600, 992), .5, None), "nori-shelf": ("F_nori2", (1600, 992), .5, None), "soroban-flyer": ("C0c", (1000, 1414), .5, None),
}.items():
    f = S / f"{src}.png"
    if not f.exists(): print("まだない:", f); continue
    im = crop(Image.open(f).convert("RGB"), w, h, cy); save(im, name)
    if share: crop(im, 1200, 630, .5).save(OG / f"{share}.jpg", quality=88)
