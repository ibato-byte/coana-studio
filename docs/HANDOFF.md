# 引き継ぎメモ（HANDOFF）

最終更新：2026-12-26（初版）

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
