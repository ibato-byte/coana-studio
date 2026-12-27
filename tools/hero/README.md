# ヒーローの画像を作り直す手順

トップのヒーローは、オーナー支給の1枚の画像（`source.png`、1672×941。2026-12-28）を、次の2つに分けて置いている。

| 部品 | ファイル | 元の画像の範囲 | 作る道具 |
| --- | --- | --- | --- |
| 文字（COANA STUDIO／想いを、伝わるデザインに。） | `public/images/hero/title.svg` | x 40〜804、y 224〜672 | `fit_title.py` |
| 右の絵（ノートPC・スマホ・ポスター・台） | `public/images/hero/art.webp`（1824×1882）・`art-912.webp`（912×941） | x 760〜1672、y 0〜941 | `make_art.py` |

分けた理由：文字は大きい画面・高精細の画面でもぼけないように輪郭の線にした／スマホでは「文字 → ボタン → 絵」と縦に積める（1枚のままだと文字が小さすぎる）。
PC とタブレットでは、`.hero-stage`（元の画像と同じ縦横比の箱）の中に、元の画像と同じ位置（%）で置くので、見た目は元の画像と同じ構図になる。

## 画像を差し替えるとき

```
pip install potracer opencv-python numpy pillow
python3 -I tools/hero/fit_title.py tools/hero/source.png public/images/hero/title.svg
python3 -I tools/hero/make_art.py  tools/hero/source.png public/images/hero [EDSR_x2.pb]
rm -r public/images/hero/_work        # 途中の PNG は入れない
```

- `EDSR_x2.pb`（2倍に拡大するモデル）は https://github.com/Saafke/EDSR_Tensorflow の `models/EDSR_x2.pb`。渡さないと Lanczos で拡大する（少しぼける）。EDSR は 2 コアで 7 分ほどかかる。
- 新しい画像の構図（文字と絵の範囲・地の色）が変わるなら、次も合わせて直す。
  - `fit_title.py`・`make_art.py` の範囲（`X0, Y0, X1, Y1`）と地の色（`BG`）
  - `src/style.css` の `.hero-title`・`.hero-art`・`.hero-cta` の %（＝範囲 ÷ 1672×941）と `--lemon`（絵のふちの色。`make_art.py` が出す「ふちの色」と同じにする）
  - `build.mjs` の `HERO` と `<img>` の width／height、`theme-color`
  - `tools/audit.mjs` のヒーローの節（字のある範囲・絵のある範囲・地の色）
- 作り直したら `npm run build` → `npm run qa`、PC（1440・1920）とスマホ（390）のスクリーンショットで、絵のまわりに四角い継ぎ目が出ていないかを見る。
