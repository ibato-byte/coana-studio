"""「できること」（/services/）の料金表の見出し（DESIGN など）を SVG の輪郭にする。

支給の画像（source.png、1774×887）では字の高さが 27px しかなく、なぞると線が波打つ。トップの「WHAT WE DO」の列の見出しと同じ書体で、
太さが画像の字にいちばん近い Figtree 700（SIL OFL。輪郭にして使ってよい）を、画像の字とほぼ同じ高さ・幅で置く。
字の間は3つとも同じ値（いちばん長い SYSTEM DEVELOPMENT が、画像とほぼ同じ幅 456 になる値）。サイトでは書体そのものは読み込まない。

使い方: python3 -I tools/menu-price/make_heads.py <figtree-latin-700-normal.woff2（npm の @fontsource/figtree）> public/images/menu-price
要るもの: pip install fonttools brotli
"""
import sys

from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1]); gs = font.getGlyphSet(); cmap = font.getBestCmap()
CAP, TOP, H, LONGEST = 26, 3, 32, 456          # 大文字の高さ・上の余白・箱の高さ・いちばん長い見出しの幅（元の画像の px）
S = CAP / font["OS/2"].sCapHeight


def box(g): b = BoundsPen(gs); gs[g].draw(b); return b.bounds
def width(gl): return (sum(gs[g].width for g in gl[:-1]) + box(gl[-1])[2] - box(gl[0])[0]) * S


HEADS = {"design": "DESIGN", "sns": "SNS MANAGEMENT", "system": "SYSTEM DEVELOPMENT"}
names = {k: [cmap[ord(c)] for c in t] for k, t in HEADS.items()}
TRACK = (LONGEST - width(names["system"])) / (len(names["system"]) - 1)
print("字の間 %.2f" % TRACK)
for k, gl in names.items():
    w = round(width(gl) + TRACK * (len(gl) - 1) + .49); x = -box(gl[0])[0] * S
    pen = SVGPathPen(gs, ntos=lambda v: ("%.2f" % v).rstrip("0").rstrip("."))
    for g in gl:
        gs[g].draw(TransformPen(pen, Transform(S, 0, 0, -S, x, TOP + CAP))); x += gs[g].width * S + TRACK
    open("%s/%s.svg" % (sys.argv[2], k), "w", encoding="utf-8").write(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d"><title>%s</title><path fill="#0a0a0a" d="%s"/></svg>\n' % (w, H, w, H, HEADS[k], pen.getCommands()))
    print(HEADS[k], w)
