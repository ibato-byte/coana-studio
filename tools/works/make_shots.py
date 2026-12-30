"""「つくったもの」の画面写真を、サイト用の大きさの webp と共有画像（OG）にする。
使い方: python3 tools/works/make_shots.py <撮った PNG のフォルダ> [名前 …]
  PNG の名前＝できる webp の名前（crm.png → crm.webp・crm-800.webp・og/crm.jpg）。フォルダに無い物は飛ばす。
撮り方は tools/works/README.md。サービスごとの共有画像は、このあと `npm run og` で作る。
"""
import pathlib, sys
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[2]
WORKS, OG, CREAM = ROOT / "public/images/works", ROOT / "public/images/og", (255, 251, 234)
# 名前: (できあがりの大きさ, 小さい版の幅, 共有画像の名前)
SHOTS = {
    "npo-pc": ((1600, 1000), 800, "npo-site"), "npo-sp": ((600, 1298), 400, None),
    "kicho-pc": ((1600, 1000), 800, "smart-keiri-lp"), "kicho-sp": ((600, 1298), 400, None),
    "usagi-pc": ((1600, 1000), 800, "usagi-site"), "usagi-sp": ((600, 1298), 400, None),
    "learn-pc": ((1600, 1000), 800, "usagi-farm"), "learn-sp": ((600, 1298), 400, None),
    "hay-dash-pc": ((1600, 1000), 800, "hay-dash"), "hay-dash-poster": ((720, 1280), 400, None),
    "crm": ((1600, 1000), 800, "crm"), "hub": ((1600, 1000), 800, "hub"), "chat": ((760, 1100), 400, "chat"),
    "usagi-video-1": ((720, 1280), 400, "usagi-video"), "usagi-video-2": ((720, 1280), 400, None),
    "usagi-video-sheet": ((1600, 1000), 800, None),
}


def fit(im, w, h):
    """比率のわずかな違い（1% まで）だけ、下を切って合わせる。それ以上ちがえば止める"""
    r = (im.width / im.height) / (w / h)
    if abs(r - 1) > .012: sys.exit(f"縦横の比がちがう {im.size} → {w}x{h}")
    if im.width < w: sys.exit(f"撮った画像が小さい {im.size} → {w}x{h}（2倍の細かさで撮る）")
    im = im.crop((0, 0, im.width, min(im.height, round(im.width * h / w))))
    return im.resize((w, h), Image.LANCZOS)


def og(im, out):
    if im.width > im.height:
        x = im.resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS).crop((0, 0, 1200, 630))
    else:
        x = Image.new("RGB", (1200, 630), CREAM); t = im.resize((round(im.width * 570 / im.height), 570), Image.LANCZOS); x.paste(t, ((1200 - t.width) // 2, 30))
    x.save(out, quality=86)


src = pathlib.Path(sys.argv[1]); only = sys.argv[2:]
for name, ((w, h), sw, share) in SHOTS.items():
    f = src / f"{name}.png"
    if (only and name not in only) or not f.exists(): continue
    im = fit(Image.open(f).convert("RGB"), w, h)
    im.save(WORKS / f"{name}.webp", quality=84, method=6)
    im.resize((sw, round(h * sw / w)), Image.LANCZOS).save(WORKS / f"{name}-{sw}.webp", quality=82, method=6)
    if share: og(im, OG / f"{share}.jpg")
    print(name, (WORKS / f"{name}.webp").stat().st_size // 1024, "KB")
