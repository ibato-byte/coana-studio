// COANA STUDIO のサイトを dist/ に書き出す。依存パッケージなし（node build.mjs）。
// 文言は content/*.json、見た目は src/style.css、動きは src/main.js。public/ はそのまま dist/ に写す。
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";

const ROOT = dirname(new URL(import.meta.url).pathname);
const OUT = join(ROOT, "dist");
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const site = read("content/site.json");
const works_meta = read("content/works.json");
const works = works_meta.items;
const services = read("content/services.json").items;
const css = readFileSync(join(ROOT, "src/style.css"), "utf8");
const js = readFileSync(join(ROOT, "src/main.js"), "utf8");
// CSS はページの中に直接入れる（2026-12-30：公開の切り替わりの1〜2分に「新しいページ＋古い CSS」が組み合わさり、古い CSS が新しい URL のまま保存されて本番が崩れた。別ファイルに戻さない）。
// コメントと行頭の空白・改行だけ取る（calc() の中の空白などには触らない）
const cssMin = css.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
const BUILD = new Date().toISOString().slice(0, 10);
// キャッシュの鍵は中身のハッシュ（日付だけだと、同じ日に2回出したとき古い CSS が使われる＝2026-12-26 に本番が崩れた）
const VER = createHash("sha1").update(js).digest("hex").slice(0, 10);
const demoFiles = ["public/assets/demo/demo.js", "public/assets/demo/demo.css"].map((p) => join(ROOT, p));
const DVER = demoFiles.every(existsSync) ? createHash("sha1").update(demoFiles.map((p) => readFileSync(p)).join("")).digest("hex").slice(0, 10) : BUILD;
const MARK = readFileSync(join(ROOT, "public/images/brand/mark.svg"), "utf8").replace(/<svg /, '<svg aria-hidden="true" focusable="false" ');
const LOCAL_FONTS = process.env.LOCAL_FONTS || ""; // 手元の検査用：fontsource のフォルダを指すと Google Fonts を読まない

const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nl = (s = "") => esc(s).replace(/\n/g, "<br>");
// 画像の候補（-800.webp があれば srcset を付ける。横長の画面写真だけ）
import { existsSync as _ex } from "node:fs";
// 見出しの折り返し位置：works.json の `wrap`（「|」で区切る）があればそこだけで折る。なければ名前のまま
const nameHtml = (w) => (w.wrap ? w.wrap.split("|").map(esc).join('<span class="brk"></span><wbr>') : esc(w.name)); // .brk はスマホの h1 でだけ必ず折る（書体が届く前後で行数が変わらないように）
// 料金の行：「／」の区切りでだけ折る（金額の途中で折れないように）
const priceHtml = (line = "", note = "") => String(line).split("／").map((p, i, a) => `<span class="nb">${esc(p)}${i === a.length - 1 && note ? `<small>${esc(note)}</small>` : ""}</span>`).join("／<wbr>");
// 「・」「／」で区切った語の並び：区切りの後ろでだけ折る（CSS は keep-all。語の途中で折らない）
const dots = (t = "") => esc(t).replace(/([・／])/g, "$1<wbr>");
const srcset = (src, sizes) => { const small = src.replace(/\.webp$/, "-800.webp"); return _ex(join(ROOT, "public", small)) ? ` srcset="${small} 800w, ${src} 1600w" sizes="${sizes}"` : ""; };
// 見出しの中の一語だけ色を変える（<em>）。mark が本文にないときはそのまま

