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
  .js .tile{opacity:1!important;scale:1!important;translate:0 0!important;animation:none!important}
`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ng = [];
const all = [];
// 幅ごとに高さ 900、PC の幅はさらに低い画面（高さ 620）でも見る（ヒーローの札と文字の重なりは高さで変わる）
const sizes = widths.flatMap((w) => (w >= 1800 ? [[w, 1138], [w, 780]] : w >= 1024 ? [[w, 900], [w, 780], [w, 620]] : [[w, 900]]));
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1000, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const p of only) {
    await page.goto(BASE + p, { waitUntil: "load" });
    await page.addStyleTag({ content: FREEZE });
    // 動きの完成形にする：全部 is-in、字の分割済み、2枚目の札は中立
    await page.evaluate(() => {
      document.querySelectorAll(".split, .fade, .svc-row, .collage, .grid2, .grid3, .steps, .steps-line, .plans, .more-bar, .manifesto .big, .hero, .card").forEach((el) => el.classList.add("is-in"));
      document.querySelectorAll(".svc-art").forEach((a) => a.style.setProperty("--p", "0"));
      document.querySelector(".hd")?.classList.remove("is-away");
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(250);
    const r = await page.evaluate((isTouch) => {
      const out = { overlap: [], onTile: [], tap: [], longLine: [], offscreen: [], anchors: [], edge: [] };
      const vw = document.documentElement.clientWidth;
      const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const skip = (el) => el.closest("[hidden],script,style,noscript,.demo-mount,.menu,.skip,.visually-hidden,.loader,.cur,.sticker-ring,details:not([open]) .faq-a,.f-hp");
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
      // 字が札（画像）の上に乗っていないか（ヒーロー）
      // 作品の壁（.hero-wall）の札は、壁の枠で切れて見える（縦に積む幅では overflow:hidden、PC ではヒーローの枠）。見えている部分だけで重なりを見る
      const tiles = [...document.querySelectorAll(".tile, .hero-tiles img")].filter(vis).map((el) => { const rc = el.getBoundingClientRect(); const box = (el.closest(".hero-wall") || el.closest(".hero"))?.getBoundingClientRect(); const c = box ? { left: Math.max(rc.left, box.left), top: Math.max(rc.top, box.top), right: Math.min(rc.right, box.right), bottom: Math.min(rc.bottom, box.bottom) } : rc; return { l: c.left, t: c.top + scrollY, r: c.right, b: c.bottom + scrollY }; }).filter((t) => t.r > t.l && t.b > t.t);
      for (const tx of texts) { if (!tx.el.closest(".hero-in, .hero-meta")) continue; for (const tl of tiles) { if (inter(tx.r, tl) > 40) { out.onTile.push(`「${tx.s}」が札に重なる`); break; } } }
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
      for (const tx of texts) { if (tx.el.closest(".tile,.frame,.sticker,.cta-ring,.ft-wm,.nf,.hero-lamp")) continue; if (tx.r.l < 8 || tx.r.r > vw - 8) out.edge.push(`「${tx.s}」左${Math.round(tx.r.l)} 右${Math.round(vw - tx.r.r)}`); }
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
