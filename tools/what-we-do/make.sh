#!/bin/sh
# トップ「WHAT WE DO」の文字（SVG）と絵（webp）を、source.png から作り直す。
# 要るもの: pip install potracer opencv-contrib-python numpy pillow ／ EDSR_x2.pb（tools/hero/README.md。なければ Lanczos）
#            npm i @fontsource/figtree（files/figtree-latin-900-normal.woff2 を FIGTREE に渡す）・pip install fonttools brotli
# 使い方: FIGTREE=<woff2> sh tools/what-we-do/make.sh [EDSR_x2.pb]
set -e
cd "$(dirname "$0")/../.."
S=tools/what-we-do/source.png; O=public/images/what-we-do; mkdir -p $O
export BG=253,250,246
# 大見出し：支給の画像の字をそのままなぞる（角は角のまま）。箱の左端は字の左端の 1px 外（字にかかると W の角が欠ける。2026-12-29 に直した）
BOX=79,94,818,188 SPLIT=999 TITLE="WHAT WE DO" python3 -I tools/hero/fit_title.py $S $O/title.svg
# 列の見出し：小さくてなぞると波打つので、同じ形の書体（Figtree 900）から輪郭にする
python3 -I tools/what-we-do/make_heads.py "$FIGTREE" $O public/images/home-works
python3 -I tools/what-we-do/make_art.py $S tools/what-we-do/_flat "$@"
for n in design sns system; do mv tools/what-we-do/_flat/$n.webp tools/what-we-do/flat-$n.webp; done; rmdir tools/what-we-do/_flat
# 動かせる部品に分ける
python3 -I tools/what-we-do/make_layers.py
