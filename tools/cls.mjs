// 読み込み中に画面がずれないか（CLS）の点検。遅い回線・遅い CPU にして、書体があとから届く状況をつくる。全ページ × スマホと PC。
// 使い方: node tools/serve.mjs を立ち上げてから  PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome node tools/cls.mjs
//   0.05 を超えたら NG。2026-12-26：見出しに "palt" を付けていたため、書体が届いた瞬間に見出しの行が増え、作品ページで 0.22 ずれていた。
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4173";
const ROOT = new URL("../", import.meta.url).pathname;
const pages = [...readFileSync(ROOT + "dist/sitemap.xml", "utf8").matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
const LIMIT = Number(process.env.LIMIT || 0.05);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ng = [];
for (const [w, h, mobile] of [[412, 823, true], [1366, 768, false]]) {
  for (const u of pages) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await page.addInitScript(() => {
      window.__cls = 0; window.__src = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__cls += e.value; if (e.value > 0.01) window.__src.push((e.sources || []).map((s) => s.node && (s.node.tagName + "." + s.node.className)).slice(0, 2).join(",")); } }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(BASE + u, { waitUntil: "load" });
    await page.waitForTimeout(4500);
    const cls = await page.evaluate(() => window.__cls), src = await page.evaluate(() => window.__src);
    if (cls > LIMIT) ng.push(`${u} @${w}: CLS ${cls.toFixed(3)}（${src.join(" / ")}）`);
    await ctx.close();
  }
  process.stdout.write(`… ${w}px 済み\n`);
}
await browser.close();
if (ng.length) { console.log(`NG ${ng.length}`); ng.forEach((x) => console.log(x)); process.exit(1); }
console.log(`cls: NG なし（${pages.length} ページ × 2 画面、${LIMIT} 以下）`);
