// ビルド後の検査：リンク切れ・画像の有無・言葉の決まり。NG があれば build を止める。
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
const OUT = new URL("../dist/", import.meta.url).pathname;
const htmls = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") && htmls.push(p); } })(OUT);
const ng = [];
const BAD_WORDS = [/自社の/, /のご相談も。/, /まで。(?=<)/, /書き出し/, /上限/, /サーバーを借りない/, /COANA TOKYOで使っ/, /freee認定アドバイザー/, /デザイナーの/, /カンプ/]; // 「デザイナーの」「カンプ」：デザインも社内のメンバーがつくっている。外のデザイナーの絵を実装しただけに読める書き方をしない（2026-12-26 オーナー指摘）
for (const file of htmls) {
  const html = readFileSync(file, "utf8");
  const rel = file.slice(OUT.length - 1);
  if (!/<html lang="ja">/.test(html)) ng.push(`${rel}: lang`);
  const title = (html.match(/<title>(.*?)<\/title>/) || [])[1] || "";
  if (!title || title.length > 70) ng.push(`${rel}: title ${title.length}字`);
  if (/\{\{|undefined|\[object Object\]|NaN/.test(html)) ng.push(`${rel}: 空の値が残っている`);
  if (/<span class="idx">00<\/span>/.test(html)) ng.push(`${rel}: 作品の番号が 00（一覧にない作品を数えている）`); // 2026-12-26：サービスのページのカードが全部 00 だった
  for (const w of BAD_WORDS) if (w.test(html.replace(/<script[\s\S]*?<\/script>/g, ""))) ng.push(`${rel}: 使わない言葉 ${w}`);
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    const p = m[1];
    if (p.startsWith("//")) continue;
    const target = p.endsWith("/") ? join(OUT, p, "index.html") : join(OUT, p);
    if (!existsSync(target) && !existsSync(target + "/index.html")) ng.push(`${rel}: リンク先がない ${p}`);
  }
  for (const m of html.matchAll(/<img [^>]*>/g)) { if (!/alt="/.test(m[0])) ng.push(`${rel}: alt のない画像`); if (!/width="/.test(m[0]) || !/height="/.test(m[0])) ng.push(`${rel}: 大きさのない画像 ${m[0].slice(0, 60)}`); }
  const h1 = (html.match(/<h1[\s>]/g) || []).length; if (h1 !== 1) ng.push(`${rel}: h1 が ${h1} 個`);
  for (const must of ['property="og:image"', 'name="theme-color"', 'rel="icon"', 'rel="apple-touch-icon"', 'name="viewport"']) if (!html.includes(must)) ng.push(`${rel}: ${must} がない`);
  if (/class="serif"|Shippori/.test(html)) ng.push(`${rel}: 明朝の名残（serif／Shippori）が残っている`);
}
if (ng.length) { console.error("NG\n" + ng.join("\n")); process.exit(1); }
console.log(`check OK (${htmls.length} pages)`);
