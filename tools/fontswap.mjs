// 見出しの書体（Dela Gothic One）が届く前（代わりの書体）と届いた後で、見出しの行数・ページの高さが変わらないかの点検。
// 変わると、書体が届いた瞬間に画面がずれる（CLS）。全ページ × 幅で、書体を遮った表示と通常の表示を比べる。
// 使い方: node tools/serve.mjs を立ち上げてから  PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome node tools/fontswap.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4173";
const ROOT = new URL("../", import.meta.url).pathname;
const pages = [...readFileSync(ROOT + "dist/sitemap.xml", "utf8").matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
const widths = (process.env.WIDTHS || "320,360,390,414,768,1024,1280,1366,1440,1920").split(",").map(Number);
const FREEZE = `*,*::before,*::after{animation:none!important;transition:none!important}.loader{display:none!important}.js .split .ch{opacity:1!important;transform:none!important}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const measure = async (page, u) => {
  await page.goto(BASE + u, { waitUntil: "load" });
  await page.waitForTimeout(350);
  await page.addStyleTag({ content: FREEZE });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(80);
  return page.evaluate(() => [...document.querySelectorAll("h1,h2,h3,.big,.steps strong,.ft-wm,.idx")].filter((el) => !el.closest(".demo-mount,[hidden],.menu")).map((el) => { const r = el.getBoundingClientRect(); return { t: (el.textContent || "").trim().slice(0, 14), h: Math.round(r.height), y: Math.round(r.top + scrollY) }; }));
};
const ng = [];
for (const w of widths) {
  const a = await browser.newPage({ viewport: { width: w, height: 900 } });
  await a.route(/dela-gothic|Dela\+Gothic|delagothic/i, (r) => r.abort());
  const b = await browser.newPage({ viewport: { width: w, height: 900 } });
  for (const u of pages) {
    const [fa, fb] = [await measure(a, u), await measure(b, u)];
    const bad = [];
    for (let i = 0; i < Math.min(fa.length, fb.length); i++) if (Math.abs(fa[i].h - fb[i].h) > 6) bad.push(`「${fb[i].t}」高さ ${fa[i].h}→${fb[i].h}`);
    if (bad.length) ng.push(`${u} @${w}: ${bad.slice(0, 3).join(" / ")}${bad.length > 3 ? ` ほか${bad.length - 3}` : ""}`);
  }
  await a.close(); await b.close();
  process.stdout.write(`… ${w}px 済み\n`);
}
await browser.close();
// 端末ごとに代わりの書体が違うので 0 にはならない。数か所（境目ちょうどの幅）は許し、まとまって出たら NG（例：見出しに "palt" を戻すと 49 か所）
const LIMIT = Number(process.env.LIMIT || 8);
ng.forEach((x) => console.log(x));
if (ng.length > LIMIT) { console.log(`NG ${ng.length}（${LIMIT} か所まで）`); process.exit(1); }
console.log(`fontswap: ${ng.length} か所（${LIMIT} か所まで可。${pages.length} ページ × ${widths.length} 幅）`);
