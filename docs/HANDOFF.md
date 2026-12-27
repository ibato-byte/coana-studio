# 引き継ぎメモ（HANDOFF）

## 10回目（2026-12-27）作品ページを「さわれる・続けて見られる」に（ブランチ claude/works-polish-1227 → PR）
- オーナー「進めて」。STUDIO の最初のチャット（デザインを作った側）から作業。前の回で残りとされていた「STUDIO の作品ページ」を中心に 41 件（docs/polish-10.md）。
- 足したもの：画面写真を大きく見る（dialog）／前後の作品／作品一覧のしぼり込み／ページをまたぐ切り替え（View Transitions）／リンクの先読み／トップの作品の壁の札を押すと作品ページへ。決まりは CLAUDE.md の「作品まわりの操作」。
- 見つけたバグ：ページの切り替えの処理が、ほかの処理が受け取ったリンクまで移動させていた（直した。works-ui.mjs が見張る）。
- 検査：`tools/works-ui.mjs` を足して `npm run qa` に入れた。
- 両サイトの合計は、種類で約 570・か所で約 960（docs/polish-10.md の末尾）。**1,500 には届いていない。数を合わせるための変更は入れていない。**

## 8回目（2026-12-26 夜〜27）ヒーローを「作品の壁」に／合計1,500以上の作り込み（ブランチ claude/hero-and-polish-1226。**作業中・未公開**）
- この回は、コーポレート（coana-website）の作り込みをしているチャットから作業している（オーナー了承「このチャットで直してよい」）。全体の方針と数え方は coana-website の docs/HANDOFF.md の「2026-12-26（4回目）」と docs/polish-2026-12-26.md。**両サイトの合計で 1,500 以上。途中で止めず、最後に1回だけオーナーが確認（公開＝main へのマージはそのあと）。ベースのデザインは保つ（オーナー「元のデザインは気に入っている」）。**
- オーナー指摘①「ヒーローの浮いてる画像は、ポートフォリオだと見栄えも悪いし、実績が少なく見えるし、ヒーローのバランスが悪い」→ 作品の壁に（CLAUDE.md の④）。`hero.tiles` は `hero.wall` に変えた。`tools/audit.mjs` は、壁の枠で切れて見えない部分を重なりに数えないようにした。
- オーナー指摘②「東京うさぎオフィスばかり出てしまうことを避けたい」→ 壁の並び、`home_works` の順（NPO → チモシーダッシュ → スマート経理 → うさぎ公式サイト → 顧客管理）、`services.json` の web の作品の順（NPO・スマート経理・うさぎ）、`works.json` の並び（NPO・スマート経理・チモシーダッシュ・顧客管理・うさぎ公式サイト・自動化の管理・チモシー農園・AIチャット・SNS動画）を変えた。
- 共有画像（OG）は、作品の壁の構図に作り直した（`tools/og/og.html`）。
- 9回目（2026-12-27）：トップ「つくったもの」の中央の縦長の枠は、スマホの画面を上から見せる（横長の画面を切ると見出しの字が欠けた。`workCard` の `tall`）／作品ページの「結果」は、前の値を小さく・後の値を表示書体で大きく（`resultHtml`）／スタジオについてに、作品2つ（`site.about.works`）と進め方を足した／お問い合わせのページでは、下の相談の帯を出さない／固定ヘッダーの地は、紺・黄色の章でも透けない色／フォームの入力中の欄の名前は紺のまま（黄色の字にしない）／404 の題名は1行。
- 数：この回の合計は 52（docs/polish-8.md）。両サイトの合計と数え方は coana-website の docs/polish-2026-12-26.md（種類で 410・直した場所で 799。目標の 1,500 には届いていない）。
- 検査（9回目のあと）：build OK／audit NG なし（21 ページ × 23 画面）／orphans NG なし／fontswap 0 か所／responsive・contrast は最後にもう一度回す。
- **PR #1**（claude/hero-and-polish-1226 → main。プレビュー https://claude-hero-and-polish-1226.coana-studio.pages.dev ）。main 取り込み後に build・qa（responsive・contrast・audit・orphans・fontswap）すべて NG なし。
- 公開のあと：オーナーの了承を得て 2026-12-27 に PR #1 をマージ。本番（studio.coana.co.jp）で、ヒーロー（作品の壁）と「つくったもの」の先頭（NPO サイト）を確かめた。

最終更新：2026-12-26（3回目）

