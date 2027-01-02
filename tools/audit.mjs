// 見づらさ・文字の被り・押しにくさの点検。全ページ × 幅で、動きを完成形にしてから測る。
// 使い方: node tools/serve.mjs を立ち上げてから  PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome node tools/audit.mjs
//   WIDTHS=390,1440 ONLY=/ で絞れる。JSON=1 で結果を docs/audit-last.json にも書く。
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4173";
const ROOT = new URL("../", import.meta.url).pathname;
const pages = [...readFileSync(ROOT + "dist/sitemap.xml", "utf8").matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
pages.push("/404.html");
const widths = (process.env.WIDTHS || "320,360,390,414,600,768,834,1024,1180,1280,1440,1920,2240").split(",").map(Number); // 2240＝27インチ級（オーナーの画面）
const only = process.env.ONLY ? pages.filter((p) => p === process.env.ONLY) : pages;

const FREEZE = `
  *,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important}
  .loader{display:none!important}
`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ng = [];
const all = [];
// 幅ごとに高さ 900、PC の幅はさらに低い画面（高さ 620）でも見る（ヒーローの箱の大きさは画面の高さで変わる）
const sizes = widths.flatMap((w) => (w >= 1800 ? [[w, 1138], [w, 780]] : w >= 1024 ? [[w, 900], [w, 780], [w, 620]] : [[w, 900]]));
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const p of only) {
    await page.goto(BASE + p, { waitUntil: "load" });
    await page.addStyleTag({ content: FREEZE });
    // 動きの完成形にする：全部 is-in、字の分割済み、2枚目の札は中立
    await page.evaluate(() => {
      document.querySelectorAll(".split, .fade, .grid2, .grid3, .steps, .steps-line, .plans, .hero, .card").forEach((el) => el.classList.add("is-in"));
      document.querySelector(".hd")?.classList.remove("is-away");
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(250);
    const r = await page.evaluate((isTouch) => {
      const out = { overlap: [], onTile: [], tap: [], longLine: [], offscreen: [], anchors: [], edge: [] };
      const vw = document.documentElement.clientWidth;
      const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const skip = (el) => el.closest("[hidden],script,style,noscript,.demo-mount,.menu,.skip,.visually-hidden,.loader,.cur,details:not([open]) .faq-a,.f-hp");
      // 文字の矩形（行ごと）
      const texts = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let t;
      while ((t = walker.nextNode())) {
        const s = t.textContent.trim(); if (!s) continue;
        const el = t.parentElement; if (!el || skip(el) || !vis(el)) continue;
        const range = document.createRange(); range.selectNodeContents(t);
        const box = el.getBoundingClientRect(); // 書体の内容領域が行の箱より大きいことがあるので、要素の箱で切る
        for (const rc of range.getClientRects()) {
          const l = Math.max(rc.left, box.left), r = Math.min(rc.right, box.right), tp = Math.max(rc.top, box.top), bt = Math.min(rc.bottom, box.bottom);
          if (r - l < 2 || bt - tp < 2) continue;
          texts.push({ el, s: s.slice(0, 16), r: { l, t: tp + scrollY, r, b: bt + scrollY } });
        }
      }
      const inter = (a, b) => { const x = Math.min(a.r, b.r) - Math.max(a.l, b.l); const y = Math.min(a.b, b.b) - Math.max(a.t, b.t); return x > 0 && y > 0 ? x * y : 0; };
      const seenPair = new Set();
      for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i], b = texts[j];
        if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const blk = (el) => el.closest("h1,h2,h3,p,li,dt,dd,a,button,span.wm") || el;
        if (blk(a.el) === blk(b.el)) continue; // 同じ見出し・段落の中（分割した字どうし）は見ない
        const ov = inter(a.r, b.r);
        if (ov < 24) continue;
        const key = a.s + "|" + b.s; if (seenPair.has(key)) continue; seenPair.add(key);
        out.overlap.push(`「${a.s}」×「${b.s}」(${Math.round(ov)}px²)`);
      }
      // ヒーロー（2026-12-28〜：オーナー支給の画像を、文字の SVG・右の絵・ボタンと料金の一文に分けて、同じ黄色の地に置いている）
      //  ・ボタンと料金の一文が、文字（COANA STUDIO／想いを、…）と、右の絵の描かれている所（ノートPC・台）に重ならない
      //  ・ボタンが最初の画面に収まっている（高さ 620 以上の画面）
      //  ・文字と絵が重ならない（横に並ぶ幅）／地の色が絵のふちの色と同じ（違うと、絵のまわりに四角い継ぎ目が出る）
      const hero = document.querySelector(".top .hero");
      if (hero) {
        const part = (el, fr) => { const rc = el.getBoundingClientRect(); return { l: rc.left + rc.width * fr[0], t: rc.top + scrollY + rc.height * fr[1], r: rc.left + rc.width * fr[2], b: rc.top + scrollY + rc.height * fr[3] }; };
        const title = hero.querySelector(".hero-title img"), art = hero.querySelector(".hero-art img");
        // 字のある範囲（title.svg 764×448 の 14〜750 × 13〜433）、絵のある範囲（art.webp 912×941 の 37〜881 × 38〜907）
        const tBox = title && vis(title) ? part(title, [0.018, 0.029, 0.982, 0.967]) : null;
        const aBox = art && vis(art) ? part(art, [0.04, 0.04, 0.966, 0.964]) : null;
        if (!tBox) out.onTile.push("ヒーローの文字（title.svg）が見えない");
        if (!aBox) out.onTile.push("ヒーローの絵（art.webp）が見えない");
        if (title && !(title.naturalWidth > 0)) out.onTile.push("ヒーローの文字（title.svg）が読み込めていない");
        if (art && !(art.naturalWidth > 0)) out.onTile.push("ヒーローの絵（art.webp）が読み込めていない");
        const parts = [...hero.querySelectorAll(".hero-cta .btn")];
        if (parts.length !== 2) out.onTile.push(`ヒーローのボタンが2つでない（${parts.length} 個）`);
        if (hero.querySelector(".note")) out.onTile.push("ヒーローに料金の一文が戻っている（2026-12-30 オーナー指示で削除）");
        for (const el of parts) {
          const rc = el.getBoundingClientRect(); const b = { l: rc.left, t: rc.top + scrollY, r: rc.right, b: rc.bottom + scrollY };
          const name = (el.textContent || "").trim().slice(0, 10);
          if (!vis(el)) { out.onTile.push(`ヒーローの「${name}」が見えない`); continue; }
          if (tBox && inter(b, tBox) > 0) out.onTile.push(`ヒーローの「${name}」が文字に重なる`);
          if (aBox && inter(b, aBox) > 0) out.onTile.push(`ヒーローの「${name}」が右の絵に重なる`);
          if (el.matches(".btn") && innerHeight >= 620 && rc.bottom > innerHeight) out.onTile.push(`ヒーローのボタン「${name}」が最初の画面に収まっていない（下端 ${Math.round(rc.bottom)}／画面 ${innerHeight}）`);
        }
        if (tBox && aBox && vw > 760 && tBox.r > aBox.l) out.onTile.push("ヒーローの文字と絵が重なる");
        const hd = document.querySelector(".hd"), stage = hero.querySelector(".hero-stage");
        if (hd && stage && stage.getBoundingClientRect().top + scrollY < hd.getBoundingClientRect().height - 1) out.onTile.push("ヒーローの箱がヘッダーの下にもぐっている（--hdh とヘッダーの高さが合っていない）");
        const bg = getComputedStyle(hero).backgroundColor; if (bg !== "rgb(255, 209, 31)") out.onTile.push(`ヒーローの地の色が、絵のふちの色（#ffd11f）と違う：${bg}`);
      }
      // WHAT WE DO（2026-12-29〜。オーナー指示「上に余白」。2026-12-30「見出しを右寄せに」「説明文を消す」）：見出しの右端が本文の右端とそろう（PROJECT FLOW も）／上の余白が 90px 以上／素材が読めている
      const wwd = document.querySelector(".wwd");
      if (wwd) {
        const wrap = wwd.querySelector(".wrap"), base = wrap.getBoundingClientRect().left + parseFloat(getComputedStyle(wrap).paddingLeft);
        const right = wrap.getBoundingClientRect().right - parseFloat(getComputedStyle(wrap).paddingRight);
        const chkR = (el, name) => { if (!el) return out.onTile.push(`${name} がない`); if (Math.abs(el.getBoundingClientRect().right - right) > 1) out.onTile.push(`${name} が右揃えになっていない`); };
        chkR(wwd.querySelector(".wwd-title img"), "WHAT WE DO の見出し"); if (wwd.querySelector(".wwd-lead")) out.onTile.push("WHAT WE DO の見出しの下に、外した説明文が戻っている");
        chkR(document.querySelector("#flow .pf-title img"), "PROJECT FLOW の見出し"); chkR(document.querySelector("#flow .pf-lead"), "PROJECT FLOW の一文");
        if (getComputedStyle(document.querySelector(".pf-lead")).textAlign !== "right") out.onTile.push(".pf-lead の行が右寄せでない");
        if (Math.abs(wwd.querySelector(".wwd-col").getBoundingClientRect().left - base) > 1) out.onTile.push("WHAT WE DO の列の左端がずれている");
        if (wwd.querySelector(".wwd-title img").getBoundingClientRect().top - wwd.getBoundingClientRect().top < 90) out.onTile.push("WHAT WE DO の上の余白が足りない");
        for (const el of wwd.querySelectorAll("img")) if (el.complete && !(el.naturalWidth > 0)) out.onTile.push(`WHAT WE DO の画像が読めない：${el.getAttribute("src")}`);
        for (const c of wwd.querySelectorAll(".wwd-col")) { // 最低料金（2026-12-30 オーナー指示）：黄色の線の下・説明文の上、説明文より小さい字
          const p = c.querySelector(".wwd-price"), x = c.querySelector(".wwd-text"), h = c.querySelector("h3");
          if (!p || !vis(p)) { out.onTile.push("WHAT WE DO の最低料金がない"); continue; }
          if (p.getBoundingClientRect().top < h.getBoundingClientRect().bottom || p.getBoundingClientRect().bottom > x.getBoundingClientRect().top || parseFloat(getComputedStyle(p).fontSize) >= parseFloat(getComputedStyle(x).fontSize)) out.onTile.push("WHAT WE DO の最低料金の場所か大きさが違う");
        }
        if (!wwd.querySelector(".wwd-note")) out.onTile.push("WHAT WE DO の※（価格は目安）がない");
        for (const q of [".steps .step-n", ".steps strong", ".cta h2", ".ft-tag"]) if (/Dela/.test(getComputedStyle(document.querySelector(q)).fontFamily)) out.onTile.push(`トップの ${q} の書体が上の章とそろっていない`);
        const cc = document.querySelector(".cc"); // キャッチコピー（2026-12-30 オーナー指示）：ヒーロー → キャッチコピー → WHAT WE DO の順／文字と写真が重ならない
        if (!cc || cc.previousElementSibling !== document.querySelector(".hero") || cc.nextElementSibling !== wwd) out.onTile.push("キャッチコピーが、ヒーローと WHAT WE DO の間にない");
        else {
          const t = cc.querySelector(".cc-title img").getBoundingClientRect(), p = cc.querySelector(".cc-art img").getBoundingClientRect(), s = cc.getBoundingClientRect();
          if (t.right > p.left && t.bottom > p.top) out.onTile.push("キャッチコピーの文字と写真が重なる");
          if (t.left < 10 || p.right > vw - 10 || p.bottom > s.bottom - 20) out.onTile.push("キャッチコピーの文字か写真が端に付いている");
          if (cc.querySelector(".cc-art i").getBoundingClientRect().bottom > wwd.querySelector(".wwd-title img").getBoundingClientRect().top - 40) out.onTile.push("キャッチコピーの黄色の丸が WHAT WE DO の見出しに近すぎる");
          const ld = cc.querySelector(".cc-lead"); // 説明文：英字の下・写真に重ならない・箱の中・画像の字（幅の 1.86%）より小さい
          if (!ld || !vis(ld)) out.onTile.push("キャッチコピーの説明文がない");
          else {
            const rg = document.createRange(); rg.selectNodeContents(ld); const l = rg.getBoundingClientRect(), st = cc.querySelector(".cc-stage").getBoundingClientRect();
            if (l.top < t.bottom + 12) out.onTile.push("キャッチコピーの説明文が英字に近すぎる");
            if (l.right > p.left - 12 && l.bottom > p.top - 20) out.onTile.push("キャッチコピーの説明文が写真に重なる・近すぎる");
            if (l.bottom > st.bottom - 10) out.onTile.push("キャッチコピーの説明文が箱からはみ出す");
            if (vw > 900 && ld.querySelectorAll(".ln").length !== Math.round(ld.getBoundingClientRect().height / parseFloat(getComputedStyle(ld).lineHeight))) out.onTile.push("キャッチコピーの説明文の行が、決めた所で折れていない");
            if (vw > 900 && parseFloat(getComputedStyle(ld).fontSize) > st.width * 0.0165) out.onTile.push("キャッチコピーの説明文が大きすぎる（オーナー指示「一回り小さく」）");
          }
          for (const el of cc.querySelectorAll("img")) if (el.complete && !(el.naturalWidth > 0)) out.onTile.push(`キャッチコピーの画像が読めない：${el.getAttribute("src")}`);
        }
      }
      // WORKS（2026-12-29〜。オーナー指示で「つくったもの」「目的のある、あそびごころ。」「できること」をまとめた章）：外した章が戻っていない／9作品／見出しの字の高さが WHAT WE DO とそろう／丸いサムネイル・並び・ボタン
      const wk = document.querySelector(".wk");
      if (hero) {
        if (!wk) out.onTile.push("WORKS がない");
        for (const q of [".collage", ".manifesto", "main #services"]) if (document.querySelector(q)) out.onTile.push(`トップから外した章が戻っている：${q}`);
      }
      if (wk && wwd) {
        if (wwd.nextElementSibling !== wk) out.onTile.push("WORKS が WHAT WE DO のすぐ下にない");
        const A = wwd.querySelector(".wwd-title img").getBoundingClientRect(), B = wk.querySelector(".wk-title img").getBoundingClientRect(), G = wk.querySelector(".wk-grid").getBoundingClientRect();
        if (Math.abs(B.left - G.left) > 1) out.onTile.push("WORKS の見出しの左端が本文とそろっていない");
        if (Math.abs(A.height - B.height) > 1) out.onTile.push(`WORKS の見出しの大きさが WHAT WE DO と違う（${B.height.toFixed(1)}／${A.height.toFixed(1)}）`);
        const la = document.querySelector("#flow .pf-lead"), P = document.querySelector("#flow .pf-title img").getBoundingClientRect(), lb = wk.querySelector(".wk-lead"); // 見出しの下の「これまでのご依頼・実績の一例」（2026-12-30 オーナー指示）：PROJECT FLOW の一文と同じ大きさ・間隔、見出しと同じ左端
        if (!lb || !vis(lb) || lb.textContent.trim() !== "これまでのご依頼・実績の一例") out.onTile.push("WORKS の見出しの下に「これまでのご依頼・実績の一例」がない");
        else {
          const a = la.getBoundingClientRect(), b = lb.getBoundingClientRect();
          if (getComputedStyle(la).fontSize !== getComputedStyle(lb).fontSize || Math.abs(B.left - b.left) > 1 || Math.abs((a.top - P.bottom) - (b.top - B.bottom)) > 1) out.onTile.push("WORKS の見出しの下の一文が、PROJECT FLOW の一文と大きさ・間隔でそろっていない（または見出しと左端がずれている）");
        }
        const items = [...wk.querySelectorAll(".wk-item")]; if (items.length !== 9) out.onTile.push(`WORKS の作品が ${items.length} 個（9 のはず）`);
        if (wk.querySelector('a[href*="instagram.com"]')) out.onTile.push("WORKS に Instagram へのリンクが戻っている");
        for (const e of wk.querySelectorAll(".wk-ph img")) if (!e.getAttribute("src").startsWith("/images/home-works/")) out.onTile.push(`WORKS に実際の画面が戻っている：${e.getAttribute("src")}`);
// 一文の横のボタン（2026-12-30 オーナー指示）：「つくったもの」へ行く・一文の右で高さの中心がそろう（横に入らない幅では下）
        const mo = wk.querySelector(".wk-more");
        if (!mo || !vis(mo) || mo.getAttribute("href") !== "/works/") out.onTile.push("WORKS の一文の横に、「つくったもの」へのボタンがない");
        else if (lb) { const m = mo.getBoundingClientRect(), l = lb.getBoundingClientRect(); if (vw > 520 ? m.left < l.right + 12 || Math.abs((m.top + m.bottom) / 2 - (l.top + l.bottom) / 2) > 1.5 : m.top < l.bottom && m.left < l.right + 12) out.onTile.push("WORKS のボタンが一文の横にない・重なる"); }
        // サムネイル（同日のオーナー指示）：クリックできない・正円・1000px より広い画面では5つ＋4つ（狭い画面は3つずつ・2つずつ）・どの段も中央
        if (wk.querySelector(".wk-grid a, .wk-grid button, .wk-grid [onclick]")) out.onTile.push("WORKS のサムネイルにリンクが戻っている");
        const ph = [...wk.querySelectorAll(".wk-ph")].map((e) => { const q = e.getBoundingClientRect(); if (Math.abs(q.width - q.height) > 0.6 || getComputedStyle(e).borderTopLeftRadius !== "50%") out.onTile.push("WORKS のサムネイルが正円でない"); return q; });
        const rows = {}; for (const q of ph) (rows[Math.round(q.top)] ||= []).push(q);
        const cnt = Object.values(rows).map((x) => x.length).join("+"), want = vw > 1000 ? "5+4" : vw > 640 ? "3+3+3" : "2+2+2+2+1"; if (cnt !== want) out.onTile.push(`WORKS の並びが ${cnt}（${want} のはず）`);
        for (const x of Object.values(rows)) if (Math.abs((x[0].left + x[x.length - 1].right) / 2 - (G.left + G.right) / 2) > 1.5) out.onTile.push("WORKS の段が中央にそろっていない");
        for (const el of wk.querySelectorAll("img")) if (el.complete && !(el.naturalWidth > 0)) out.onTile.push(`WORKS の画像が読めない：${el.getAttribute("src")}`);
      }
      // 相談の帯（2026-12-30〜）：大きなロゴがない／ボタン2つが、広い幅では見出しの右・狭い幅では下にあって重ならない／LINE のボタンの中に緑の印がない
      const ctaEl = document.querySelector(".cta");
      if (ctaEl) {
        if (ctaEl.querySelector("svg,img")) out.onTile.push("相談の帯にロゴや絵が戻っている");
        const T = ctaEl.querySelector(".cta-txt").getBoundingClientRect(), Bs = [...ctaEl.querySelectorAll(".btns .btn")].map((e) => e.getBoundingClientRect());
        if (Bs.length !== 2) out.onTile.push("相談の帯のボタンが2つでない");
        for (const b of Bs) if (vw > 900 ? b.left < T.right : b.top < T.bottom) out.onTile.push("相談の帯のボタンの位置がおかしい（見出しに重なる・右にない）");
        const o = [...ctaEl.querySelectorAll("h2")].some((e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].some((c) => vw > 900 && c.right > Bs[0].left - 8); });
        if (o) out.onTile.push("相談の帯の見出しがボタンに重なる");
      }
      for (const e of document.querySelectorAll(".btn-line")) if (getComputedStyle(e, "::before").content !== "none") out.onTile.push("LINE のボタンの中に印が戻っている");
      // 押せる大きさ（タッチの幅だけ）
      if (isTouch) for (const el of document.querySelectorAll("a,button,summary,input,select,textarea,label.consent")) {
        if (skip(el) || !vis(el)) continue;
        if (el.matches('input[type="checkbox"]') && el.closest("label")) continue;
        const rc = el.getBoundingClientRect();
        if (rc.width < 40 || rc.height < 36) {
          if (el.closest(".ft-nav,.crumb,.ft-copy,.consent") && rc.height >= 24) continue; // 脚注の行のリンクは密でも許容
          out.tap.push(`${el.tagName}「${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 12)}」${Math.round(rc.width)}×${Math.round(rc.height)}`);
        }
      }
      // 1行が長すぎる本文（PC で 48 字以上）
      // 「できること」（/services/。2026-12-31 オーナー指示）：地はヘッダーと同じクリーム（黄色の面に戻っていない）／書体はトップと同じ Noto Sans JP
      // サービス・料金（/services/ と詳細ページ6つ。2026-12-31・2027-01-01 オーナー指示）：黄色の面に戻っていない／書体はトップと同じ Noto Sans JP（Dela Gothic One が1字も残っていない。ロゴとメニューは除く）
      if (location.pathname.startsWith("/services/")) {
        for (const sec of document.querySelectorAll("main > section, main > article")) { const c = getComputedStyle(sec).backgroundColor; if (!sec.matches(".hero") && !["rgba(0, 0, 0, 0)", "rgb(255, 251, 234)"].includes(c)) out.onTile.push(`章の地がクリームでない（${c}）`); }
        for (const el of document.querySelectorAll("main *, .cta *, .ft *")) if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && /Dela/.test(getComputedStyle(el).fontFamily)) out.onTile.push(`「${el.textContent.trim().slice(0, 10)}」の書体がトップとそろっていない`);
      }
      if (location.pathname === "/services/") {
        // ヒーロー（同日のオーナー指示）：支給の画像の文字と絵が読めている・重ならない・横にはみ出さない／地の色が絵のふちと同じ／ヘッダーの下にもぐらない／前の見出しと一文が戻っていない
        const sh = document.querySelector("main > .hero-svc:first-child"), im = sh ? [...sh.querySelectorAll("h1 img, .hero-art img")] : [];
        if (im.length !== 2 || im.some((x) => !(x.naturalWidth > 0) || !vis(x))) out.onTile.push("「できること」のヒーローの文字か絵が出ていない");
        else {
          const [t, a] = im.map((x) => x.getBoundingClientRect()); const at = a.top + a.height * 0.068; // 絵の描かれている所は上から 6.8%（紙の角）から
          if (vw > 600 ? t.right > a.left + a.width * 0.022 : t.bottom > at) out.onTile.push("「できること」のヒーローの文字と絵が重なる");
          if (t.left < 0 || a.right > vw + 1) out.onTile.push("「できること」のヒーローが横にはみ出している");
          if (getComputedStyle(sh).backgroundColor !== "rgb(255, 209, 31)") out.onTile.push("「できること」のヒーローの地の色が、絵のふちの色（#ffd11f）と違う");
          if (sh.querySelector(".hero-stage").getBoundingClientRect().top + scrollY < document.querySelector(".hd").getBoundingClientRect().height - 1) out.onTile.push("「できること」のヒーローがヘッダーの下にもぐっている");
        }
        // 料金表（同日のオーナー指示。ヒーローのすぐ下）：順番・札3枚・見出しの絵・札からのはみ出し・961px 以上は3列で上下がそろう
        const mp = document.querySelector("main > .hero-svc + .mp"), mc = mp ? [...mp.querySelectorAll(".mp-card")] : [];
        if (mc.length !== 3 || mc.some((c) => { const i = c.querySelector("h2 img"); return !i || !(i.naturalWidth > 0); })) out.onTile.push("「できること」の料金表が、ヒーローのすぐ下に3枚そろって出ていない");
        else {
          const R = mc.map((c) => c.getBoundingClientRect());
          for (const [i, c] of mc.entries()) for (const el of c.querySelectorAll("h2 img, h2 span, dt, dd")) { const r = document.createRange(); r.selectNodeContents(el); const b = el.tagName === "IMG" ? el.getBoundingClientRect() : r.getBoundingClientRect(); if (b.right > R[i].right - 10 || b.left < R[i].left + 10) out.onTile.push(`料金表の「${el.textContent || el.alt}」が札の端に付いている`); }
          if (vw > 960 && (Math.abs(R[0].top - R[2].top) > 1 || Math.abs(R[0].bottom - R[1].bottom) > 1)) out.onTile.push("料金表の札の高さがそろっていない");
          if (vw > 960) for (const s of ["h2 span", "dl > div:nth-child(1) dd", "dl > div:nth-child(2) dt", "dl > div:nth-child(3) dt", "dl > div:nth-child(3) dd"]) { const y = mc.map((c) => c.querySelector(s).getBoundingClientRect().bottom); if (Math.max(...y) - Math.min(...y) > 1.5) out.onTile.push(`料金表の行（${s}）の高さが、札どうしでそろっていない`); }
        }
        // サービス一覧（2027-01-02 オーナー指示。料金表のすぐ下）：順番・見出し・札7枚・写真・札からのはみ出し・961px 以上は3列の端が料金表とそろう・札の高さが同じ／前の「サービスごとの紹介」が戻っていない
        const sm = document.querySelector("main > .mp + .sm"), sc = sm ? [...sm.querySelectorAll(".sm-card")] : [];
        if (sc.length !== 7 || [...sm.querySelectorAll("h2 img, h3 img, .sm-card img")].some((i) => i.complete && !(i.naturalWidth > 0))) out.onTile.push("サービス一覧が、料金表のすぐ下に7枚そろって出ていない");
        else {
          const hs = sc.map((c) => c.getBoundingClientRect().height); if (Math.max(...hs) - Math.min(...hs) > 1) out.onTile.push(`サービス一覧の札の高さがそろっていない（${hs.map(Math.round)}）`);
          for (const c of sc) {
            const [img, name, ar] = [c.querySelector("img"), c.querySelector(".sm-name"), c.querySelector(".sm-ar")].map((e) => e.getBoundingClientRect()), b = c.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(c.querySelector(".sm-name")); const r = t.getBoundingClientRect();
            if (r.left < img.right + 6 || r.right > ar.left - 4 || ar.right > b.right - 8 || name.height > b.height - 8) out.onTile.push(`サービス一覧の「${c.textContent.trim()}」が、写真か矢印に近すぎる`);
            const want = c.querySelectorAll(".sm-name br").length + 1, got = Math.round(name.height / parseFloat(getComputedStyle(c.querySelector(".sm-name")).lineHeight)); if (want !== got) out.onTile.push(`サービス一覧の「${c.textContent.trim()}」が、決めた所以外で折れている（${got}行）`);
          }
          const cols = [...sm.querySelectorAll(".sm-col")].map((c) => c.getBoundingClientRect()), P = mc.map((c) => c.getBoundingClientRect());
          if (vw > 960 && mc.length === 3 && cols.some((c, i) => Math.abs(c.left - P[i].left) > 1 || Math.abs(c.right - P[i].right) > 1)) out.onTile.push("サービス一覧の3列が、上の料金表の列とそろっていない");
        }
        if (document.querySelector(".svc-row") || document.querySelector('main a[href^="/works/"]')) out.onTile.push("サービスごとの紹介（作品の画面つき）が戻っている");
        if (document.querySelector("#services .sec-head") || /外注や分業をはさまず/.test(document.querySelector("main").textContent)) out.onTile.push("「できること」の前の見出しか一文が戻っている");
      }
      if (vw >= 1000) for (const el of document.querySelectorAll("p, li, dd")) {
        if (skip(el) || !vis(el)) continue;
        const cs = getComputedStyle(el); const fs = parseFloat(cs.fontSize);
        if (fs < 14) continue;
        const chars = el.getBoundingClientRect().width / fs;
        if (chars > 48 && el.textContent.trim().length > 48) out.longLine.push(`${el.tagName}「${el.textContent.trim().slice(0, 14)}」${Math.round(chars)}字/行`);
      }
      // 画面の外に出た字
      for (const tx of texts) if (tx.r.l < -1 || tx.r.r > vw + 1) out.offscreen.push(`「${tx.s}」`);
      // 折り返しを整えるための span（.nb・.wd・.brk）に、まわりの CSS の飾り（枠・地・余白）が当たっていないか
      // （2026-12-26：「しくみ」の札の中の .nb に札の枠が当たり、札が二重になって本番に出た）
      for (const el of document.querySelectorAll(".nb,.wd,.ch,.bx")) { const cs = getComputedStyle(el); if (parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.paddingLeft) > 0 || !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) { out.onTile.push(`折り返し用の span に飾り「${(el.textContent || "").slice(0, 8)}」`); break; } }
      // 画面の端に張り付いた字・ボタン（左右の余白 8px 未満。札・画像の中の字は除く）
      for (const tx of texts) { if (tx.el.closest(".frame,.cta-ring,.ft-wm,.nf")) continue; if (tx.r.l < 8 || tx.r.r > vw - 8) out.edge.push(`「${tx.s}」左${Math.round(tx.r.l)} 右${Math.round(vw - tx.r.r)}`); }
      for (const b of document.querySelectorAll(".btn, button")) { if (skip(b) || !vis(b)) continue; const rc = b.getBoundingClientRect(); if (rc.left < 8 || rc.right > vw - 8) out.edge.push(`ボタン「${(b.textContent || b.getAttribute("aria-label") || "").trim().slice(0, 10)}」`); }
      // ページ内リンクの先がある
      for (const a of document.querySelectorAll('a[href^="#"], a[href^="/#"]')) { const id = a.getAttribute("href").split("#")[1]; if (id && !document.getElementById(id) && location.pathname === "/" ) out.anchors.push("#" + id); }
      return out;
    }, w < 1000);
    const dedupe = (arr) => [...new Set(arr)];
    for (const o of dedupe(r.overlap)) ng.push(`${p} @${w}×${h}: 文字が重なる ${o}`);
    for (const o of dedupe(r.onTile)) ng.push(`${p} @${w}×${h}: ${o}`);
    for (const o of dedupe(r.tap)) ng.push(`${p} @${w}×${h}: 押しにくい ${o}`);
    for (const o of dedupe(r.longLine)) ng.push(`${p} @${w}×${h}: 1行が長い ${o}`);
    for (const o of dedupe(r.offscreen)) ng.push(`${p} @${w}×${h}: 画面の外 ${o}`);
    for (const o of dedupe(r.anchors)) ng.push(`${p} @${w}×${h}: 行き先のないアンカー ${o}`);
    for (const o of dedupe(r.edge)) ng.push(`${p} @${w}×${h}: 端に張り付く ${o}`);
    // 全画面メニューを開いた状態も見る（トップだけ）：端に張り付く・画面の外
    if (p === "/") {
      await page.evaluate(() => { const b = document.querySelector(".menu-btn"); if (b) b.click(); });
      await page.waitForTimeout(150);
      const m = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth, out = [];
        const menu = document.getElementById("menu"); if (!menu || menu.hidden) return ["メニューが開かない"];
        for (const el of menu.querySelectorAll("a, button, p")) { const rc = el.getBoundingClientRect(); if (!rc.width) continue; if (rc.left < 8 || rc.right > vw - 8) out.push(`メニューの「${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 10)}」左${Math.round(rc.left)} 右${Math.round(vw - rc.right)}`); }
        const c = menu.querySelector(".menu-close"); if (c) c.click();
        return out;
      });
      for (const o of m) ng.push(`${p} @${w}×${h}: 端に張り付く ${o}`);
    }
    all.push({ page: p, width: w, ...r });
  }
  await ctx.close();
  process.stdout.write(`… ${w}×${h} 済み\n`);
}
await browser.close();
if (process.env.JSON) writeFileSync(ROOT + "docs/audit-last.json", JSON.stringify(all, null, 1));
const uniq = [...new Set(ng)];
if (uniq.length) { console.log("NG " + uniq.length + "\n" + uniq.join("\n")); process.exit(1); }
console.log(`audit: NG なし（${only.length} ページ × ${sizes.length} 画面）`);
