"""トップ「WHAT WE DO」の列の見出し（DESIGN など）を SVG の輪郭にする。

支給の画像では字の高さが 26px しかなく、なぞると線が波打つ。形がほぼ同じ Figtree 900（SIL OFL。輪郭にして使ってよい）を、
画像の字とほぼ同じ高さ・幅になる大きさと字の間で置く（3つとも同じ値）。サイトでは書体そのものは読み込まない。

「WORKS」の大見出しも同じ書体で作る（大文字の高さ・字の太さを、なぞった「WHAT WE DO」とそろえる。箱の高さは title.svg と同じ 94）。

使い方: python3 -I make_heads.py <figtree-latin-900-normal.woff2（npm の @fontsource/figtree）> <列の見出しの出力フォルダ> <WORKS の出力フォルダ>
"""
import sys
from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1]); gs = font.getGlyphSet(); cmap = font.getBestCmap()
CAP = 24.7; TRACK = -1.8; TOP = 3; H = 32    # 列の見出し：大文字の高さ・字の間・上の余白・箱の高さ（元の画像の px）
CAP2 = 89.0; TRACK2 = -4.0; TOP2 = 2.0; H2 = 94   # 大見出し：title.svg の「WHAT WE DO」と同じ


def draw(path, text, w, cap, track, top, h):
    s = cap / font["OS/2"].sCapHeight
    gl = [cmap[ord(c)] for c in text]
    def bounds(g):
        b = BoundsPen(gs); gs[g].draw(b); return b.bounds
    l = bounds(gl[0])[0]
    right = (sum(gs[g].width for g in gl[:-1]) + bounds(gl[-1])[2] - l) * s + track * (len(gl) - 1)
    if w is None: w = int(right) + 1
    assert right <= w, (text, right)
    x = -l * s; pen = SVGPathPen(gs, ntos=lambda v: ("%.2f" % v).rstrip("0").rstrip("."))
    for g in gl:
        gs[g].draw(TransformPen(pen, Transform(s, 0, 0, -s, x, top + cap)))
        x += gs[g].width * s + track
    open(path, "w", encoding="utf-8").write(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d"><title>%s</title><path fill="#0a0a0a" d="%s"/></svg>\n' % (w, h, w, h, text, pen.getCommands()))
    print(text, "字の幅 %.1f／箱 %d×%d" % (right, w, h))


for name, text, w in (("design", "DESIGN", 140), ("sns", "SNS MANAGEMENT", 326), ("system", "SYSTEM DEVELOPMENT", 382)):   # w＝箱の幅（build.mjs の WWD_W と同じ）
    draw("%s/%s.svg" % (sys.argv[2], name), text, w, CAP, TRACK, TOP, H)
draw("%s/title.svg" % sys.argv[3], "WORKS", None, CAP2, TRACK2, TOP2, H2)
draw("%s/project-flow.svg" % sys.argv[2], "PROJECT FLOW", None, CAP2, TRACK2, TOP2, H2)   # トップ「進め方」の大見出し（2026-12-30）