## 2026-12-27 AI っぽさを取り除く（オーナー指示「AIぽさを取り除く工夫を百以上」）
- 調べた特徴と直した一覧は docs/de-ai.md（STUDIO 72 件。コーポレートは 30 件で、あちらの docs/de-ai.md）。
- 主な変更：同じカード3枚（工夫・設計のポイント・プラン）→ 罫線の行と料金表／丸い札・見出しの上の札・飾りの番号をやめた／ヒーローの黄色はぼけた光 → 平らな円／ヘッダーのぼかしをやめた／時計・「下へ」・読み込みの数字をやめた／マウスに寄るボタン・傾くカードをやめた／決まり文句 20 か所。
- そのあとの組み直し（docs/brushup-2.md の D）：しくみ・仕様の箱を罫線に、料金の数字を表示書体で大きく、罫線を左から引く動き。
- 見張り：`tools/check.mjs`（HTML と CSS に戻ると build が止まる）。`tools/orphans.mjs` は飾りの番号（aria-hidden）を数えない。
- **オーナーの言葉（同日）「元のデザインは気に入ってるのでベースはこのままでいい」**：色・書体・ヒーローの構図・章の並びは変えない。直すのは細部だけ。
- 確かめたこと：check／responsive（21×14）／audit（21×23）／orphans／contrast／fontswap（0 か所）すべて NG なし。本番（studio.coana.co.jp）をオーナーの Chrome の新しいタブで確認。
- **残り**：オーナー依頼「Awwwards に学んで 1,500 以上のブラッシュアップ（両サイト）」は未着手に近い（この回で数えられるのは de-ai 102 件＋組み直し 16 件）。次の回で、ベースを変えずに続ける。

## 2026-12-26（5回目）Awwwards に学んで 300 項目以上のブラッシュアップ
- オーナー指示：Awwwards の Design Agencies を全部インプットしてから 300 項目以上ブラッシュアップ。動きも作り込む。長ったるい AI っぽい文章は避ける。文章は Sarashina で自然な日本語に。
- 参考にしたサイト・学んだこと・直した 310 項目は docs/brushup.md。
- Sarashina は Google ログインが要る（本人がログイン済み）。文章 83 文を 2 回に分けて渡し、変わった分（体言止め→「です」、「置き方」→「形」など）を反映した。
- 検査：build OK、responsive 21 ページ × 12 幅 NG なし、contrast NG なし、JS エラーなし。
- 次にやるなら：作品ごとの短い動画（ホバーで再生）、英語版。

## 2026-12-26（4回目）キャラクターを主役から外し、動きを作り込む
- オーナー指示「東京うさぎオフィスは1つの作品なので、メインにする必要はない」「もっとアニメーションを作り込んで活用した方が、レベルの高いデザイン会社に見える」「東京うさぎオフィス SNS動画の画像が、ゲームの画像になっている」「LP のスマホ表示の画像が全て見切れている」。
- ヒーローは作品の画面の札（6枚）が浮かぶ形に。キャラクターの絵は全部外した（`public/images/chars/` 削除）。動きは CLAUDE.md の「動き」の節のとおり。
- SNS動画の画像は renjill-auto の `dist/timothy1_thumb.jpg`・`timothy2_thumb.jpg`（東京うさぎオフィス名義の新シリーズ）を `public/images/works/usagi-video-1.webp`・`-2.webp` に。作品ページの縦長作品は2枚並べ（`.shots-tall`）。
- 作品ページのスマホの画面写真は切らずに全部見せる（`.shots` を `align-items:start`、`object-fit` なし。スマホでも隠さず 62% 幅で下に出す）。
- OG 画像も札の構図で作り直した。

## 2026-12-26（3回目）rovebeyond.com をモデルにしたデザインへ作り直し
- オーナー指示「COANA STUDIO は https://www.rovebeyond.com/ をモデルにしたオマージュデザインに。いまは AI すぎる」「Google ドライブのロゴなど必要な情報を使ってよい」「最終完成版に近いように、ファビコンなど細かい部分ももれなく作り込み、最終チェックも、全てのレスポンシブでも」。
- 変えたもの：`src/style.css` を全面に書き直し（クリーム地・Dela Gothic One・黄色の面・曲線・角丸の枠・丸いボタン）、`build.mjs` の部品（ヘッダー＋全画面メニュー・ヒーロー・作品の非対称な並び・考え方・できること（sticky）・進め方・相談の帯・フッター・各下層ページ）、`src/main.js`（全画面メニュー）。文言は `site.json` に `hero.title_mark`・`hero.sticker`・`works_more`・`manifesto`・`cta.title_mark` を追加。
- 素材：ロゴの印 `public/images/brand/mark.svg`（ドライブ「ロゴ（20261202）」のカラー SVG から）、キャラクター `public/images/chars/`（renjill-site の `img/char/` から mochi／yuzu／kuri の happy・open・puff）。favicon.svg・apple-touch-icon.png・icon-192/512.png・og-image.jpg は `tools/og/render.mjs` で作り直した。
- 検査：`npm run build` OK、`tools/responsive.mjs` 21 ページ × 12 幅 NG なし、`tools/contrast.mjs` NG なし（LINE のボタンは緑の字だと 2.2:1 なので、紺の字＋緑の丸＋緑の枠に）。メニューの開閉（フォーカス移動・Esc）を PC・スマホで確認。
- **本番が崩れた原因と対策（2026-12-26）**：CSS の URL の鍵が `?v=日付` だったため、同じ日の2回目の公開で `_headers` の immutable キャッシュに残った古い CSS が新しい HTML に当たり、ページが素の HTML のように見えた（オーナー指摘「明らかにおかしい低品質なサイト」）。鍵を中身のハッシュ（`VER`・`DVER`）に変えた。公開のたびに本番を実際のブラウザで開いて見ること。
- 画面に入ったら浮かぶ演出（`.rv`）はやめた（読み込み直後に作品が見えない時間ができる）。Rove に合わせて作品の枠は平らな角丸（白いふち・影なし）、本文 17px・リード 19px に。
- 残り：本番（Cloudflare Pages）で Google Fonts の Dela Gothic One が読めているかを公開後に目で確認。コーポレート側の2回目の整理（経理・バックオフィス専門）は coana-website の `claude/backoffice-focus`。

