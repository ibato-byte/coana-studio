// 文字と背景のコントラスト（WCAG AA：4.5、大きな字は 3）をページごとに測る。背景は一番近い不透明な親の色（画像の上の字は見ない）。
// 使い方: node tools/serve.mjs を立ち上げてから  PW_REQUIRE_FROM=... PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome node tools/contrast.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4173";
const ROOT = new URL("../", import.meta.url).pathname;
const pages = [...readFileSync(ROOT + "dist/sitemap.xml", "utf8").matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ng = [];
for (const w of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width: w, height: 900 } });
  for (const p of pages) {
    await page.goto(BASE + p, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const parse = (c) => { const m = c.match(/[\d.]+/g) || []; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] }; };
      const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const bgOf = (el) => { let e = el; while (e && e !== document.documentElement) { const cs = getComputedStyle(e); const c = parse(cs.backgroundColor); if (c.a >= 0.99) return c; if (cs.backgroundImage !== "none") return null; e = e.parentElement; } return parse(getComputedStyle(document.body).backgroundColor); };
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const seen = new Set(); let t;
      while ((t = walker.nextNode())) {
        const s = t.textContent.trim(); if (!s) continue;
        const el = t.parentElement; if (!el || seen.has(el) || el.closest("[hidden],script,style,noscript,.demo-mount,.menu,.skip,.visually-hidden,.hd-dark")) continue;
        const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
        const rect = el.getBoundingClientRect(); if (rect.width === 0 || rect.height === 0) continue;
        seen.add(el);
        const fg = parse(cs.color); const bg = bgOf(el); if (!bg) continue;
        const fs = parseFloat(cs.fontSize); const big = fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight) >= 700);
        const need = big ? 3 : 4.5; const rr = ratio(fg, bg);
        if (rr < need) out.push(`${rr.toFixed(2)} < ${need} ${el.tagName}.${el.className.toString().split(" ")[0]}「${s.slice(0, 16)}」 ${cs.color} on rgb(${bg.r},${bg.g},${bg.b})`);
      }
      return out;
    });
    for (const x of r) ng.push(`${p} @${w}: ${x}`);
  }
  await page.close();
}
await browser.close();
if (ng.length) { console.log("NG\n" + [...new Set(ng)].join("\n")); process.exit(1); }
console.log(`contrast: NG なし（${pages.length} ページ × 2 幅）`);
