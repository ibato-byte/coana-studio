# CLAUDE.md ─ COANA STUDIO（studio.coana.co.jp）

COANA TOKYO合同会社のデザイン・コンテンツ制作ブランド「COANA STUDIO」のサイト。コーポレートサイト（coana.co.jp、リポジトリ ibato-byte/coana-website）から 2026-12-26 に分けた。**作業の前に docs/HANDOFF.md を読むこと。**

## 役割分担（オーナー決定 2026-12-26）
- coana.co.jp ＝ コーポレート＋バックオフィス（経理代行・バックオフィス代行・クラウド会計導入・業務改善・自動化・生成AI・創業支援）。「COANA」検索で一番上に出す本体。
- studio.coana.co.jp ＝ LP・Webサイト制作／SNS運用代行／動画・アニメ制作／ゲーム・キャラクター制作と、そのポートフォリオ。
- コーポレートから STUDIO へのリンクはフッター1行と会社概要の1行だけ。STUDIO からコーポレートへは「運営：COANA TOKYO合同会社」。
- ブランド色：コーポレートは水色、STUDIO は黄色（#ffd85a）。**黄色は「しるし」だけ**（ロゴの印・相談のボタン・札）。大きな面には使わない。紺・文字色・線の色はコーポレートと同じ値（`src/style.css` の `:root`）。
- 書体：見出しは明朝（Shippori Mincho）、本文は Noto Sans JP。英字用の書体・等幅は使わない。

## つくり
- 依存パッケージなし。`node build.mjs` が `content/*.json` から `dist/` に全ページを書き出し、`tools/check.mjs` が検査する（`npm run build`）。手元で見るのは `npm run preview`（http://localhost:4173/）。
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
1. `npm run build` が OK であること。
2. `google-chrome --headless=new --screenshot` などで PC（1440）とスマホ（390）を撮って、はみ出し・重なり・切れがないことを見る。
3. 作品を足したら `content/works.json` と `public/images/works/`、関係するサービスの `works` に slug を足す。