## 2026-12-26（2回目）システム開発と開発事例を STUDIO へ
- オーナー決定：コーポレートは経理・バックオフィス専門に。自動化・システム開発／生成AIの業務組み込み（LP の内容・料金）と、開発事例3つ（顧客管理・自動化の管理・AIチャット）を STUDIO へ移した。サービスは6つ（web・system・ai・sns・video・game）、作品は9つ。
- 見本は `demo/` の Vite サブビルド（React 19）。`works.json` の crm・hub に `demo`・`try`・`tour`、共通の `demo_note`・`demo_done`・`demo_cta`・`tour_labels`。AIチャットは coana.co.jp で動いているものへのリンク。
- 確認：build OK／PC 1440・スマホ 390 で見本が動く（流れを見る → さわってみる）。

## 2026-12-26 サイトを新設（コーポレートから分離）
- オーナー決定：ギャラリー型・黄色はしるし・見出し明朝。計画はホワイトボード「COANA サイト分割計画」、デザイン案は Design「COANA STUDIO トップ デザイン案」。
- ページ：/ ・/works/（6作品、1作品1ページ）・/services/（4サービス、各ページ）・/about/・/contact/・404。sitemap.xml・llms.txt はビルドが書く。
- 作品の画像はコーポレートの `public/images/works/` から写した（うさぎサイト・チモシーダッシュ・NPOサイト・スマート経理LP・チモシー農園）。撮り直す手順は coana-website の tools/works/README.md。
- 未対応：アクセス計測（Cloudflare Web Analytics のトークンはオーナーの設定が要る）。OG画像は `public/og-image.jpg` の1枚だけ（作品ページは各作品の画像）。

## 公開に必要なこと（オーナーの操作）
1. Cloudflare Pages で新しいプロジェクト：Git 連携 → ibato-byte/coana-studio → ビルドコマンド `npm run build`、出力 `dist`、Node 20。
2. カスタムドメイン `studio.coana.co.jp` を追加（coana.co.jp の DNS は Cloudflare なので CNAME は自動）。
3. Search Console に `studio.coana.co.jp` を追加し、sitemap.xml を送る。
4. コーポレート側の PR（LP・SNS・作品の移動と 301 転送）をマージ。

## 6回目（2026-12-26 夜・自律サイクル）
- 800px の画像（`public/images/works/*-800.webp`）と `srcset`（ヒーローの札・作品カード・できることの画面。`build.mjs` の `srcset()`）。
- 全画面メニューの中で Tab が外に出ない（`src/main.js` の keydown）。
- 固定ヘッダーは送ると半透明＋ぼかしの地が出る（`.hd::before`。章の色＝dark／light／sun に合わせる）。
- 320px では見本の枠を左右いっぱいに（`.demo-mount` の負のマージン）。
- 点検：JS なし・動きを減らす・Tab の順・スマホのメニュー・フォームのエラー表示・320px の見本。responsive／contrast／audit とも NG なし。

## 7回目（2026-12-26 夜・自律サイクル 続き）— 記録は docs/cycles.md（1〜81）
- 見出しの折り返し：字を語でまとめる（文節の切れ目・守る語・入らない塊だけ自然に折る・幅が変わればまとめ直し）。見出し全般は keep-all＋anywhere。作品名は `wrap`。
- ヒーロー：丸と時計・「下へ」の重なり、h1 と札の接触を 1024〜1536 で解消。
- できること：05 動画は場面の一覧（`sheet`／`art_sheet`）、03 生成AI は AI チャットが主役。プランのないサービスはお見積もりの札。タブレットのプランは3列。
- 保険：main.js が止まったら 4 秒で静的な見た目（`__coanaReady`）。見本の箱は画面写真が下地。bfcache で戻ったらメニューを閉じる。
- 共有画像：作品ページは `public/images/og/<slug>.jpg`（1200×630）。
- a11y：全 21 ページ axe 0 件（p の aria-label → 隠し span、相談の帯は region、紺の上のフォーカスは黄色、404 の数字は紺）。
- SEO：トップの title を短く（見出し文は og:title）、お問い合わせ・404 の description。
- コーポレート：PR #273（旧 /works/<id> → STUDIO の同じ作品ページ）、#274（HANDOFF）をマージ済み。
- 残っている考え：サービスごとの共有画像（いまは共通の og-image.jpg）、Sarashina で新しい1文（「使う道具」の行）を整える、本番を実機（iPhone）で一度見る。
