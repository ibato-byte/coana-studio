// ビルド後の検査：リンク切れ・画像の有無・言葉の決まり。NG があれば build を止める。
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
const OUT = new URL("../dist/", import.meta.url).pathname;
const htmls = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") && htmls.push(p); } })(OUT);
const ng = [];
// 見た目の見張り（2026-12-27）：ぼかし（ガラス風）・ぼけた光の玉・グラデーションの文字を CSS に戻さない
{
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const [re, why] of [[/backdrop-filter/, "ぼかした半透明の面（ガラス風）"], [/filter:\s*blur\(|radial-gradient\(/, "ぼけた光の玉"], [/background-clip:\s*text|-webkit-text-fill-color/, "グラデーションの文字"], [/#(?:6366f1|8b5cf6|7c3aed|a855f7)/i, "紫のグラデーションの色"]]) if (re.test(css)) ng.push(`src/style.css: AI っぽい見た目が戻っている：${why}`);
}
// 公開の切り替わりの見張り（2026-12-30：新しいページに古い CSS が当たったまま保存され、本番が崩れた）：CSS はページの中に入れる／長く保存させない
for (const m of readFileSync(join(OUT, "_headers"), "utf8").matchAll(/Cache-Control:.*?max-age=(\d+)(.*)/g)) if (+m[1] > 3600 || /immutable/.test(m[2])) ng.push(`_headers: 長く保存させる設定が戻っている ${m[0]}`);
// 料金の食い違いの見張り（2026-12-30：トップの SNS は月5万円、サービスのページは月10万円のままだった）
{
  const J = (f) => JSON.parse(readFileSync(new URL("../content/" + f, import.meta.url), "utf8"));
  const w = J("site.json").what_we_do.items, sv = Object.fromEntries(J("services.json").items.map((x) => [x.slug, x]));
  const top = (k) => w.find((x) => x.key === k).price.join(""), amt = (t) => (t.match(/([\d.]+万)円/) || [])[1];
  if (amt(top("sns")) !== amt(sv.sns.price_line) || !sv.sns.plans.some((p) => p.price === sv.sns.price_line)) ng.push("SNS運用代行の料金が、トップとサービスのページで違う");
  if (amt(top("design")) !== amt(sv.web.price_line)) ng.push("LP の料金が、トップとサービスのページで違う");
  if (amt(top("system")) !== amt(sv.system.price_line)) ng.push("システム開発の最低料金が、トップとサービスのページで違う");
  // 「できること」の料金表（98,000円〜 の形）と、すぐ下のサービスごとの料金（9.8万円〜 の形）
  const row = Object.fromEntries(J("site.json").menu_price.items.flatMap((x) => x.rows)), yen = (t) => Number(t.replace(/\D/g, ""));
  const video = (top("design").match(/動画作成1本([\d.]+)万円/) || [])[1]; // トップの「動画作成1本1万円〜」と、料金表の動画2つ（2027-01-01）
  for (const n of ["リール動画・ショートムービー制作", "通常動画編集、字幕挿入等"]) if (!row[n] || yen(row[n].replace(/^1本/, "")) !== Math.round(video * 10000)) ng.push(`料金表の「${n}」（${row[n]}）が、トップの動画の料金（1本${video}万円〜）と違う`);
  if (sv.video.price_line !== `1本${video}万円〜`) ng.push(`「動画・アニメ制作」の料金（${sv.video.price_line}）が、トップ・料金表の動画の料金（1本${video}万円〜）と違う`);
  const all = (t) => [...t.matchAll(/([\d.]+)万円/g)].map((m) => Math.round(m[1] * 10000));
  for (const [n, k, i] of [["LP制作", "web", 0], ["Webサイト制作", "web", 1], ["SNS運用代行", "sns", 0], ["ロゴ制作", "design", 0], ["リール動画・ショートムービー制作", "video", 0], ["業務自動化", "system", 0], ["業務システム開発", "system", 1], ["生成AI導入", "ai", 0]])
    if (!row[n] || yen(row[n].replace(/^1本/, "")) !== all(sv[k].price_line)[i]) ng.push(`料金表の「${n}」（${row[n]}）が、サービスの料金（${sv[k].price_line}）と違う`);
}
// サービス一覧（/services/。2027-01-02）：7つのサービスが1回ずつ出て、名前が services.json と同じ／3列の名前が、料金表・トップの WHAT WE DO と同じ／お問い合わせの種別に、サービスの名前がそのままある
{
  const J = (f) => JSON.parse(readFileSync(new URL("../content/" + f, import.meta.url), "utf8"));
  const cards = J("site.json").service_menu.items.flatMap((x) => x.cards), sv = J("services.json").items, col = (k) => J("site.json")[k].items.map((x) => `${x.key}:${x.name}`).join("／"), types = J("site.json").contact.types;
  for (const k of ["menu_price", "what_we_do"]) if (col(k) !== col("service_menu")) ng.push(`3列の名前が、サービス一覧（${col("service_menu")}）と ${k}（${col(k)}）で違う`);
  for (const s of sv) if (!types.includes(s.name)) ng.push(`お問い合わせの種別に「${s.name}」がない`);
  for (const s of sv) { const c = cards.filter(([k]) => k === s.slug); if (c.length !== 1) ng.push(`サービス一覧に「${s.name}」が ${c.length} 回出ている`); else if (c[0][1].replace(/\|/g, "") !== s.name) ng.push(`サービス一覧の「${c[0][1]}」が、サービスの名前（${s.name}）と違う`); }
  for (const [k] of cards) if (!sv.some((s) => s.slug === k)) ng.push(`サービス一覧に、ないサービスがある：${k}`);
}
const BAD_WORDS = [/ゲーム・(?:<[^>]+>)*キャラクター制作/, /システム開発・(?:<[^>]+>)*AI活用/ /* 2027-01-02 オーナー決定で「ゲーム・アプリ制作」「システム開発・AI導入」にそろえた */, /架空|実在の(?:お店|商品|教室)では|作りもの/ /* 2027-01-01 オーナー指示「架空の、といった言葉はあえて言わなくていい」。「制作例」「見本」と書く */, /SNS運用支援/ /* サービス名は「SNS運用代行」にそろえる（2026-12-29・2027-01-01 オーナー決定。料金表の「SNS運用支援・代行」もそろえた） */, />\s*できること\s*(?:<|｜)/ /* メニュー・パンくず・title の名前は「サービス・料金」（2027-01-01 オーナー決定） */, /自社の/, /のご相談も。/, /まで。(?=<)/, /書き出し/, /上限/, /サーバーを借りない/, /COANA TOKYOで使っ/, /freee認定アドバイザー/, /デザイナーの/, /カンプ/, /しっかり/, /終わりにせず|終わりではなく/, /大切にしています/, /安心して/, /のではなく、|からでなく、/, /寄り添|伴走|ワンストップ|シームレス|最先端|革新的/, /——|──|—/]; // 「デザイナーの」「カンプ」：デザインも社内のメンバーがつくっている。外のデザイナーの絵を実装しただけに読める書き方をしない（2026-12-26 オーナー指摘）
for (const file of htmls) {
  const html = readFileSync(file, "utf8");
  const rel = file.slice(OUT.length - 1);
  if (!/<html lang="ja">/.test(html)) ng.push(`${rel}: lang`);
  const title = (html.match(/<title>(.*?)<\/title>/) || [])[1] || "";
  if (!title || title.length > 70) ng.push(`${rel}: title ${title.length}字`);
  if (/\{\{|undefined|\[object Object\]|NaN/.test(html)) ng.push(`${rel}: 空の値が残っている`);
  // AI っぽさの見張り（2026-12-27 オーナー指示「AI ぽさを取り除く」。一覧は docs/de-ai.md）
  for (const [re, why] of [
    [/class="lbl"|［ [^<］]{1,14} ］/, "見出しの上の小さな札（［ ラベル ］）"],
    [/class="(?:pill|pills)[ "]/, "丸い札（pill）"],
    [/class="idx"|<small>0\d<\/small>|POINT 0\d|工夫 0\d/, "飾りの番号"],
    [/data-clock|data-loader-n|class="cue"/, "飾りの時計・作りものの進み具合・「下へ」"],
    [/class="(?:pt|plan|plans|grid3|cta-ring)[ "]/, "同じ形のカード3枚・広がる輪"],
    [/[\u{1F300}-\u{1FAFF}\u2728\u2B50]/u, "絵文字"],
  ]) if (re.test(html.replace(/<script[\s\S]*?<\/script>/g, ""))) ng.push(`${rel}: AI っぽい部品が戻っている：${why}`);
  if (/<span class="idx">00<\/span>/.test(html)) ng.push(`${rel}: 作品の番号が 00（一覧にない作品を数えている）`); // 2026-12-26：サービスのページのカードが全部 00 だった
  for (const w of BAD_WORDS) if (w.test(html.replace(/<script[\s\S]*?<\/script>/g, ""))) ng.push(`${rel}: 使わない言葉 ${w}`);
  for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    const p = m[1];
    if (p.startsWith("//")) continue;
    const target = p.endsWith("/") ? join(OUT, p, "index.html") : join(OUT, p);
    if (!existsSync(target) && !existsSync(target + "/index.html")) ng.push(`${rel}: リンク先がない ${p}`);
  }
  for (const m of html.matchAll(/<img [^>]*>/g)) { if (!/alt="/.test(m[0])) ng.push(`${rel}: alt のない画像`); if (!/width="/.test(m[0]) || !/height="/.test(m[0])) ng.push(`${rel}: 大きさのない画像 ${m[0].slice(0, 60)}`); }
  { const m = html.match(/["\s,]\/images\/[\w\/.-]+\.(?:webp|svg|png|jpg)(?=["\s])/); if (m) ng.push(`${rel}: 画像の URL に中身のハッシュ（?v=）がない ${m[0].trim()}（差し替えても本番に古い画像が残る）`); }
  if (/href="\/assets\/style/.test(html) || !/<style>[\s\S]{20000,}?<\/style>/.test(html)) ng.push(`${rel}: CSS がページの中に入っていない`);
  const h1 = (html.match(/<h1[\s>]/g) || []).length; if (h1 !== 1) ng.push(`${rel}: h1 が ${h1} 個`);
  // 黄色の画像のヒーローで始まるページは、ヘッダーの色とブラウザの枠の色も最初から黄色用に（読み込みの幕が開いた直後、羽の色が黄色の地に沈んで見えなかった。2026-12-31）
  if (/<main[^>]*>\s*<section class="hero/.test(html) !== /<header class="hd hd-lemon"/.test(html) || /<header class="hd hd-lemon"/.test(html) !== html.includes('name="theme-color" content="#ffd11f"')) ng.push(`${rel}: ヒーローの地の色と、ヘッダー（hd-lemon）・theme-color が合っていない`);
  for (const must of ['property="og:image"', 'name="theme-color"', 'rel="icon"', 'rel="apple-touch-icon"', 'name="viewport"']) if (!html.includes(must)) ng.push(`${rel}: ${must} がない`);
  if (/class="serif"|Shippori/.test(html)) ng.push(`${rel}: 明朝の名残（serif／Shippori）が残っている`);
}
// 「つくったもの」から外した作品（works.json の unlisted。2026-12-31 オーナー指示）が、一覧やほかの作品のページに戻っていないか
for (const w of JSON.parse(readFileSync(new URL("../content/works.json", import.meta.url), "utf8")).items.filter((x) => x.unlisted))
  for (const f of htmls) { const rel = f.slice(OUT.length - 1); if (rel.startsWith("/works/") && !rel.startsWith(`/works/${w.slug}/`) && readFileSync(f, "utf8").includes(`/works/${w.slug}/`)) ng.push(`${rel}: 一覧から外した作品「${w.name}」が出ている`); }
if (ng.length) { console.error("NG\n" + ng.join("\n")); process.exit(1); }
console.log(`check OK (${htmls.length} pages)`);
