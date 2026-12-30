"""トップのキャッチコピー「つくる。／届ける。／可能性を広げる。」を、Noto Sans JP 900（SIL OFL）の輪郭から SVG にする。

支給の画像（source.png、1774×887）の字をなぞると角が丸くなるので、同じ形の書体から作り、1字ずつ画像の字の位置に置く。
使い方: python3 -I tools/catch/make_title.py <@fontsource/noto-sans-jp/files のフォルダ> 出力.svg
要るもの: pip install fonttools brotli ／ npm i @fontsource/noto-sans-jp
"""
import glob
import os
import sys

from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

files, out = sys.argv[1], sys.argv[2]
# 画像の中の字の範囲は x 58〜744、y 246〜619（build.mjs・style.css の % はこの数字から）。下の数字はその左上からの px
W, H = 686, 373
LINES = [  # 行の上端・下端、字ごとの左端・右端（画像で測った値）
    (2, 100.5, [("つ", 5, 101.5), ("く", 114, 179.5), ("る", 190.5, 279), ("。", 288, 326.5)]),
    (142.5, 237.5, [("届", 2, 98.5), ("け", 111, 203), ("る", 205.5, 291.5), ("。", 299, 336)]),
    (277, 371.5, [("可", 4, 95), ("能", 99.5, 194), ("性", 196.5, 292), ("を", 295, 376), ("広", 378.5, 473.5), ("げ", 477.5, 569), ("る", 565, 645), ("。", 649.5, 684)]),
]
font = {}
for f in sorted(glob.glob(os.path.join(files, "noto-sans-jp-*-900-normal.woff2"))):
    t = TTFont(f)
    for c in t.getBestCmap():
        font.setdefault(c, t)
paths = []
for y0, y1, chars in LINES:
    g = []
    for ch, x0, x1 in chars:
        t = font[ord(ch)]; s = t.getGlyphSet(); n = t.getBestCmap()[ord(ch)]
        b = BoundsPen(s); s[n].draw(b); g.append((s, n, b.bounds, x0, x1))
    k = (y1 - y0) / (max(b[3] for _, _, b, _, _ in g) - min(b[1] for _, _, b, _, _ in g))  # 行の高さで倍率を決める
    base = y0 + k * max(b[3] for _, _, b, _, _ in g)
    print("".join(c[0] for c in chars), "字の大きさ %.1fpx" % (k * 1000), "幅のずれ", [round(k * (b[2] - b[0]) - (x1 - x0), 1) for _, _, b, x0, x1 in g])
    for s, n, b, x0, x1 in g:
        p = SVGPathPen(s, lambda z: ("%.2f" % z).rstrip("0").rstrip("."))
        s[n].draw(TransformPen(p, Transform(k, 0, 0, -k, (x0 + x1) / 2 - k * (b[0] + b[2]) / 2, base)))
        paths.append(p.getCommands())
open(out, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"><path fill="#0a0a0a" d="{"".join(paths)}"/></svg>')
