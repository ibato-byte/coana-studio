# 「できること」（/services/）のヒーローの画像を作り直す手順

オーナー支給の1枚の画像（`source.png`、2172×724。2026-12-31）を、トップのヒーロー（`tools/hero/`）と同じように2つに分けて置いている。

| 部品 | ファイル | 元の画像の範囲 | 作る道具 |
| --- | --- | --- | --- |
| 文字（MENU & PRICE／サービス・料金メニュー） | `public/images/hero-services/title.svg` | x 65〜1197、y 226〜498 | `make_title.py` |
| 右の絵（チェックリスト・電卓・ノートPC・台） | `public/images/hero-services/art.webp`（1984×1448）・`art-992.webp`（992×724） | x 1180〜2172、y 0〜724 | `make_art.py` |

```
pip install numpy scipy scikit-image pillow fonttools brotli "opencv-contrib-python-headless==4.10.0.84"
npm i --prefix /tmp/qa-fonts @fontsource/noto-sans-jp
python3 -I tools/hero-services/make_title.py /tmp/qa-fonts/node_modules/@fontsource/noto-sans-jp/files public/images/hero-services/title.svg
python3 -I tools/hero-services/make_art.py tools/hero-services/source.png public/images/hero-services /tmp/hs-work EDSR_x2.pb
```

- OpenCV 5 は `EDSR_x2.pb`（TensorFlow の形式）を読めないので 4.10 を使う。拡大は 5 分ほど（裏で動かす）。
- 範囲を変えたら、`src/style.css` の `.hero-svc` の %（＝範囲 ÷ 2172×724）と `build.mjs` の `SVC_HERO`・`<img>` の width／height も直す。
