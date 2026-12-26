# COANA STUDIO

https://studio.coana.co.jp ─ COANA TOKYO合同会社のデザイン・コンテンツ制作ブランドのサイト。

```
npm run build     # content/*.json → dist/（検査つき）
npm run preview   # http://localhost:4173/
npm run qa        # 全ページ × 12 幅の検査とコントラスト（preview を立ち上げてから。PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=... ）
npm run og        # OG 画像・アイコンを作り直す（LOCAL_FONTS でビルドしてから）
```

方針と決まりは CLAUDE.md、残タスクは docs/HANDOFF.md。