// 文の終わりの1〜2字だけが次の行に落ちないように、終わりの4字（＋句読点）を折り返さない塊にする（<span class="nb">）。
// 字だけの p・li の中の span・h3・dd・summary の中の span が対象。JS で字を分ける見出し（.split・.big）は main.js が同じことをする。
const nbTail = (t) => {
  const m = t.match(/^([\s\S]*?)([^\s、。，．！？!?）」』]{1,4})([、。，．！？!?）」』]*)$/);
  if (!m || !m[1] || m[1].length < 6 || /&[a-z#0-9]*$/i.test(m[1]) || /[&;]/.test(m[2])) return t;
  return `${m[1]}<span class="nb">${m[2]}${m[3]}</span>`;
};
const noWidow = (html) => html
  .replace(/(<(p|h3|dd|figcaption)(?:\s[^>]*)?>)([^<]{10,})(<\/\2>)/g, (all, open, tag, text, close) => (/class="[^"]*(split|big|visually-hidden)/.test(open) ? all : open + nbTail(text) + close))
  // li の中の span は、チェックの印（svg）の直後のもの＝箇条書きの文だけ。札や番号つきの手順など、span 自体に飾りがある所には入れない
  // （2026-12-26：「しくみ」の札の中に入り、札が二重になって本番に出た）
  .replace(/(<li><span>)([^<]{10,})(<\/span>\s*<\/li>)/g, (all, open, text, close) => open + nbTail(text) + close)
  .replace(/(<span>)([^<]{10,})(<\/span>\s*<svg class="i")/g, (all, open, text, close) => open + nbTail(text) + close);

// 画像の width／height は実物の大きさを書く（書き間違えると、読み込み前に確保する場所の形がずれる）。webp のヘッダーから読む
const _sizeCache = {};
const imgSize = (src) => {
  if (src in _sizeCache) return _sizeCache[src];
  let r = null;
  try {
    const buf = readFileSync(join(ROOT, "public", src));
    const tag = buf.toString("ascii", 12, 16);
    if (tag === "VP8 ") r = [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    else if (tag === "VP8L") { const n = buf.readUInt32LE(21); r = [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
    else if (tag === "VP8X") r = [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
  } catch (e) { /* 読めなければ書いてある値のまま */ }
  return (_sizeCache[src] = r);
};
const realSizes = (html) => html.replace(/<img([^>]*?)src="(\/images\/[^"]+\.webp)"([^>]*?)>/g, (all, a, src, c) => {
  const s = imgSize(src); if (!s) return all;
  const fix = (t) => t.replace(/\swidth="\d+"/, "").replace(/\sheight="\d+"/, "");
  return `<img${fix(a)}src="${src}"${fix(c)} width="${s[0]}" height="${s[1]}">`;
});

// 日本語の文を「文節」の切れ目でだけ折る（Google の BudouX。build のときだけ使う。入っていなければ今までどおり）。
// 文節の間に <wbr> を入れ、<span class="bx">（keep-all）で包む。語の途中の折れ（「問い合／わせ」「デザイ／ン」）と、終わりの1〜2字だけの行がなくなる。
let _bx = null;
try { const { loadDefaultJapaneseParser } = await import("budoux"); _bx = loadDefaultJapaneseParser(); } catch (e) { console.warn("budoux がないので、文節での折り返しは付けない"); }
const _phr = (t) => {
  if (!_bx) return null;
  // 実体参照（&amp; など）を割らないよう、元の文で分けてから esc する。「・」「／」の後ろも切れ目にする
  return _bx.parse(t).flatMap((p) => p.split(/(?<=[・／])/)).filter(Boolean);
};
const jp = (raw) => { const ps = _phr(raw);
  // 終わりの文節が1〜2字（「相談」「改善」）なら前の文節とつなげて、2字だけの行を作らない
  let tail = "";
  if (ps && ps.length > 1 && ps[ps.length - 1].replace(/[、。，．！？!?）」』]/g, "").length <= 2) { const last = ps.pop(); tail = `<span class="nb">${esc(ps.pop() + last)}</span>`; }
  if (!ps) return null;
  if (!ps.length) return tail ? `<span class="bx">${tail}</span>` : null;
  return ps.length + (tail ? 1 : 0) > 1 ? `<span class="bx">${ps.map(esc).join("<wbr>")}${tail ? "<wbr>" + tail : ""}</span>` : null; };
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
// できあがった HTML の「字だけの要素」に文節の切れ目を入れる。JS が字を分ける見出し（.split・.big）と、読み上げ用の隠し文は除く
const phrase = (html) => {
  if (!_bx) return html;
  const wrap = (open, text, close, all) => { if (/class="[^"]*(split|big|visually-hidden|crumb|idx|clock)/.test(open) || text.trim().length < 7) return all; const h = jp(unesc(text)); return h ? open + h + close : all; };
  return html
    .replace(/(<(p|h2|h3|dd|strong|figcaption|li)(?:\s[^>]*)?>)([^<]{7,})(<\/\2>)/g, (all, open, tag, text, close) => wrap(open, text, close, all))
    .replace(/(<li><span>)([^<]{7,})(<\/span>\s*<\/li>)/g, (all, open, text, close) => wrap(open, text, close, all))
    .replace(/(<span>)([^<]{7,})(<\/span>\s*<svg class="i")/g, (all, open, text, close) => wrap(open, text, close, all))
    .replace(/(<span class="fl-t">)([^<]{7,})(<\/span>)/g, (all, open, text, close) => wrap(open, text, close, all));
};
const em = (s = "", mark = "") => { const h = nl(s); const m = esc(mark); return mark && h.includes(m) ? h.replace(m, `<em>${m}</em>`) : h; };
const listed = works.filter((w) => !w.unlisted); // 「つくったもの」の一覧・前後の作品・「ほかの作品」に出すもの（works.json の unlisted は、サービスのページからだけ見られる）
const workBy = Object.fromEntries(works.map((w) => [w.slug, w]));
const serviceBy = Object.fromEntries(services.map((s) => [s.slug, s]));

/* ───────── 共通の部品 ───────── */
const icon = {
  arrow: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  ext: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  menu: '<svg viewBox="0 0 20 14" width="18" height="13" aria-hidden="true"><path d="M1 1h18M1 7h18M1 13h18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>',
  close: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>',
  down: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v11M5 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16V5M5 10l5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  play: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
};

const logo = (cls = "") => `<a class="logo ${cls}" href="/" aria-label="COANA STUDIO トップ">${MARK}<span class="wm">COANA STUDIO</span></a>`;
const header = (path) => `
<header class="hd${path === "/" || path === "/services/" ? " hd-lemon" : ""}">
  <div class="wrap hd-in">
    ${logo()}
    <nav class="nav" aria-label="サイト内">
      ${site.nav.map((n) => `<a href="${n.href}"${path !== "/" && path.startsWith(n.href.replace(/#.*$/, "")) && n.href !== "/#flow" ? ' aria-current="page"' : ""}><span>${esc(n.label)}</span></a>`).join("")}
    </nav>
    <div class="hd-r">
      <a class="btn btn-s hd-cta" href="/contact/">相談する</a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" aria-label="メニューを開く"><span class="bar"></span><span class="bar"></span></button>
    </div>
  </div>
</header>
<div class="menu" id="menu" hidden>
  <div class="wrap menu-top">
    ${logo()}
    <button class="menu-close" type="button" aria-label="メニューを閉じる">${icon.close}</button>
  </div>
  <nav class="wrap" aria-label="メニュー">
    <ul class="menu-list">
      ${site.nav.map((n, i) => `<li><a href="${n.href}"><span>${esc(n.label)}</span>${icon.arrow}</a></li>`).join("")}
      <li><a href="/contact/"><span>相談する</span>${icon.arrow}</a></li>
    </ul>
  </nav>
  <div class="wrap menu-foot">
    <div class="btns"><a class="btn btn-n" href="/contact/">お問い合わせフォーム</a><a class="btn btn-line" href="${site.line_url}" target="_blank" rel="noopener">LINEで相談</a></div>
    <p class="menu-note">運営：${esc(site.operator.name)}</p>
  </div>
</div>`;

// 相談の帯（2026-12-30 オーナー指示）：左に見出しと一文、右にボタン2つ。大きなロゴは置かない。上のふちはなめらかな波（src/style.css の .cta::before）
const cta = () => `
<section class="cta" id="contact-cta" data-theme="dark" aria-labelledby="cta-title">
  <div class="wrap cta-in">
    <div class="cta-txt">
      <h2 id="cta-title">${em(site.cta.title, site.cta.title_mark)}</h2>
      <p>${esc(site.cta.text)}</p>
    </div>
    <div class="btns">
      <a class="btn btn-y" href="/contact/">${esc(site.cta.form_label)}</a>
      <a class="btn btn-line" href="${site.line_url}" target="_blank" rel="noopener">${esc(site.cta.line_label)}</a>
    </div>
  </div>
</section>`;

const footer = () => `
<footer class="ft" data-theme="light">
  <div class="wrap ft-in">
    <div class="ft-top">
      <p class="ft-tag">${esc(site.footer.tagline)}</p>
      <nav class="ft-nav" aria-label="フッター">
        <a href="/works/">つくったもの</a><a href="/services/">サービス・料金</a><a href="/about/">スタジオについて</a><a href="/contact/">お問い合わせ</a><a href="${site.operator.privacy}">プライバシーポリシー</a><a href="${site.operator.url}">coana.co.jp</a>
      </nav>
    </div>
    <div class="ft-copy">
      <span>運営：<a href="${site.operator.url}">${esc(site.operator.name)}</a></span>
      <a class="totop" href="#main" data-totop>${esc(site.footer.totop)} ${icon.up}</a>
    </div>
  </div>
</footer>`;

// 料金：金額は大きく、かっこの添え書きは小さく（「9.8万円〜（一括）」→ 9.8万円〜 ＋ 一括）
const ratePrice = (t) => { const m = String(t).match(/^([^（]+)（(.+)）$/); return m ? `<b>${esc(m[1])}</b><small>${esc(m[2])}</small>` : `<b>${esc(t)}</b>`; };
const secHead = (title, lead = "", tag = "h2", label = "") => `
<div class="sec-head">
  <div><${tag} class="split">${esc(title)}</${tag}></div>
  ${lead ? `<p>${esc(lead)}</p>` : ""}
</div>`;

// 作品ページの「結果」：「何が　前 → 後」の形なら、数字を大きく、後の値にしるしを付ける（結果がいちばん目に入るように）
const resultHtml = (t) => {
  const m = /^(.*?)\s+(\S+)\s*→\s*(\S+)$/.exec(String(t));
  return m ? `<span class="res-what">${esc(m[1])}</span><span class="res-num"><span>${esc(m[2])}</span><span class="res-arrow" aria-hidden="true">→</span><span class="visually-hidden">から</span><b>${esc(m[3])}</b></span>` : esc(t);
};
// tall：縦長の枠（トップの「つくったもの」の中央）では、横長の画面を切らずに、スマホの画面を上から見せる
const workCard = (w, { h = "h3", cls = "", tall = false } = {}) => {
  const img = tall && w.image_sp && !w.vertical
    ? `<div class="frame"><img src="${w.image_sp}" alt="${esc(w.alt)}" class="from-top" loading="lazy" width="600" height="1300" decoding="async"></div>`
    : w.vertical
    ? `<div class="frame frame-dark"><img src="${w.image}" alt="${esc(w.alt)}" class="tall" loading="lazy" width="540" height="960"><img src="${w.image_sp}" alt="" class="tall" loading="lazy" width="540" height="960"></div>`
    : `<div class="frame"><img src="${w.image}"${srcset(w.image, "(max-width: 760px) 92vw, (max-width: 1000px) 60vw, 40vw")} alt="${esc(w.alt)}" loading="lazy" width="1600" height="1000" decoding="async"></div>`;
  return `
<a class="card${cls ? " " + cls : ""}" href="/works/${w.slug}/">
  ${img}
  <div class="card-row"><${h}>${nameHtml(w)}</${h}><span class="kind">${esc(w.status || w.kind)}</span></div>
  <p>${jp(w.summary) || nbTail(esc(w.summary))}<span class="scope">${dots(w.scope)}</span></p>
</a>`;
};

// できること：左に名前と説明（PC では画面に付いてくる）、右に作品の画面
const serviceRow = (s, { h = "h3" } = {}) => {
  // services.json の art_sheet が true なら、最初の作品の「場面の一覧」（works.json の sheet）を画面にする（同じ札が隣の章と並ばないように）
  const ws = s.works.map((k) => workBy[k]).filter(Boolean).map((w, i) => (i === 0 && s.art_sheet && w.sheet ? w : { ...w, sheet: null }));
  const art = (w, extra = "") => w.sheet
    ? `<a class="frame${extra}" href="/works/${w.slug}/" aria-label="${esc(w.name)}"><img src="${w.sheet}"${srcset(w.sheet, "(max-width: 1000px) 92vw, 56vw")} alt="${esc(w.sheet_alt || w.alt)}" loading="lazy" width="1600" height="1000" decoding="async"></a>`
    : w.vertical
    ? `<a class="frame frame-dark${extra}" href="/works/${w.slug}/" aria-label="${esc(w.name)}"><img src="${w.image}" alt="${esc(w.alt)}" class="tall" loading="lazy" width="540" height="960"><img src="${w.image_sp}" alt="" class="tall" loading="lazy" width="540" height="960"></a>`
    : `<a class="frame${extra}" href="/works/${w.slug}/" aria-label="${esc(w.name)}"><img src="${w.image}"${srcset(w.image, "(max-width: 1000px) 92vw, 56vw")} alt="${esc(w.alt)}" loading="lazy" width="1600" height="1000" decoding="async"></a>`;
  const tags = (s.plans.length ? s.plans.map((p) => p.name) : s.why.map((p) => p.name)).slice(0, 4);
  return `
<div class="svc-row" id="svc-${s.slug}">
  <div class="svc-side">
    <${h}><a href="/services/${s.slug}/">${nameHtml(s)}</a></${h}>
    <p>${esc(s.short)}</p>
    <p class="svc-menu">${tags.map((t, i) => `<span class="nb">${esc(t)}${i < tags.length - 1 ? "／" : ""}</span>`).join("<wbr>")}</p>
    <span class="price">${priceHtml(s.price_line, s.price_note)}</span>
    <a class="link" href="/services/${s.slug}/">くわしく見る ${icon.arrow}</a>
  </div>
  <div class="svc-art">
    ${ws[0] ? `<div class="svc-main">${art(ws[0])}<span class="cap">${esc(ws[0].name)}</span></div>` : ""}
    ${ws[1] ? art(ws[1], " second") : ""}
  </div>
</div>`;
};
// 地はヘッダーと同じクリーム（2026-12-31 オーナー指示。前の黄色の面・上の曲線から変更）
// 見出し「できること」と一文は、同日のオーナー指示で外した（下の SVC_HERO のヒーローに差し替え）
const servicesBlock = () => `
<section class="sec svc-index" id="services" data-theme="light">
  <div class="wrap">
    <div class="svc-rows">${services.map((s) => serviceRow(s, { h: "h2" })).join("")}</div>
  </div>
</section>`;

// 進め方。トップ（top）だけ、見出しを WHAT WE DO と同じ作り（大きな英字＋日本語の一文、右揃え）にする（2026-12-30 オーナー指示）。サービスなどのページは、ほかの見出しとそろう今までの形
const flow = (top = false) => `
<section class="sec${top ? " sec-flow" : ""}" id="flow" data-theme="light">
  <div class="wrap">
    ${top ? `<h2 class="wwd-title pf-title fade"><img src="/images/what-we-do/project-flow.svg" alt="${esc(site.flow.title)}" width="934" height="94" loading="lazy" decoding="async"></h2>
    <p class="wwd-lead pf-lead fade" style="--i:1">${esc(site.flow.lead)}</p>` : secHead("進め方", "", "h2", "ご相談から公開まで")}
    <svg class="steps-line" viewBox="0 0 1000 2" preserveAspectRatio="none" aria-hidden="true"><path d="M0 1H1000" stroke="currentColor" stroke-width="2" pathLength="1"/></svg>
    <ol class="steps">
      ${site.flow.steps.map((s, i) => `<li style="--i:${i}"><span class="step-n">${i + 1}</span><strong>${esc(s.name)}</strong><p>${esc(s.text)}</p></li>`).join("")}
    </ol>
  </div>
</section>`;

const page = ({ path, title, description, body, type = "WebPage", image = "/og-image.jpg", jsonld = null, noindex = false, demo = false, sans = false }) => {
  const url = site.url + path;
  const hero = { "/": HERO, "/services/": SVC_HERO }[path]; // 黄色の画像のヒーローがあるページ：先に読み込む・ブラウザの枠の色も黄色に
  const fullTitle = path === "/" ? `${site.brand}｜LP・Webサイト制作・業務システム開発・SNS運用・動画・ゲーム制作` : `${title}｜${site.brand}`;
  const ogTitle = path === "/" ? `${site.brand}｜${site.tagline.replace(/\n/g, "")}` : fullTitle;
  const ld = [
    { "@context": "https://schema.org", "@type": "Organization", name: site.brand, url: site.url, logo: site.url + "/icon-512.png", parentOrganization: { "@type": "Organization", name: site.operator.name, url: site.operator.url }, sameAs: [site.operator.url] },
    { "@context": "https://schema.org", "@type": type, name: title, url, description, isPartOf: { "@type": "WebSite", name: site.brand, url: site.url } },
    ...(jsonld ? [jsonld] : []),
    ...(path !== "/" && path !== "/404" ? [{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: site.brand, item: site.url + "/" }, ...path.split("/").filter(Boolean).map((seg, i, arr) => ({ "@type": "ListItem", position: i + 2, name: i === arr.length - 1 ? title : ({ works: "つくったもの", services: "サービス・料金" }[seg] || seg), item: site.url + "/" + arr.slice(0, i + 1).join("/") + "/" }))] }] : []),
  ];
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="format-detection" content="telephone=no">
<meta name="color-scheme" content="light">
<meta name="author" content="COANA TOKYO合同会社">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="${site.brand}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url}${image}">
<meta property="og:locale" content="ja_JP">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${site.url}${image}">
${hero ? `<link rel="preload" as="image" href="${hero.title}" type="image/svg+xml" fetchpriority="high">
<link rel="preload" as="image" href="${hero.art}" imagesrcset="${hero.art_small} ${hero.w / 2}w, ${hero.art} ${hero.w}w" imagesizes="${hero.sizes}" fetchpriority="high">` : ""}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="${hero ? "#ffd11f" : "#fffbea"}">
<script>if(!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.classList.add("js");setTimeout(function(){if(!window.__coanaReady)document.documentElement.classList.remove("js")},4000)}</script>
<script>(function(){var q=function(t){if(t){if(t.ready)t.ready.catch(function(){});if(t.finished)t.finished.catch(function(){})}};addEventListener("pagereveal",function(e){if(e.viewTransition){document.documentElement.classList.add("vt");q(e.viewTransition)}});addEventListener("pageswap",function(e){q(e.viewTransition)});addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&/^Transition was (aborted|skipped)/.test(String(r.message||"")))e.preventDefault()})})()</script>
<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/images/*"}},{"not":{"href_matches":"/assets/*"}}]},"eagerness":"moderate"}]}</script>
${LOCAL_FONTS ? '<link rel="stylesheet" href="/assets/fonts/fonts.css">' : `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Noto+Sans+JP:wght@400;500;700;900&display=swap">`}
<style>${cssMin}</style>
${demo ? `<link rel="stylesheet" href="/assets/demo/demo.css?v=${DVER}">` : ""}
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body${path === "/" ? ' class="top"' : sans ? ' class="sans"' : ""}>
<div class="loader" id="loader" aria-hidden="true"><div class="loader-in">${MARK}</div></div>
<a class="skip" href="#main">本文へ</a>
${header(path)}
<main id="main" data-theme="light">
${realSizes(noWidow(phrase(body)))}
</main>
${path === "/contact/" ? "" : noWidow(phrase(cta())) /* お問い合わせのページでは、フォームのすぐ下に「お問い合わせフォーム」への帯を出さない */}
${footer()}
<script src="/assets/main.js?v=${VER}" defer></script>
${demo ? `<script type="module" src="/assets/demo/demo.js?v=${DVER}"></script>` : ""}
</body>
</html>`;
};

/* ───────── トップ ───────── */
// ヒーロー（2026-12-28 オーナー指示「ヒーロー部分をこの画像に差し替え。左下の余白に CTA ボタンと料金の一文。右の作品の壁とチモシーダッシュの円盤は削除」）。
// 元の1枚の画像（1672×941）を、①文字（COANA STUDIO／想いを、伝わるデザインに。）＝輪郭をなぞった SVG、②右の絵（ノートPC・スマホ・ポスター・台）＝webp に分けて、
// 同じ黄色（--lemon）の地に、元の画像と同じ位置で置く（.hero-stage の中に % で。どの幅でも同じ構図）。分けた理由：
// 文字は大きい画面・高精細の画面でもぼけない／スマホでは 文字 → ボタン → 絵 と縦に積める（1枚のままだと文字が小さすぎる）。
// 作り直す手順は tools/hero/README.md。
const HERO = { title: "/images/hero/title.svg", art: "/images/hero/art.webp", art_small: "/images/hero/art-912.webp", w: 1824, sizes: "(max-width: 760px) 100vw, 55vw" };
// 「できること」（/services/）のヒーロー（2026-12-31 オーナー支給の画像。見出し「できること」と一文の代わり）。トップと同じ作り：文字＝SVG、右の絵＝webp。素材は tools/hero-services/
const SVC_HERO = { title: "/images/hero-services/title.svg", art: "/images/hero-services/art.webp", art_small: "/images/hero-services/art-992.webp", w: 1984, sizes: "(max-width: 600px) 100vw, 46vw" };
// キャッチコピー（2026-12-30 オーナー支給の画像。同日、英字のコピー＋説明文の画像に差し替え。ヒーローと WHAT WE DO の間）。英字＝SVG・説明文＝本物の文字・写真＝webp・黄色の丸＝CSS に分け、元の画像（1774×887）と同じ位置に % で置く。素材は tools/catch/
const catchCopy = () => { const d = site.catch; return `
<section class="cc" id="catch" data-theme="light">
  <div class="cc-stage">
    <h2 class="cc-title fade"><img src="/images/catch/title.svg" alt="${esc(d.title)}" width="620" height="298" decoding="async"></h2>
    <p class="cc-lead fade" style="--i:1">${d.lead.map((t) => `<span class="ln">${(jp(t) || esc(t)).replace(/・<wbr>/g, "・").replace(/(^|>)([^<>]*・[^<>]*)(?=<|$)/g, '$1<span class="nb">$2</span>')}<wbr></span>`).join("")}</p>
    <div class="cc-art" aria-hidden="true"><i></i><img class="fade" style="--i:2" src="/images/catch/photo.webp" srcset="/images/catch/photo-957.webp 957w, /images/catch/photo.webp 1914w" sizes="(max-width: 760px) 92vw, 54vw" alt="" width="1914" height="1206" loading="lazy" decoding="async"></div>
  </div>
</section>`; };

// WHAT WE DO（2026-12-29 オーナー支給の画像。キャッチコピーのすぐ下）。1枚の画像のまま貼らず、見出し＝SVG・絵＝webp・日本語＝本物の文字に分けて、
// 元の画像と同じ並び（3列）で置く。スマホでは1列に積む。見出しは右揃え。見出しの下の説明文は、2026-12-30 にキャッチコピーの章へ移した（ここには置かない）。素材を作り直す手順は tools/what-we-do/make.sh
const WWD_W = { design: 140, sns: 326, system: 382 };
// 絵は、動かせる部品（同じ大きさの透過 webp）を重ねて置く（tools/what-we-do/make_layers.py）。動きは src/style.css の「WHAT WE DO の絵の動き」
const WWD_ART = { design: { w: 706, back: "back", parts: ["a", "b", "pc"] }, sns: { w: 724, back: "back", parts: ["l", "r", "phone"] }, system: { w: 764, back: "base", parts: ["cube"] } };
const WWD_BARS = [["249,264 284,264 280,313 245,314"], ["297,236 333,234 328,312 291,313"], ["347,196 385,195 377,311 339,312"], ["399,157 437,155 427,310 388,311"]];
const wwdArt = (key) => { const a = WWD_ART[key]; const im = (p) => `<img class="p-${p}" src="/images/what-we-do/${key}-${p}.webp" alt="" width="${a.w}" height="528" loading="lazy" decoding="async">`;
  return `<div class="wwd-art art-${key}" style="aspect-ratio:${a.w}/528" aria-hidden="true">${im(a.back)}${key === "system" ? `<svg class="p-bars" viewBox="0 0 ${a.w} 528">${WWD_BARS.map((b, i) => `<polygon style="--n:${i}" points="${b}"/>`).join("")}</svg>` : ""}${a.parts.map(im).join("")}</div>`; };
const whatWeDo = () => { const d = site.what_we_do; return `
<section class="wwd" id="what-we-do" data-theme="light">
  <div class="wrap">
    <h2 class="wwd-title fade"><img src="/images/what-we-do/title.svg" alt="${esc(d.title)}" width="739" height="94" decoding="async"></h2>
    <div class="wwd-cols">${d.items.map((x, i) => `
      <div class="wwd-col fade" style="--i:${i}">
        ${wwdArt(x.key)}
        <h3><img class="wwd-en" src="/images/what-we-do/${x.key}.svg" alt="${esc(x.en)}" width="${WWD_W[x.key]}" height="32" style="--w:${WWD_W[x.key]}" decoding="async"><span class="wwd-ja">${esc(x.name)}</span></h3>
        <p class="wwd-price">${x.price.map((t) => `<span class="nb">${esc(t)}</span>`).join("<wbr>")}</p>
        <p class="wwd-text">${esc(x.text)}</p>
        <p class="wwd-list">${x.list.map((t, j) => `<span class="nb">${esc(t)}${j < x.list.length - 1 ? "／" : ""}</span>`).join("<wbr>")}</p>
      </div>`).join("")}
    </div>
    <p class="wwd-note fade">${d.price_note.split(/(?<=。)/).map((t) => `<span class="ln">${jp(t) || esc(t)}</span>`).join("")}</p>
  </div>
</section>`; };

// WORKS（2026-12-29 オーナー指示「『つくったもの』『目的のある、あそびごころ。』『できること』を外し、まとめて『WORKS』に。デザインは添付の画像を参考に、これまでのデザインとフォントを統一」）。
// 見出しは WHAT WE DO と同じ字・大きさ。見出しの下に一文、その横に「つくったもの」へのボタン（2026-12-30 オーナー指示）。
// サムネイルは支給のイメージ写真（丸）を5つ＋4つに並べ、リンクは付けない（同日のオーナー指示「サムネイルには直接リンクを載せず、クリックできないように」）
const homeWorks = () => { const d = site.home_works; return `
<section class="wk" id="works" data-theme="light">
  <div class="wrap">
    <h2 class="wwd-title wk-title fade"><img src="/images/home-works/title.svg" alt="${esc(d.title)}" width="461" height="94" loading="lazy" decoding="async"></h2>
    <div class="wk-head fade" style="--i:1">
      <p class="wwd-lead wk-lead">${esc(d.lead)}</p>
      <a class="btn btn-n wk-more" href="/works/">${esc(d.more)}${icon.arrow}</a>
    </div>
    <ul class="wk-grid">${d.items.map((x, i) => `
      <li class="wk-item fade" style="--i:${i % 5}">
        <span class="wk-ph"><img src="${x.image}" alt="" width="568" height="568" loading="lazy" decoding="async"></span>
        <span class="wk-cat">${esc(x.cat)}</span>
        <h3>${nameHtml(x)}</h3>
      </li>`).join("")}
    </ul>
  </div>
</section>`; };

const home = () => `
<section class="hero" data-theme="lemon">
  <div class="hero-stage">
    <h1 class="hero-title fade"><img src="${HERO.title}" alt="${esc(site.hero.alt)}" width="764" height="448" fetchpriority="high" decoding="async"></h1>
    <div class="hero-art fade" style="--i:1" aria-hidden="true"><img src="${HERO.art}" srcset="${HERO.art_small} 912w, ${HERO.art} 1824w" sizes="${HERO.sizes}" alt="" width="1824" height="1882" fetchpriority="high" decoding="async"></div>
    <div class="hero-cta">
      <div class="btns fade" style="--i:2"><a class="btn btn-n" href="/works/">つくったものを見る</a><a class="btn btn-o" href="/contact/">相談する</a></div>
    </div>
  </div>
</section>
${catchCopy()}

${whatWeDo()}

${homeWorks()}

${flow(true)}`;

/* ───────── 作品 ───────── */
// 作品一覧のしぼり込み：サービスから4つのまとまりに分ける（1つの作品は、最初に当てはまるまとまりに入る。ロゴとサイトの両方がある制作例は「ロゴ・印刷物」）
const workGroups = [
  { key: "design", label: "ロゴ・印刷物", services: ["design"] },
  { key: "site", label: "サイト・LP", services: ["web"] },
  { key: "system", label: "業務システム・AI", services: ["system", "ai"] },
  { key: "play", label: "ゲーム", services: ["game", "video", "sns"] },
];
const groupOf = (w) => (workGroups.find((g) => w.services.some((x) => g.services.includes(x))) || workGroups[0]).key;

const worksIndex = () => `
<section class="sec sec-top">
  <div class="wrap">
    ${secHead("つくったもの", "", "h1", "すべての作品")}
    <p class="head-note">${esc(site.works_policy)}</p>
    <div class="filter" role="group" aria-label="種類でしぼる" data-filter hidden>
      ${[["all", "すべて", listed.length], ...workGroups.map((g) => [g.key, g.label, listed.filter((w) => groupOf(w) === g.key).length])].map(([k, l, n], i) => `<button type="button" data-kind="${k}" aria-pressed="${i === 0}">${esc(l)}<small>${n}</small></button>`).join("")}
    </div>
    <p class="visually-hidden" aria-live="polite" data-filter-status></p>
    <div class="grid2" data-filter-list>${listed.map((w) => workCard(w, { h: "h2" }).replace('<a class="card', `<a data-group="${groupOf(w)}" data-slug="${w.slug}" class="card`)).join("")}</div>
  </div>
</section>`;

// 画面写真を押すと大きく見られる。リンク先は画像そのもの（JS が動かなくても開く）
const zoom = (src, alt, img) => `<a class="zoom" href="${src}" data-zoom data-caption="${esc(alt)}" aria-label="大きく見る：${esc(alt)}">${img}<span class="zoom-i" aria-hidden="true">${icon.plus}</span></a>`;

const workPage = (w) => {
  const related = w.services.map((s) => serviceBy[s]).filter(Boolean);
  const others = listed.filter((o) => o.slug !== w.slug && o.services.some((s) => w.services.includes(s))).slice(0, 2);
  // 前後の作品（works.json の並びの順。端はつなげて一周する）
  const n = listed.length, at = listed.findIndex((x) => x.slug === w.slug), prev = listed[at < 0 ? n - 1 : (at - 1 + n) % n], next = listed[(at + 1) % n];
  return `
<article class="sec sec-top work">
  <div class="wrap">
    <p class="crumb"><a href="/works/">つくったもの</a> / ${esc(w.kind)}</p>
    <div class="work-head">
      <h1>${nameHtml(w)}</h1>
      ${w.status ? `<p class="work-meta">${esc(w.status)}</p>` : ""}
    </div>
    <p class="lead">${esc(w.purpose)}</p>
    ${w.link ? `<p><a class="btn btn-y" href="${w.link.url}" target="_blank" rel="noopener">${esc(w.link.label)} ${icon.ext}</a></p>` : ""}
    <dl class="spec">
      <div><dt>種類</dt><dd>${dots(w.kind)}</dd></div>
      <div><dt>担当範囲</dt><dd>${dots(w.scope)}</dd></div>
      ${w.tools ? `<div><dt>使ったもの</dt><dd>${w.tools.map(esc).join("・<wbr>")}</dd></div>` : ""}
      <div><dt>関係するサービス</dt><dd>${related.map((s) => `<a href="/services/${s.slug}/">${dots(s.name)}</a>`).join("<br>")}</dd></div>
    </dl>
    ${w.demo ? `
    <section class="demo-sec">
      <h2 class="h2s">さわれる見本</h2>
      <p class="demo-lead">画面に入ると自動で流れを紹介します。「さわってみる」に切り替えると、そのまま操作できます。</p>
      <div class="demo-mount" data-demo="${w.demo}"><img class="demo-ph" src="${w.image}" alt="${esc(w.alt)}" width="1600" height="1000" loading="lazy" decoding="async"><noscript>見本を動かすには JavaScript が必要です。画面写真をご覧ください。</noscript></div>
      <script type="application/json" id="demo-data">${JSON.stringify({ steps: w.try, doneText: works_meta.demo_done, cta: works_meta.demo_cta, note: works_meta.demo_note, consultHref: "/contact/?type=" + encodeURIComponent("業務システム開発・自動化"), tourTexts: w.tour, tourLabels: works_meta.tour_labels }).replace(/</g, "\\u003c")}</script>
    </section>` : ""}
    ${w.demo ? "" : w.vertical ? `<div class="shots shots-tall">
      <figure class="frame">${zoom(w.image, w.alt, `<img src="${w.image}" alt="${esc(w.alt)}" width="540" height="960">`)}</figure>
      <figure class="frame">${zoom(w.image_sp, `${w.name}の別の回のサムネイル`, `<img src="${w.image_sp}" alt="${esc(w.name)}の別の回のサムネイル" width="540" height="960" loading="lazy">`)}</figure>
    </div>` : w.gallery ? `<div class="shots shots-set">
      <figure class="shot-wide"><div class="frame">${zoom(w.image, w.alt, `<img src="${w.image}" alt="${esc(w.alt)}" width="1600" height="1000">`)}</div></figure>
      ${w.gallery.map((g) => `<figure><div class="frame${g.top ? " is-top" : ""}"${g.ar ? ` style="--ar:${g.ar}"` : ""}>${zoom(g.src, g.alt, `<img src="${g.src}" alt="${esc(g.alt)}" width="${g.w}" height="${g.h}" loading="lazy">`)}</div><figcaption>${esc(g.cap)}</figcaption></figure>`).join("")}
    </div>` : `<div class="shots">
      <figure class="shot-pc frame">${zoom(w.image, w.alt, `<img src="${w.image}" alt="${esc(w.alt)}" width="1600" height="1000">`)}</figure>
      ${w.image_sp ? `<figure class="shot-sp frame">${zoom(w.image_sp, w.image_sp_alt || `${w.name}をスマホで見た画面`, `<img src="${w.image_sp}" alt="${esc(w.image_sp_alt || `${w.name}をスマホで見た画面`)}" width="${(w.sp_size || [600])[0]}" height="${(w.sp_size || [0, 1298])[1]}" loading="lazy">`)}</figure>` : ""}
    </div>`}
    <div class="work-cols${w.result || (w.specs || []).length ? "" : " work-cols-one"}">
      <section>
        <h2 class="h2s">やったこと</h2>
        <ul class="list">${w.did.map((d) => `<li><span>${esc(d)}</span></li>`).join("")}</ul>
      </section>
      ${w.result || (w.specs || []).length ? `<aside class="facts">
        <dl>
          ${w.result ? `<dt>結果</dt><dd class="result">${resultHtml(w.result)}</dd>` : ""}
          ${(w.specs || []).map((sp) => `<dt>${esc(sp.label)}</dt><dd>${dots(sp.value)}</dd>`).join("")}
        </dl>
      </aside>` : "" /* 担当範囲は上の仕様の表にあるので、ここではくり返さない */}
    </div>
    ${w.flow ? `<section class="flow-sec"><h2 class="h2s">しくみ</h2>${w.flow_lead ? `<p class="flow-lead">${esc(w.flow_lead)}</p>` : ""}<ol class="flowline">${w.flow.map((f, i) => `<li><span class="fl-n" aria-hidden="true">${i + 1}</span><span class="fl-t">${esc(f)}</span></li>`).join("")}</ol></section>` : ""}
    <section class="points">
      <h2 class="h2s">設計のポイント</h2>
      <dl class="notes rule-draw">${w.points.map((p) => `<div><dt>${esc(p.name)}</dt><dd>${esc(p.text)}</dd></div>`).join("")}</dl>
    </section>
    ${others.length ? `<section class="others"><h2 class="h2s">ほかの作品</h2><div class="grid2">${others.map((o) => workCard(o)).join("")}</div></section>` : ""}
    <nav class="pager" aria-label="前後の作品">
      <a class="pager-prev" href="/works/${prev.slug}/" rel="prev">${icon.arrow}<span class="pager-l">前の作品</span><span class="pager-n">${esc(prev.name)}</span></a>
      <a class="pager-all" href="/works/">一覧へ</a>
      <a class="pager-next" href="/works/${next.slug}/" rel="next"><span class="pager-l">次の作品</span><span class="pager-n">${esc(next.name)}</span>${icon.arrow}</a>
    </nav>
  </div>
</article>
${w.demo ? "" : `<dialog class="lb" id="lb" aria-label="画面を大きく見る">
  <figure><figcaption></figcaption></figure>
  <button class="lb-x" type="button" data-lb-close aria-label="閉じる">${icon.plus}</button>
  <button class="lb-nav lb-prev" type="button" data-lb-step="-1" aria-label="前の画面">${icon.arrow}</button>
  <button class="lb-nav lb-next" type="button" data-lb-step="1" aria-label="次の画面">${icon.arrow}</button>
</dialog>`}`;
};

/* ───────── サービス ───────── */
// 料金表（2026-12-31 オーナー支給の画像を、ヒーローのすぐ下に）。英字の見出し＝Figtree 700 の輪郭の SVG（tools/menu-price/）、ほかは本物の文字。金額は services.json とそろえる（tools/check.mjs が見張る）
const MP_W = { design: 142, sns: 373, system: 456 }; // 見出しの SVG の幅（高さは 32）
const mpPrice = (t) => { const m = t.match(/^(月額|1本)?([\d,]+)(円〜)$/); return m ? `<dd>${m[1] ? `<small>${esc(m[1])}</small>` : ""}${m[2]}<small>${m[3]}</small></dd>` : `<dd class="mp-ask">${esc(t)}</dd>`; };
const menuPrice = () => { const d = site.menu_price; return `
<section class="mp" id="price" data-theme="light" aria-label="料金の目安">
  <div class="wrap">
    <p class="mp-lead fade">${d.lead.split("｜").map((t) => `<span class="ln">${jp(t) || esc(t)}</span>`).join("")}</p>
    <div class="mp-cards">${d.items.map((x, i) => `
      <div class="mp-card fade" style="--i:${i + 1}">
        <h2><img src="/images/menu-price/${x.key}.svg" alt="${esc(x.en)}" width="${MP_W[x.key]}" height="32" style="--w:${MP_W[x.key]}" decoding="async"><span>${esc(x.name)}</span></h2>
        <dl${x.rows.length > 3 ? ' class="mp-2x2"' : ""}>${x.rows.map(([n, p]) => `<div><dt>${jp(n) || esc(n)}</dt>${mpPrice(p)}</div>`).join("")}</dl>
      </div>`).join("")}
    </div>
    <p class="mp-note fade">${esc(d.note)}</p>
  </div>
</section>`; };

const servicesIndex = () => `
<section class="hero hero-svc" data-theme="lemon">
  <div class="hero-stage">
    <h1 class="hero-title fade"><img src="${SVC_HERO.title}" alt="${esc(site.services_hero.alt)}" width="1132" height="272" fetchpriority="high" decoding="async"></h1>
    <div class="hero-art fade" style="--i:1" aria-hidden="true"><img src="${SVC_HERO.art}" srcset="${SVC_HERO.art_small} 992w, ${SVC_HERO.art} 1984w" sizes="${SVC_HERO.sizes}" alt="" width="1984" height="1448" fetchpriority="high" decoding="async"></div>
  </div>
</section>
${menuPrice()}
${servicesBlock()}
${flow()}`;

const servicePage = (s) => {
  // services.json の art_sheet が true なら、最初の作品の「場面の一覧」（works.json の sheet）を画面にする（同じ札が隣の章と並ばないように）
  const ws = s.works.map((k) => workBy[k]).filter(Boolean).map((w, i) => (i === 0 && s.art_sheet && w.sheet ? w : { ...w, sheet: null }));
  return `
<article class="svc-hero svc-page">
  <div class="wrap">
    <p class="crumb"><a href="/services/">サービス・料金</a> / ${s.name.split(/(?<=・)/).map((t) => `<span class="nb">${esc(t)}</span>`).join("<wbr>")}</p>
    <h1>${nameHtml(s)}</h1>
    <p class="lead">${esc(s.lead)}</p>
    <p class="price-big">${priceHtml(s.price_line, s.price_note)}</p>
    <div class="btns"><a class="btn btn-y" href="/contact/?type=${encodeURIComponent(s.name)}">相談する</a><a class="btn btn-o" href="#plans">料金を見る</a></div>
  </div>
</article>

<section class="sec why" data-theme="light">
  <div class="wrap">
    ${secHead(s.why_title)}
    <dl class="notes rule-draw">${s.why.map((p) => `<div><dt>${esc(p.name)}</dt><dd>${esc(p.text)}</dd></div>`).join("")}</dl>
  </div>
</section>

${ws.length ? `<section class="sec"><div class="wrap">${secHead("このサービスでつくったもの", "", "h2", "作品")}<div class="grid2">${ws.map((w) => workCard(w)).join("")}</div></div></section>` : ""}

<section class="sec" id="plans">
  <div class="wrap">
    ${secHead("プランと料金", s.plans.length ? "金額は目安です。内容を伺ってから、正式な金額を無料でお見積もりします。" : "", "h2", "料金")}
    ${s.plans.length ? `<div class="rates rule-draw">${s.plans.map((p) => `
      <div class="rate">
        <div class="rate-h"><h3>${esc(p.name)}</h3><p class="rate-tag${p.featured ? " is-rec" : ""}"><span>${esc(p.tag)}</span></p></div>
        <p class="rate-price">${ratePrice(p.price)}</p>
        <div class="rate-b">
          <p>${esc(p.text)}</p>
          <ul class="inc">${p.includes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          <p class="best">こんな方に：${esc(p.best_for)}</p>
        </div>
      </div>`).join("")}</div>
    <p class="policy">${esc(s.plans_note)}</p>` : `
    <div class="rates rates-one rule-draw"><div class="rate rate-quote">
      <div class="rate-h"><h3>${String(s.price_line).split(/(?<=に)/).map((t) => `<span class="nb">${esc(t)}</span>`).join("<wbr>")}${s.price_note ? `<small>${esc(s.price_note)}</small>` : ""}</h3></div>
      <div class="rate-b">
        <p>${esc(s.plans_note)}</p>
        ${s.price_factors ? `<p class="best">金額が変わるところ：${s.price_factors.map((f) => esc(f)).join("、")}</p>` : ""}
        <div class="btns"><a class="btn btn-y" href="/contact/?type=${encodeURIComponent(s.name)}">相談する</a></div>
      </div>
    </div></div>`}
  </div>
</section>

${flow()}

<section class="sec">
  <div class="wrap">
    ${secHead("よくあるご質問", "", "h2", "Q&A")}
    <div class="faq rule-draw">${s.faqs.map((f, i) => `<details><summary><span>${esc(f.q)}</span>${icon.plus}</summary><div class="faq-a"><p>${esc(f.a)}</p></div></details>`).join("")}</div>
  </div>
</section>`;
};

/* ───────── スタジオについて・お問い合わせ ───────── */
const aboutPage = () => `
<section class="sec sec-top">
  <div class="wrap about-row">
    <div>
      <h1 class="big split">${esc(site.about.title)}</h1>
    </div>
    <div class="about-txt">
      ${site.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
      <dl class="facts-inline">${site.about.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>
      <a class="link" href="${site.operator.company_page}">運営会社の会社概要 ${icon.ext}</a>
    </div>
  </div>
</section>
<section class="sec about-works" data-theme="light">
  <div class="wrap">
    ${secHead(site.about.works_title, site.about.works_lead)}
    <div class="grid2">${(site.about.works || []).map((k) => workBy[k]).filter(Boolean).map((w) => workCard(w)).join("")}</div>
    <p class="about-more"><a class="link" href="/works/">つくったものをすべて見る ${icon.arrow}</a></p>
  </div>
</section>
${flow()}`;

const contactPage = () => `
<section class="sec sec-top">
  <div class="wrap contact-row">
    <div>
      <h1>${esc(site.contact.title)}</h1>
      <p class="lead">${esc(site.contact.lead)}</p>
      <p>LINEのほうが早ければ、こちらから。</p>
      <a class="btn btn-line" href="${site.line_url}" target="_blank" rel="noopener">${esc(site.cta.line_label)}</a>
    </div>
    <form class="form" id="contact-form" novalidate data-endpoint="${site.contact_endpoint}" data-lead="${site.lead_endpoint}">
      <div class="f"><label for="company">会社名・屋号</label><input id="company" name="company" type="text" autocomplete="organization"></div>
      <div class="f"><label for="name">お名前 <em>必須</em></label><input id="name" name="name" type="text" required autocomplete="name"></div>
      <div class="f"><label for="email">メールアドレス <em>必須</em></label><input id="email" name="email" type="email" required autocomplete="email" inputmode="email"></div>
      <div class="f"><label for="type">つくりたいもの <em>必須</em></label><select id="type" name="type" required><option value="">選んでください</option>${site.contact.types.map((t) => `<option>${esc(t)}</option>`).join("")}</select></div>
      <div class="f"><label for="message">内容 <em>必須</em></label><textarea id="message" name="message" rows="7" required placeholder="目的、いまの状況、希望の時期など。分かる範囲で大丈夫です。"></textarea></div>
      <div class="f f-hp" aria-hidden="true"><label for="website">Website</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
      <label class="consent"><input type="checkbox" name="consent" required> <span><a href="${site.operator.privacy}" target="_blank" rel="noopener">プライバシーポリシー</a>に同意する</span></label>
      <p class="form-err" role="alert" hidden></p>
      <button class="btn btn-y" type="submit">送信する</button>
    </form>
    <div class="done" id="contact-done" hidden><h2><span class="ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#16334d" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></span>${esc(site.contact.done_title)}</h2><p>${esc(site.contact.done_text)}</p><a class="link" href="/">トップへ戻る ${icon.arrow}</a></div>
  </div>
</section>`;

const notFound = () => `
<section class="sec sec-top">
  <div class="wrap">
    <p class="big nf" aria-hidden="true">404</p>
    <h1 class="big-s">ページが見つかりません</h1>
    <p class="lead">URLが変わったか、ページがなくなった可能性があります。</p>
    <div class="btns"><a class="btn btn-y" href="/">トップへ</a><a class="btn btn-o" href="/works/">つくったものを見る</a></div>
  </div>
</section>`;

/* ───────── 書き出し ───────── */
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "assets"), { recursive: true });
if (existsSync(join(ROOT, "public"))) cpSync(join(ROOT, "public"), OUT, { recursive: true });
if (LOCAL_FONTS) {
  const fd = join(OUT, "assets/fonts"); mkdirSync(fd, { recursive: true });
  let fcss = "";
  for (const [pkg, files] of [["dela-gothic-one", ["japanese-400.css", "latin-400.css", "latin-ext-400.css"]], ["noto-sans-jp", ["japanese-400.css", "japanese-500.css", "japanese-700.css", "japanese-900.css", "latin-900.css", "latin-400.css", "latin-500.css", "latin-700.css"]]]) {
    cpSync(join(LOCAL_FONTS, pkg, "files"), join(fd, pkg, "files"), { recursive: true });
    for (const f of files) { const p = join(LOCAL_FONTS, pkg, f); if (existsSync(p)) fcss += readFileSync(p, "utf8").replace(/url\(\.\/files\//g, `url(./${pkg}/files/`) + "\n"; }
  }
  writeFileSync(join(fd, "fonts.css"), fcss);
}
writeFileSync(join(OUT, "assets/main.js"), js);

// 画像の URL にも中身のハッシュ（?v=）を付ける。_headers で /images/* を1年キャッシュしているので、同じ名前のまま中身を替えると、
// 本番（Cloudflare とブラウザ）に古い画像が残り続ける（2026-12-29：「WHAT WE DO」の W の欠けを直したのに、本番は古い絵のままだった）
const _imgVer = {};
const imgVer = (p) => { if (!(p in _imgVer)) { const f = join(ROOT, "public", p); _imgVer[p] = existsSync(f) ? createHash("sha1").update(readFileSync(f)).digest("hex").slice(0, 8) : ""; } return _imgVer[p]; };
const versionImages = (html) => html.replace(/(["\s,])(\/images\/[\w\/.-]+\.(?:webp|svg|png|jpg))(?=["\s])/g, (all, pre, p) => (imgVer(p) ? `${pre}${p}?v=${imgVer(p)}` : all));
const out = (path, html) => {
  const file = path.endsWith(".html") ? join(OUT, path) : join(OUT, path, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, versionImages(html));
};

const pages = [];
const add = (path, opts) => { pages.push(path); out(path, page({ path, ...opts })); };

add("/", { title: site.brand, description: site.description, body: home(), type: "WebSite" });
add("/works/", { title: "つくったもの", description: "COANA STUDIO がつくったサイト・LP・ロゴ・パッケージ・業務システム・AIチャット・ゲームをご紹介します。", body: worksIndex(), type: "CollectionPage" });
for (const w of works) add(`/works/${w.slug}/`, {
  title: w.name, description: `${w.name}（${w.kind}）─ ${w.summary} 担当範囲：${w.scope}`, body: workPage(w), image: `/images/og/${w.slug}.jpg`, type: "ItemPage", demo: Boolean(w.demo),
  jsonld: { "@context": "https://schema.org", "@type": "CreativeWork", name: w.name, description: w.summary, image: site.url + w.image, url: site.url + `/works/${w.slug}/`, creator: { "@type": "Organization", name: site.brand } },
});
add("/services/", { title: "サービス・料金", description: "LP・Webサイト制作、ロゴ・チラシ・パッケージ制作、業務システム開発・自動化、生成AIの業務組み込み、SNS運用代行、動画・アニメ制作、ゲーム・キャラクター制作。企画から公開後の運用まで、同じチームで。", body: servicesIndex(), type: "CollectionPage", sans: true });
for (const s of services) add(`/services/${s.slug}/`, {
  title: s.name, description: `${s.lead}`, body: servicePage(s), type: "ItemPage", image: `/images/og/svc-${s.slug}.jpg`, sans: true,
  jsonld: { "@context": "https://schema.org", "@type": "Service", name: s.name, description: s.short, provider: { "@type": "Organization", name: site.operator.name, url: site.operator.url }, areaServed: "JP", url: site.url + `/services/${s.slug}/` },
});
add("/about/", { title: "スタジオについて", description: site.about.paragraphs[0], body: aboutPage(), type: "AboutPage" });
add("/contact/", { title: "お問い合わせ", description: "COANA STUDIO へのご相談・お見積もりは無料です。LP・Webサイト、ロゴ・チラシ、業務システム、SNS運用、動画、ゲームのご相談を、フォームかLINEで受け付けています。", body: contactPage(), type: "ContactPage" });
out("404.html", page({ path: "/404", title: "ページが見つかりません", description: "お探しのページは見つかりませんでした。COANA STUDIO のトップから、つくったもの、サービス・料金をご覧ください。", body: notFound(), noindex: true }));

writeFileSync(join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${site.url}${p}</loc><lastmod>${BUILD}</lastmod></url>`).join("\n")}\n</urlset>\n`);
writeFileSync(join(OUT, "llms.txt"), `# ${site.brand}

> ${site.description}

## おもなページ
- [トップ](${site.url}/)
- [つくったもの（作品の一覧）](${site.url}/works/)
- [サービス・料金](${site.url}/services/)
- [スタジオについて](${site.url}/about/)
- [お問い合わせ](${site.url}/contact/)

## サービス
${services.map((s) => `- [${s.name}](${site.url}/services/${s.slug}/)：${s.short}（${s.price_line}${s.price_note}）`).join("\n")}

## つくったもの
${listed.map((w) => `- [${w.name}](${site.url}/works/${w.slug}/)：${w.kind}。${w.summary}`).join("\n")}

## 運営
- [${site.operator.name}](${site.operator.url})
`);
console.log(`built ${pages.length + 1} pages → dist/`);
