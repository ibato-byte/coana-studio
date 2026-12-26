# CLAUDE.md ─ COANA STUDIO（studio.coana.co.jp）

COANA TOKYO合同会社のデザイン・コンテンツ制作ブランド「COANA STUDIO」のサイト。コーポレートサイト（coana.co.jp、リポジトリ ibato-byte/coana-website）から 2026-12-26 に分けた。**作業の前に docs/HANDOFF.md を読むこと。**

## 役割分担（オーナー決定 2026-12-26）
- coana.co.jp ＝ 経理・バックオフィスの専門会社（経理代行・バックオフィス代行・クラウド会計導入・業務改善・IT化支援・創業支援）。「COANA」検索で一番上に出す本体。
- studio.coana.co.jp ＝ LP・Webサイト制作／業務システム開発・自動化／生成AIの業務組み込み／SNS運用代行／動画・アニメ制作／ゲーム・キャラクター制作と、そのポートフォリオ（2026-12-26 の2回目の決定で、システム開発と開発事例＝顧客管理・自動化の管理・AIチャットもこちらへ。コーポレートは経理・バックオフィス専門に）。
- コーポレートから STUDIO へのリンクはフッター1行と会社概要の1行だけ。STUDIO からコーポレートへは「運営：COANA TOKYO合同会社」。
- **デザイン（2026-12-26 3回目のオーナー指示「rovebeyond.com をモデルにしたオマージュに。いまは AI すぎる」）**：手本は https://www.rovebeyond.com/ 。①クリーム色の地（`--cream` #fffbea）に、太い表示書体 **Dela Gothic One** の大きな見出し（本文は Noto Sans JP。英字用・等幅・明朝は使わない）。②黄色はロゴの羽の色 **#fcbb38**（`--sun`）で、**面として使ってよい**（「できること」の章・メニュー・ボタン・札）。黄色の面は上を曲線で始める（`.sun::before` の clip-path）。黄色の上の文字は紺（4.5:1 以上）。黄色の文字は紺の上だけ（クリームの上に黄色の字を置かない）。③紺（`--ink-deep` #0d2338）はトップのヒーローと相談の帯。④**東京うさぎオフィスのキャラクターを主役にしない**（2026-12-26 4回目のオーナー指示「東京うさぎオフィスは1つの作品なので、メインにする必要はない」）。ヒーローは紺の舞台に黄色いランプと、作品の画面の札（`site.json` の `hero.tiles`。`.tile`）が浮かぶ形。キャラクターの絵はどの章にも置かない（作品の画面の中に写るのはよい）。⑤**作品は左右非対称に並べる**（トップの `.collage`：大きな見出しを右上に、5つの作品を大きさを変えて）。⑥「できること」は左に名前・説明・札・料金（PC では `position:sticky`）、右に作品の画面を2枚（2枚目は少し傾けて後ろに）。⑦角丸の枠（`.frame`）、丸いボタン、丸い札（`.pill`）。⑧ヘッダーは固定で、下の章の色（各章の `data-theme`：dark／light／sun）に合わせて文字とボタンの色が変わる。下へ送ると隠れ、上へ戻すと出る。行のナビは最上部だけ（送ると消え、丸い「メニュー」だけ残る）→ 黄色の全画面メニュー（丸く広がって開き、大きな行が順に立ち上がる）。⑨ロゴは COANA の印（C＋羽、`public/images/brand/mark.svg`。Google ドライブ「ロゴ（20261202）」のカラー版から印だけ取り出し、C は `currentColor`、羽は `var(--feather)`）＋「COANA STUDIO」。favicon・apple-touch-icon・OG 画像は `node tools/og/render.mjs` が作る（フォントを読める状態＝`LOCAL_FONTS` でビルドしてから）。
- **CSS・JS の URL の鍵は中身のハッシュ**（`build.mjs` の `VER`／`DVER`）。日付に戻さない（`_headers` で `/assets/*` を1年キャッシュしているため、同じ日の2回目の公開で古い CSS が当たり本番が崩れた）。公開後は必ず本番をブラウザで開いて見る。
- **動き（2026-12-26 4回目のオーナー指示「もっとアニメーションを作り込んで活用した方が、レベルの高いデザイン会社に見える」）**：`src/main.js` の「動き」の節。①見出しは1字ずつ立ち上がる（`.split`：JS が `.ch` に分け、画面に入ったら `.is-in`。読み上げは `aria-label` の元の文）。②ヒーローの札とランプはゆっくり浮き、PC ではマウスの位置で少し動く（`--mx`／`--my`）。黄色い丸い札は文字が回る。③作品のカードは画面に入ったら順に浮き上がり、PC ではマウスの方へ少し傾く（`.tilt`）。④ボタンは指の方へ少し寄る（`.mag`、PC だけ）。⑤「できること」の2枚目の画面はスクロールに合わせて少し起き上がる（`--p`）。⑥「もっと見る？」の黄色の面は左下から広がり、考え方の丸は弾んで出る。⑦相談の帯は黄色の輪が広がる。**決まり**：動かすのは transform と opacity だけ、スクロールを乗っ取らない、`prefers-reduced-motion` ではすべて止めて完成形を出す、JS が動かなくても 2.5 秒で全部見える（`forceShow`）、ページの長さを変えない。作品の枠は平らな角丸（`.frame`、ふち・影なし）。白いふちと影を付けるのは「できること」の画面だけ。
- **Awwwards に学んだ作り込み（2026-12-26 5回目のオーナー指示「Awwwards の Design Agencies の最高のサイトを全部インプットして 300 項目以上ブラッシュアップ。動きも作り込み、長ったるい AI っぽい文章は避け、文章は Sarashina で自然な日本語に」）**：直した項目の一覧と、参考にしたサイト・学んだことは docs/brushup.md。要点：読み込みの幕（タブで一度だけ）／固定ヘッダー（中央にナビ・右に「相談する」と丸いメニュー）／ヒーローの隅に拠点・日本時間・「下へ」／章の頭に罫線と［ ラベル ］と番号／マウスに付いてくる点と作品の上の「見る」／ページを移るときの暗転／FAQ の＋／作品ページの仕様の表／巨大なワードマークのフッター。
- **文章は Sarashina（https://sarashina.ai/ 、Google ログインは本人）で整える**：番号つきの一覧にして渡し、「意味・数字・固有名詞を変えない／元より長くしない／体言止め・「〜まで。」を使わない／「上限」「書き出し」を使わない」の条件を付ける。返ってきた文を JSON に反映し、`npm run build` の検査を通す。
- 書体の読み込みは Google Fonts（Dela Gothic One・Noto Sans JP 400/500/700）。作業環境から Google Fonts に届かないときは `LOCAL_FONTS=/tmp/qa-fonts/node_modules/@fontsource node build.mjs`（`npm i @fontsource/dela-gothic-one @fontsource/noto-sans-jp` を /tmp/qa-fonts に入れておく）で手元のフォントを使う。本番のビルドには付けない。
- 以前の決定（白地・黄色はしるしだけ・見出し明朝）は 2026-12-26 の3回目の指示で置き換えた。戻さない。

