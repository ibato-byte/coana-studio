// 文の終わりの1〜2字だけが次の行に落ちていないかの点検（「〜し／ます。」「〜したい／会社」）。全ページ × 幅。
// 使い方: node tools/serve.mjs を立ち上げてから  PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome node tools/orphans.mjs
//   WIDTHS=390,1440 で絞れる。直し方：本文は build.mjs の noWidow（終わりの4字を .nb で固める）が面倒を見る。
//   拾われたら、その文を出している所が noWidow の対象（字だけの p・li の中の span・h3・dd・summary の中の span）から外れていないかを見る。
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4173";
const ROOT = new URL("../", import.meta.url).pathname;
const pages = [...readFileSync(ROOT + "dist/sitemap.xml", "utf8").matchAll(/<loc>https?:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
const widths = (process.env.WIDTHS || "320,360,390,414,768,1024,1440").split(",").map(Number);
const FREEZE = `*,*::before,*::after{animation:none!important;transition:none!important}.loader{display:none!important}.js .split .ch{opacity:1!important;transform:none!important}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const found = {};
for (const w of widths) {
  const page = await browser.newPage({ viewport: { width: w, height: 900 } });
  for (const u of pages) {
    await page.goto(BASE + u, { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.addStyleTag({ content: FREEZE });
    await page.waitForTimeout(100);
    const r = await page.evaluate((MAXTAIL) => {
      const out = [];
      for (const el of document.querySelectorAll("main p, main li, main h1, main h2, main h3, main summary, .cta p, .cta h2, .hero p")) {
        if (el.closest(".demo-mount,[hidden],.visually-hidden,details:not([open]) .faq-a,.frame") || el.querySelector("p,li,h1,h2,h3")) continue;
        const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden") continue;
        const lines = {}; let total = 0, t;
        const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while ((t = tw.nextNode())) {
          if (t.parentElement.closest(".visually-hidden,.idx,svg,small,[aria-hidden=\"true\"]")) continue;
          const s = t.textContent;
          for (let i = 0; i < s.length; i++) {
            if (!s[i].trim()) continue;
            const rg = document.createRange(); rg.setStart(t, i); rg.setEnd(t, i + 1);
            const rc = rg.getBoundingClientRect(); if (rc.width < 1) continue;
            const k = Math.round(rc.bottom / 6); (lines[k] = lines[k] || []).push(s[i]); total++;
          }
        }
        const ks = Object.keys(lines).map(Number).sort((a, b) => a - b);
        if (ks.length < 2 || total < 8) continue;
        const last = lines[ks[ks.length - 1]];
        if (last.filter((c) => !/[、。！？）」]/.test(c)).length <= MAXTAIL) out.push(`${el.tagName}｜…${lines[ks[ks.length - 2]].slice(-6).join("")}／${last.join("")}`);
      }
      return out;
    }, Number(process.env.MAXTAIL || 2));
    for (const x of r) (found[x] = found[x] || []).push(`${u}@${w}`);
  }
  await page.close();
  process.stdout.write(`… ${w}px 済み\n`);
}
// 動きを減らす設定（iPhone の「視差効果を減らす」）でも、見出しが語ごとにまとまっているか。まとまっていないと「かか／らない」のように語の途中で折れる（2027-01-01）
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }), page = await ctx.newPage();
  for (const u of pages) {
    await page.goto(BASE + u, { waitUntil: "load" }); await page.waitForTimeout(200);
    for (const x of await page.evaluate(() => [...document.querySelectorAll(".split:not(.is-split)")].map((e) => e.textContent.trim().slice(0, 12)))) (found[`動きを減らす設定で、見出し「${x}」が語ごとにまとまっていない`] = found[`動きを減らす設定で、見出し「${x}」が語ごとにまとまっていない`] || []).push(`${u}@390`);
  }
  await ctx.close();
}
await browser.close();
const keys = Object.keys(found);
if (keys.length) { console.log(`NG ${keys.length}`); for (const k of keys) console.log(`${k}  ← ${found[k].slice(0, 4).join(" ")}${found[k].length > 4 ? ` ほか${found[k].length - 4}` : ""}`); process.exit(1); }
console.log(`orphans: NG なし（${pages.length} ページ × ${widths.length} 幅）`);
