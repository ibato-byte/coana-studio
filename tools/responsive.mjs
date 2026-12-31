// 全ページ × 15 の幅で、ヘッダーの左右のそろい・横はみ出し・文字の切れ・12px 未満の字・壊れた画像・JS のエラーがないかを見る。
// 使い方: node tools/serve.mjs を立ち上げてから  PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome node tools/responsive.mjs
// 依存: playwright-core（コーポレートの node_modules を借りる場合は NODE_PATH を指す）
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4173";
const ROOT = new URL("../", import.meta.url).pathname;
const pages = [...readFileSync(ROOT + "dist/sitemap.xml", "utf8").matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
pages.push("/404.html");
const widths = (process.env.WIDTHS || "280,320,360,390,414,600,768,834,1000,1024,1180,1280,1440,1920,2240").split(",").map(Number);
const only = process.env.ONLY ? pages.filter((p) => p === process.env.ONLY) : pages;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ng = [];
let n = 0;
for (const w of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|googletagmanager|cloudflareinsights|net::ERR/.test(m.text())) errors.push(m.text()); });
  for (const p of only) {
    errors.length = 0;
    await page.goto(BASE + p, { waitUntil: "load" });
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => {
      const out = { overflow: 0, clipped: [], small: [], broken: [] };
      const de = document.documentElement;
      out.overflow = Math.max(0, de.scrollWidth - de.clientWidth);
      const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      for (const el of document.querySelectorAll("h1,h2,h3,.btn,.pill,.price,.price-big,.logo .wm,.steps strong,.menu-btn")) {
        if (!vis(el) || el.closest("[hidden]")) continue;
        const cs = getComputedStyle(el);
        if (cs.overflowX !== "visible" && el.scrollWidth > el.clientWidth + 2) out.clipped.push(el.tagName + "." + el.className.split(" ")[0] + "「" + el.textContent.trim().slice(0, 14) + "」");
        if (cs.whiteSpace === "nowrap" && el.scrollWidth > el.clientWidth + 2) out.clipped.push("nowrap " + el.tagName + "「" + el.textContent.trim().slice(0, 14) + "」");
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const seen = new Set();
      let t;
      while ((t = walker.nextNode())) {
        const s = t.textContent.trim(); if (!s) continue;
        const el = t.parentElement; if (!el || el.closest("[hidden],script,style,noscript,.demo-mount") || !vis(el)) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < 12 && !seen.has(el)) { seen.add(el); out.small.push(fs.toFixed(1) + "px「" + s.slice(0, 14) + "」"); }
      }
      for (const img of document.images) { if (img.complete && img.naturalWidth === 0 && !img.closest("[hidden]")) out.broken.push(img.getAttribute("src")); }
      // 画面の右へはみ出す要素（横スクロールの原因）
      out.right = [];
      if (out.overflow > 0) for (const el of document.body.querySelectorAll("*")) { const r = el.getBoundingClientRect(); if (r.right > de.clientWidth + 1 && r.width > 0 && getComputedStyle(el).position !== "fixed") { out.right.push(el.tagName + "." + el.className.toString().split(" ")[0]); if (out.right.length > 5) break; } }
      // ヘッダー：ロゴは左端、「相談する」とメニューは右端（本文の幅のふち）にそろっているか。
      // 2027-01-01：761〜1000px でナビが消えたとき、ボタンが真ん中の列に入ってロゴのすぐ横に来ていた（はみ出しも重なりもないので、ほかの検査では見つからなかった）
      const hi = document.querySelector(".hd-in"), hl = hi && hi.querySelector(".logo"), hr = hi && hi.querySelector(".hd-r");
      if (hi && hl && hr) {
        const b = hi.getBoundingClientRect(), cs = getComputedStyle(hi), L = b.left + parseFloat(cs.paddingLeft), R = b.right - parseFloat(cs.paddingRight);
        const dl = hl.getBoundingClientRect().left - L, dr = R - hr.getBoundingClientRect().right;
        if (Math.abs(dl) > 2) out.head = `ロゴが左端から ${Math.round(dl)}px ずれている`;
        if (Math.abs(dr) > 2) out.head = `ボタンが右端から ${Math.round(dr)}px ずれている`;
      }
      return out;
    });
    n++;
    if (r.head) ng.push(`${p} @${w}: ヘッダーの${r.head}`);
    if (r.overflow > 0) ng.push(`${p} @${w}: 横に ${r.overflow}px はみ出し（${r.right.join(" ")}）`);
    for (const c of r.clipped) ng.push(`${p} @${w}: 文字が切れている ${c}`);
    for (const s of r.small) ng.push(`${p} @${w}: 12px 未満の字 ${s}`);
    for (const b of r.broken) ng.push(`${p} @${w}: 画像が壊れている ${b}`);
    for (const e of errors) ng.push(`${p} @${w}: JS エラー ${e.slice(0, 120)}`);
  }
  await ctx.close();
  process.stdout.write(`… ${w}px 済み（${n}）\n`);
}
await browser.close();
if (ng.length) { console.log("NG\n" + [...new Set(ng)].join("\n")); process.exit(1); }
console.log(`responsive: NG なし（${only.length} ページ × ${widths.length} 幅）`);