## つくり
- **さわれる見本（顧客管理・自動化の管理）**は `demo/`（Vite＋React。`demo/src/` の CrmDemo・HubDemo・demoParts・tour・demo.css はコーポレートの `src/works/` から移したもの）。`npm run build` が先に `public/assets/demo/demo.js`・`demo.css` を作り、作品ページ（`works.json` の `demo` が crm／hub のもの）だけが読み込む。見本の決まり（データは作りもの・通信しない・本物にある機能だけ・「流れを見る／さわってみる」・動きを減らす設定でも自動で始めるがすべる動きはしない）はコーポレートの CLAUDE.md の「開発事例」の節と同じ。見本の中の左上の印は作りものの印（`demo/src/logo.tsx`。実在のロゴは出さない）。
- サイト本体は依存パッケージなし。`node build.mjs` が `content/*.json` から `dist/` に全ページを書き出し、`tools/check.mjs` が検査する（`npm run build`）。手元で見るのは `npm run preview`（http://localhost:4173/）。
- 文言は `content/site.json`（共通）・`content/works.json`（作品）・`content/services.json`（サービス）。HTML に文言を直接書かない。
- 見た目は `src/style.css`、動きは `src/main.js`（メニュー・画面に入ったら浮かぶ・フォーム）。`public/` はそのまま配信（画像・favicon・OG画像・_headers・_redirects・robots.txt）。
- 本番は Cloudflare Pages（ビルド `npm run build`、出力 `dist`、Node 18 以上）。カスタムドメイン studio.coana.co.jp。
- お問い合わせフォームは、コーポレートと同じ Google Apps Script（info@ への通知・スプレッドシート記録）に送り、あわせて https://coana.co.jp/api/lead（顧客管理への受け口）にも送る。種別の頭に「【COANA STUDIO】」を付けて、どちらから来たか分かるようにする。

## 掲載の決まり（コーポレートと同じ）
- お客さまの社名・個人名は書かない（業種だけ）。東京うさぎオフィス・チモシーダッシュ・チモシー農園は名前を出してよい。
- 数字はサイトにすでにあるものだけ（NPOサイトの「サーバー費用 月4,500円 → 0円」など）。根拠のない数字を作らない。
- 実績に日付・人数・お客さまの社内事情を書かない。
- 「〜のご相談も。」「〜まで。」のような言い切らない文、「書き出し」「上限」「サーバーを借りない」は使わない（`tools/check.mjs` が止める）。正しくは「サーバー代がかからない」。
- 人物の顔のイラスト・絵文字・英字の飾りラベル・左端だけ色の線のカード・流れる帯は使わない。絵は実物の画面だけ。
- 料金は税別で、コーポレートの LP・Webサイト制作（LP 9.8万円〜・コーポレートサイト 19.8万円〜）と SNS運用代行（月10万円〜）と同じ値にそろえる。変えるときは両方を同時に直す。
- お問い合わせに返信の日数を書かない。電話番号・メールアドレスは載せない（LINE とフォームだけ）。

## 変えたら
1. `npm run build` が OK であること（`tools/check.mjs`：リンク・画像の alt と大きさ・h1・OG/テーマ色/アイコン・使わない言葉・明朝の名残）。
2. `node tools/serve.mjs` を立ち上げて `npm run qa`（`tools/responsive.mjs`＝全ページ × 12 の幅で横はみ出し・文字の切れ・12px 未満・壊れた画像・JS エラー／`tools/contrast.mjs`＝文字と背景のコントラスト AA）が NG なしであること。環境変数 `PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome`。
3. `google-chrome --headless=new --screenshot` などで PC（1440）とスマホ（390）を撮って目でも見る（ヒーローの札と見出しの重なり、見出しの改行、黄色の面の曲線、読み込みの幕が開くか）。
4. ヒーローの文言・ロゴ・色を変えたら `node tools/og/render.mjs` で OG 画像とアイコンを作り直す。
5. 作品を足したら `content/works.json` と `public/images/works/`、関係するサービスの `works` に slug を足す。
