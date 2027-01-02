"""「サービス・料金」（/services/）のサービス一覧の英字の見出し（SERVICE MENU・DESIGN など）を SVG の輪郭にする。

支給の画像（source.png、1774×887）と同じ字形で、太さ（インクの量）がいちばん近い Figtree 800（SIL OFL。輪郭にして使ってよい）を、画像の字と同じ高さ・幅で置く。
字の間は、画像の字の幅（SERVICE MENU 426・SYSTEM DEVELOPMENT 470）に合う値。列の見出し3つは同じ値。サイトでは書体そのものは読み込まない。

使い方: python3 -I tools/service-menu/make_heads.py <figtree-latin-800-normal.woff2（npm の @fontsource/figtree）> public/images/service-menu
要るもの: pip install fonttools brotli
"""
import os
import sys

from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1]); gs = font.getGlyphSet(); cmap = font.getBestCmap()
# (ファイル名, 文, 大文字の高さ, 箱の高さ, 字の間を合わせる相手の文と幅)
HEADS = [("title", "SERVICE MENU", 39, 45, ("SERVICE MENU", 426)), ("design", "DESIGN", 28, 34, ("SYSTEM DEVELOPMENT", 470)),
         ("sns", "SNS MANAGEMENT", 28, 34, ("SYSTEM DEVELOPMENT", 470)), ("system", "SYSTEM DEVELOPMENT", 28, 34, ("SYSTEM DEVELOPMENT", 470))]
TOP = 3


def box(g): b = BoundsPen(gs); gs[g].draw(b); return b.bounds
def width(gl, s): return (sum(gs[g].width for g in gl[:-1]) + box(gl[-1])[2] - box(gl[0])[0]) * s


os.makedirs(sys.argv[2], exist_ok=True)
for k, text, cap, h, (ref, rw) in HEADS:
    s = cap / font["OS/2"].sCapHeight
    rg = [cmap[ord(c)] for c in ref]; track = (rw - width(rg, s)) / (len(rg) - 1)
    gl = [cmap[ord(c)] for c in text]; w = round(width(gl, s) + track * (len(gl) - 1) + .49); x = -box(gl[0])[0] * s
    pen = SVGPathPen(gs, ntos=lambda v: ("%.2f" % v).rstrip("0").rstrip("."))
    for g in gl:
        gs[g].draw(TransformPen(pen, Transform(s, 0, 0, -s, x, TOP + cap))); x += gs[g].width * s + track
    open(os.path.join(sys.argv[2], k + ".svg"), "w", encoding="utf-8").write(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d"><title>%s</title><path fill="#0a0a0a" d="%s"/></svg>\n' % (w, h, w, h, text, pen.getCommands()))
    print(text, "幅", w, "字の間 %.2f" % track)
