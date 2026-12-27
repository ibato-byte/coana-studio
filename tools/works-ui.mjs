// 作品まわりの操作の点検（2026-12-27）：画面写真を大きく見る・前後の作品・作品一覧のしぼり込み・ページをまたぐ切り替え。
// 使い方: node tools/serve.mjs を立ち上げてから  PLAYWRIGHT_MODULE=playwright-core CHROME_PATH=/usr/bin/google-chrome node tools/works-ui.mjs
// 見るもの：
//  ① 画面写真を押すと dialog が開く（ページは移らない）・画像が画面に収まる・説明が出る・うしろのページは動かない
//  ② → キーで次の画面、Esc で閉じる、閉じたら押した画面写真に戻る、閉じている間は中身のない画像を残さない
//  ③ 作品ページのいちばん下に、前後の作品と「一覧へ」がある（行き先がサイトの中にある）
//  ④ 作品一覧：種類を押すとその種類だけになる・URL に残る・読み込み直しても同じ・「すべて」で全部に戻る・横にはみ出さない
//  ⑤ 作品のカードを押すと作品ページに着く（切り替えに対応するブラウザは、着いたとき画面写真が隠れていない）
//  ⑥ トップのヒーローのボタン（つくったものを見る／相談する）が押せて、行き先に着く
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(process.env.PW_REQUIRE_FROM || import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.BASE || "http://localhost:4173";
const ROOT = new URL("../", import.meta.url).pathname;
const works = JSON.parse(readFileSync(ROOT + "content/works.json", "utf8"));
const items = works.items || works;
const shotPage = items.find((w) => !w.demo && !w.vertical && w.image_sp) || items.find((w) => !w.demo);
const ng = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
for (const [w, h, mobile] of [[1440, 900, false], [1264, 950, false], [390, 760, true]]) { // 1264×950：画像が幅いっぱいになり、矢印と重なりやすい大きさ
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  const tag = `@${w}`;
  page.on("pageerror", (e) => ng.push(`${tag} JS エラー: ${e.message}`));

  // ①② 大きく見る
  const url = `${BASE}/works/${shotPage.slug}/`;
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(1500);
  const zooms = await page.locator("a[data-zoom]").count();
  if (!zooms) ng.push(`${tag} /works/${shotPage.slug}/ に、大きく見られる画面写真がない`);
  else {
    await page.locator("a[data-zoom]").first().click();
    await page.waitForTimeout(700);
    const st = await page.evaluate(() => {
      const d = document.getElementById("lb"), i = d && d.querySelector("img");
      const r = i ? i.getBoundingClientRect() : null;
      return { open: Boolean(d && d.open), inView: r ? r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 100 : false, cap: d ? d.querySelector("figcaption").textContent.trim() : "", lock: getComputedStyle(document.documentElement).overflow, src: i ? i.getAttribute("src") : "" };
    });
    if (page.url() !== url) ng.push(`${tag} 画面写真を押すと、ページが移ってしまう（${page.url()}）`);
    if (!st.open) ng.push(`${tag} 画面写真を押しても、大きく見る画面が開かない`);
    if (!st.inView) ng.push(`${tag} 大きくした画像が画面に収まっていない`);
    if (!st.cap) ng.push(`${tag} 大きく見る画面に説明がない`);
    if (st.lock !== "hidden") ng.push(`${tag} 大きく見ている間、うしろのページが動く`);
    // 前後の矢印が、画像の上に重なっていない
    const over = await page.evaluate(() => { const i = document.querySelector("#lb img").getBoundingClientRect(); return [...document.querySelectorAll("#lb .lb-nav")].filter((b) => !b.hidden).some((b) => { const r = b.getBoundingClientRect(); return r.right > i.left + 1 && r.left < i.right - 1 && r.bottom > i.top + 1 && r.top < i.bottom - 1; }); });
    if (over) ng.push(`${tag} 大きく見る画面：前後の矢印が画像の上に重なっている`);
    if (zooms > 1) {
      await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(400);
      const src2 = await page.evaluate(() => document.querySelector("#lb img").getAttribute("src"));
      if (src2 === st.src) ng.push(`${tag} → キーで次の画面に進まない`);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ open: document.getElementById("lb").open, back: document.activeElement && document.activeElement.hasAttribute("data-zoom"), left: document.querySelectorAll("#lb img").length }));
    if (after.open) ng.push(`${tag} Esc で閉じない`);
    if (!after.back) ng.push(`${tag} 閉じたあと、押した画面写真に戻らない（キーボードの位置を見失う）`);
    if (after.left) ng.push(`${tag} 閉じている間も、中身のない画像が残っている`);
  }

  // ③ 前後の作品
  const pager = await page.evaluate(() => [...document.querySelectorAll(".pager a")].map((a) => a.getAttribute("href")));
  if (pager.length !== 3) ng.push(`${tag} 前後の作品の行き先が3つない（${pager.length}）`);
  for (const href of pager) { const r = await page.request.get(BASE + href); if (!r.ok()) ng.push(`${tag} 前後の作品の行き先が開けない: ${href}`); }

  // ④ しぼり込み
  await page.goto(`${BASE}/works/`, { waitUntil: "load" });
  await page.waitForTimeout(1200);
  const kinds = await page.evaluate(() => [...document.querySelectorAll("[data-filter] button")].map((b) => b.getAttribute("data-kind")));
  if (kinds.length < 2 || (await page.evaluate(() => document.querySelector("[data-filter]").hidden))) ng.push(`${tag} 作品一覧に、種類でしぼる行が出ていない`);
  const shown = () => page.evaluate(() => [...document.querySelectorAll("[data-filter-list] > .card")].filter((c) => !c.hidden).map((c) => c.getAttribute("data-group")));
  const all = (await shown()).length;
  for (const k of kinds.filter((x) => x !== "all")) {
    await page.locator(`[data-filter] button[data-kind="${k}"]`).click();
    await page.waitForTimeout(700);
    const s = await shown();
    if (!s.length || s.some((g) => g !== k)) ng.push(`${tag} 「${k}」を押しても、その種類だけにならない（${s.join(",")}）`);
    if (!page.url().endsWith(`?kind=${k}`)) ng.push(`${tag} 選んだ種類が URL に残らない（${page.url()}）`);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (sw > 1) ng.push(`${tag} しぼったあと、横にはみ出す（${sw}px）`);
    const alone = await page.evaluate(() => { const v = [...document.querySelectorAll("[data-filter-list] > .card")].filter((c) => !c.hidden); return v.length % 2 === 1 ? v[v.length - 1].classList.contains("is-alone") : !document.querySelector(".is-alone"); });
    if (!alone) ng.push(`${tag} 「${k}」：最後の1つの幅の扱いが合っていない`);
  }
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(900);
  const last = kinds[kinds.length - 1];
  if ((await shown()).some((g) => g !== last)) ng.push(`${tag} 読み込み直すと、選んだ種類が外れる`);
  await page.locator('[data-filter] button[data-kind="all"]').click();
  await page.waitForTimeout(700);
  if ((await shown()).length !== all) ng.push(`${tag} 「すべて」で全部に戻らない`);

  // ⑤ カードから作品ページへ
  const card = page.locator("[data-filter-list] > .card").first();
  const href = await card.getAttribute("href");
  await card.click();
  await page.waitForURL(BASE + href, { timeout: 5000 }).catch(() => ng.push(`${tag} 作品のカードを押しても作品ページに着かない`));
  await page.waitForTimeout(900);
  const hidden = await page.evaluate(() => { const f = document.querySelector(".work .shots .frame"); if (!f) return false; const cs = getComputedStyle(f); return document.documentElement.classList.contains("vt") && cs.clipPath !== "none"; });
  if (hidden) ng.push(`${tag} つながって着いたのに、画面写真が幕で隠れている`);
  // ⑥ トップのヒーロー：ボタン2つが見えていて、上に別の部品が重なっておらず、押すと行き先に着く
  //    （2026-12-28：ヒーローを画像＋ボタンに差し替えた。絵や文字の層がボタンの上に重なると、見えているのに押せなくなる）
  for (const [label, dest] of [["つくったものを見る", "/works/"], ["相談する", "/contact/"]]) {
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await page.waitForTimeout(3000);
    const b = await page.evaluate((label) => {
      const el = [...document.querySelectorAll(".hero-cta a.btn")].find((a) => a.textContent.trim() === label);
      if (!el) return null;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return { x, y, href: el.getAttribute("href"), hit: Boolean(top && top.closest("a") === el), inView: r.top >= 0 && r.bottom <= innerHeight };
    }, label);
    if (!b) { ng.push(`${tag} ヒーローに「${label}」のボタンがない`); continue; }
    if (b.href !== dest) ng.push(`${tag} ヒーローの「${label}」の行き先が ${b.href}（${dest} のはず）`);
    if (!b.inView) ng.push(`${tag} ヒーローの「${label}」が最初の画面に収まっていない`);
    if (!b.hit) { ng.push(`${tag} ヒーローの「${label}」の上に別の部品が重なっていて押せない`); continue; }
    if (mobile) await page.touchscreen.tap(b.x, b.y); else await page.mouse.click(b.x, b.y);
    await page.waitForURL(BASE + dest, { timeout: 5000 }).catch(() => ng.push(`${tag} ヒーローの「${label}」を押しても ${dest} に着かない`));
  }
  await ctx.close();
}
await browser.close();
if (ng.length) { console.log("works-ui: NG\n" + [...new Set(ng)].map((x) => " - " + x).join("\n")); process.exit(1); }
console.log("works-ui: ALL OK（大きく見る・前後の作品・しぼり込み・切り替え。PC とスマホ）");
