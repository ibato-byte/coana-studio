// COANA STUDIO のサイトを dist/ に書き出す。依存パッケージなし（node build.mjs）。
// 文言は content/*.json、見た目は src/style.css、動きは src/main.js。public/ はそのまま dist/ に写す。
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const ROOT = dirname(new URL(import.meta.url).pathname);
const OUT = join(ROOT, "dist");
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const site = read("content/site.json");
const works_meta = read("content/works.json");
const works = works_meta.items;
const services = read("content/services.json").items;
const css = readFileSync(join(ROOT, "src/style.css"), "utf8");
const js = readFileSync(join(ROOT, "src/main.js"), "utf8");
const BUILD = new Date().toISOString().slice(0, 10);

const esc = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nl = (s = "") => esc(s).replace(/\n/g, "<br>");
const workBy = Object.fromEntries(works.map((w) => [w.slug, w]));
const serviceBy = Object.fromEntries(services.map((s) => [s.slug, s]));

/* ───────── 共通の部品 ───────── */
const icon = {
  arrow: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  ext: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  check: '<svg class="i" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  menu: '<svg viewBox="0 0 20 14" width="20" height="14" aria-hidden="true"><path d="M1 1h18M1 7h18M1 13h18" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
};

const header = (path) => `
<header class="hd">
  <div class="wrap hd-in">
    <a class="logo" href="/" aria-label="COANA STUDIO トップ"><span class="logo-dot"></span><span>COANA STUDIO</span></a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="nav" aria-label="メニュー">${icon.menu}</button>
    <nav class="nav" id="nav" aria-label="サイト内">
      ${site.nav.map((n) => `<a href="${n.href}"${path.startsWith(n.href.replace(/#.*$/, "")) && n.href !== "/#flow" ? ' aria-current="page"' : ""}>${esc(n.label)}</a>`).join("")}
      <a class="btn btn-y" href="/contact/">相談する</a>
    </nav>
  </div>
</header>`;

const cta = () => `
<section class="cta" id="contact-cta">
  <div class="wrap cta-in">
    <h2 class="serif">${nl(site.cta.title)}</h2>
    <p>${esc(site.cta.text)}</p>
    <div class="btns">
      <a class="btn btn-y" href="/contact/">${esc(site.cta.form_label)}</a>
      <a class="btn btn-line" href="${site.line_url}" target="_blank" rel="noopener">${esc(site.cta.line_label)}</a>
    </div>
  </div>
</section>`;

const footer = () => `
<footer class="ft">
  <div class="wrap ft-in">
    <div class="ft-brand"><a class="logo" href="/"><span class="logo-dot"></span><span>COANA STUDIO</span></a><p>運営：<a href="${site.operator.url}">${esc(site.operator.name)}</a></p></div>
    <nav class="ft-nav" aria-label="フッター">
      <a href="/works/">つくったもの</a><a href="/services/">できること</a><a href="/about/">スタジオについて</a><a href="/contact/">お問い合わせ</a><a href="${site.operator.privacy}">プライバシーポリシー</a><a href="${site.operator.url}">coana.co.jp</a>
    </nav>
    <p class="ft-copy">© COANA TOKYO LLC.</p>
  </div>
</footer>`;

const secHead = (title, lead = "", tag = "h2") => `
<div class="sec-head">
  <${tag} class="serif">${esc(title)}</${tag}>
  ${lead ? `<p>${esc(lead)}</p>` : ""}
</div>`;

const workCard = (w, { h = "h3" } = {}) => {
  const img = w.vertical
    ? `<div class="thumb thumb-dark"><img src="${w.image}" alt="${esc(w.alt)}" class="tall" loading="lazy" width="540" height="960"><img src="${w.image_sp}" alt="" class="tall" loading="lazy" width="600" height="1298"></div>`
    : `<div class="thumb"><img src="${w.image}" alt="${esc(w.alt)}" loading="lazy" width="1600" height="1000">${w.status ? `<span class="tag tag-y">${esc(w.status)}</span>` : ""}</div>`;
  return `
<a class="card" href="/works/${w.slug}/">
  ${img}
  <div class="card-row"><${h}>${esc(w.name)}</${h}><span class="kind">${esc(w.kind)}</span></div>
  <p>${esc(w.summary)}<span class="scope">${esc(w.scope)}</span></p>
</a>`;
};

const serviceCard = (s) => `
<a class="svc" href="/services/${s.slug}/">
  <span class="serif num">${s.num}</span>
  <h3>${esc(s.name)}</h3>
  <p>${esc(s.short)}</p>
  <p class="price">${esc(s.price_line)}${s.price_note ? `<small>${esc(s.price_note)}</small>` : ""}</p>
  <span class="more">くわしく見る ${icon.arrow}</span>
</a>`;

const flow = () => `
<section class="sec" id="flow">
  <div class="wrap">
    ${secHead("進め方", site.flow.lead)}
    <ol class="steps">
      ${site.flow.steps.map((s, i) => `<li><span class="step-n">STEP 0${i + 1}</span><strong>${esc(s.name)}</strong><p>${esc(s.text)}</p></li>`).join("")}
    </ol>
  </div>
</section>`;

const page = ({ path, title, description, body, type = "WebPage", image = "/og-image.jpg", jsonld = null, noindex = false, demo = false }) => {
  const url = site.url + path;
  const fullTitle = path === "/" ? `${site.brand}｜${site.tagline.replace(/\n/g, "")} ─ LP・Webサイト制作・業務システム開発・SNS運用・動画・ゲーム` : `${title}｜${site.brand}`;
  const ld = [
    { "@context": "https://schema.org", "@type": "Organization", name: site.brand, url: site.url, parentOrganization: { "@type": "Organization", name: site.operator.name, url: site.operator.url } },
    { "@context": "https://schema.org", "@type": type, name: title, url, description, isPartOf: { "@type": "WebSite", name: site.brand, url: site.url } },
    ...(jsonld ? [jsonld] : []),
  ];
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="${site.brand}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site.url}${image}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@500;600;700&family=Noto+Sans+JP:wght@400;500;700&display=swap">
<link rel="stylesheet" href="/assets/style.css?v=${BUILD}">
${demo ? `<link rel="stylesheet" href="/assets/demo/demo.css?v=${BUILD}">` : ""}
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body>
<a class="skip" href="#main">本文へ</a>
${header(path)}
<main id="main">
${body}
</main>
${cta()}
${footer()}
<script src="/assets/main.js?v=${BUILD}" defer></script>
${demo ? `<script type="module" src="/assets/demo/demo.js?v=${BUILD}"></script>` : ""}
</body>
</html>`;
};

/* ───────── トップ ───────── */
const featured = workBy[site.hero.featured];
const home = () => `
<section class="hero">
  <div class="wrap hero-in">
    <div class="hero-txt">
      <h1 class="serif">${nl(site.hero.title)}</h1>
      <p class="lead">${nl(site.hero.lead)}</p>
      <div class="btns"><a class="btn btn-y" href="/works/">つくったものを見る</a><a class="btn btn-o" href="/contact/">相談する</a></div>
      <p class="note">${esc(site.hero.note)}</p>
    </div>
    <div class="hero-art">
      <a class="thumb thumb-hero" href="/works/${featured.slug}/"><img src="${featured.image}" alt="${esc(featured.alt)}" width="1600" height="1000" fetchpriority="high"></a>
      <div class="hero-cap"><span>${esc(featured.name)} ─ ${esc(featured.scope)}</span><span class="tag tag-y">${esc(site.hero.featured_badge)}</span></div>
    </div>
  </div>
</section>

<section class="sec" id="works">
  <div class="wrap">
    ${secHead("つくったもの", site.works_intro)}
    <div class="grid2">${works.slice(0, 6).map((w) => workCard(w)).join("")}</div>
    <p class="more-row"><a class="link" href="/works/">つくったものをすべて見る ${icon.arrow}</a></p>
    <p class="policy">${esc(site.works_policy)}</p>
  </div>
</section>

<section class="sec sec-tint" id="services">
  <div class="wrap">
    ${secHead("できること", site.services_intro)}
    <div class="grid3 svc-grid">${services.map(serviceCard).join("")}</div>
  </div>
</section>

${flow()}

<section class="sec" id="about">
  <div class="wrap about-row">
    <h2 class="serif">${esc(site.about.title)}</h2>
    <div class="about-txt">
      ${site.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
      <a class="link" href="/about/">スタジオについて、くわしく ${icon.arrow}</a>
    </div>
  </div>
</section>`;

/* ───────── 作品 ───────── */
const worksIndex = () => `
<section class="sec sec-top">
  <div class="wrap">
    ${secHead("つくったもの", site.works_intro, "h1")}
    <div class="grid2">${works.map((w) => workCard(w, { h: "h2" })).join("")}</div>
    <p class="policy">${esc(site.works_policy)}</p>
  </div>
</section>`;

const workPage = (w) => {
  const related = w.services.map((s) => serviceBy[s]).filter(Boolean);
  const others = works.filter((o) => o.slug !== w.slug && o.services.some((s) => w.services.includes(s))).slice(0, 2);
  return `
<article class="sec sec-top work">
  <div class="wrap">
    <p class="crumb"><a href="/works/">つくったもの</a> / ${esc(w.kind)}</p>
    <div class="work-head">
      <h1 class="serif">${esc(w.name)}</h1>
      <div class="work-meta"><span class="kind">${esc(w.kind)}</span>${w.status ? `<span class="tag tag-y">${esc(w.status)}</span>` : ""}</div>
    </div>
    <p class="lead">${esc(w.purpose)}</p>
    ${w.link ? `<p><a class="btn btn-y" href="${w.link.url}" target="_blank" rel="noopener">${esc(w.link.label)} ${icon.ext}</a></p>` : ""}
    ${w.demo ? `
    <section class="demo-sec">
      <h2>さわれる見本</h2>
      <p class="demo-lead">画面に入ると自動で流れを紹介します。「さわってみる」に切り替えると、そのまま操作できます。</p>
      <div class="demo-mount" data-demo="${w.demo}"><noscript>見本を動かすには JavaScript が必要です。下の画面写真をご覧ください。</noscript></div>
      <script type="application/json" id="demo-data">${JSON.stringify({ steps: w.try, doneText: works_meta.demo_done, cta: works_meta.demo_cta, note: works_meta.demo_note, consultHref: "/contact/?type=" + encodeURIComponent("業務システム開発・自動化"), tourTexts: w.tour, tourLabels: works_meta.tour_labels }).replace(/</g, "\\u003c")}</script>
    </section>` : ""}
    ${w.demo ? "" : `<div class="shots">
      <figure class="shot-pc"><img src="${w.image}" alt="${esc(w.alt)}" width="1600" height="1000"></figure>
      ${w.image_sp ? `<figure class="shot-sp"><img src="${w.image_sp}" alt="${esc(w.name)}をスマホで見た画面" width="600" height="1298" loading="lazy"></figure>` : ""}
    </div>`}
    <div class="work-cols">
      <section>
        <h2>やったこと</h2>
        <ul class="list">${w.did.map((d) => `<li>${icon.check}<span>${esc(d)}</span></li>`).join("")}</ul>
      </section>
      <aside class="facts">
        <dl>
          <dt>担当範囲</dt><dd>${esc(w.scope)}</dd>
          ${w.result ? `<dt>結果</dt><dd>${esc(w.result)}</dd>` : ""}
          ${w.tools ? `<dt>使ったもの</dt><dd>${w.tools.map(esc).join("・")}</dd>` : ""}
          ${(w.specs || []).map((sp) => `<dt>${esc(sp.label)}</dt><dd>${esc(sp.value)}</dd>`).join("")}
          <dt>関係するサービス</dt><dd>${related.map((s) => `<a href="/services/${s.slug}/">${esc(s.name)}</a>`).join("・")}</dd>
        </dl>
      </aside>
    </div>
    ${w.flow ? `<section class="flow-sec"><h2>しくみ</h2><ol class="flowline">${w.flow.map((f) => `<li><span>${esc(f)}</span></li>`).join("")}</ol></section>` : ""}
    <section class="points">
      <h2>設計のポイント</h2>
      <div class="grid3">${w.points.map((p) => `<div class="pt"><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p></div>`).join("")}</div>
    </section>
    ${others.length ? `<section class="others"><h2>ほかの作品</h2><div class="grid2">${others.map((o) => workCard(o)).join("")}</div></section>` : ""}
  </div>
</article>`;
};

/* ───────── サービス ───────── */
const servicesIndex = () => `
<section class="sec sec-top">
  <div class="wrap">
    ${secHead("できること", site.services_intro, "h1")}
    <div class="grid3 svc-grid">${services.map(serviceCard).join("")}</div>
  </div>
</section>
${flow()}`;

const servicePage = (s) => {
  const ws = s.works.map((k) => workBy[k]).filter(Boolean);
  return `
<article class="sec sec-top svc-page">
  <div class="wrap">
    <p class="crumb"><a href="/services/">できること</a> / ${esc(s.name)}</p>
    <div class="svc-head">
      <span class="serif num">${s.num}</span>
      <h1 class="serif">${esc(s.name)}</h1>
    </div>
    <p class="lead">${esc(s.lead)}</p>
    <p class="price-big">${esc(s.price_line)}${s.price_note ? `<small>${esc(s.price_note)}</small>` : ""}</p>
    <div class="btns"><a class="btn btn-y" href="/contact/?type=${encodeURIComponent(s.name)}">相談する</a><a class="btn btn-o" href="#plans">料金を見る</a></div>
  </div>
</article>

<section class="sec sec-tint">
  <div class="wrap">
    ${secHead(s.why_title)}
    <div class="grid3">${s.why.map((p, i) => `<div class="pt"><span class="step-n">工夫 0${i + 1}</span><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p></div>`).join("")}</div>
  </div>
</section>

${ws.length ? `<section class="sec"><div class="wrap">${secHead("このサービスでつくったもの")}<div class="grid2">${ws.map((w) => workCard(w)).join("")}</div></div></section>` : ""}

<section class="sec" id="plans">
  <div class="wrap">
    ${secHead("プランと料金", s.plans.length ? "金額は目安です。内容を伺ってから、正式な金額を無料でお見積もりします。" : "")}
    ${s.plans.length ? `<div class="plans">${s.plans.map((p) => `
      <div class="plan${p.featured ? " plan-rec" : ""}">
        <span class="tag${p.featured ? " tag-y" : ""}">${esc(p.tag)}</span>
        <h3>${esc(p.name)}</h3>
        <p class="plan-price">${esc(p.price)}</p>
        <p>${esc(p.text)}</p>
        <ul class="list small">${p.includes.map((x) => `<li>${icon.check}<span>${esc(x)}</span></li>`).join("")}</ul>
        <p class="best">こんな方に：${esc(p.best_for)}</p>
      </div>`).join("")}</div>` : ""}
    <p class="policy">${esc(s.plans_note)}</p>
  </div>
</section>

${flow()}

<section class="sec">
  <div class="wrap">
    ${secHead("よくあるご質問")}
    <div class="faq">${s.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</div>
  </div>
</section>`;
};

/* ───────── スタジオについて・お問い合わせ ───────── */
const aboutPage = () => `
<section class="sec sec-top">
  <div class="wrap about-row">
    <h1 class="serif">${esc(site.about.title)}</h1>
    <div class="about-txt">
      ${site.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}
      <dl class="facts-inline">${site.about.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join("")}</dl>
      <a class="link" href="${site.operator.company_page}">運営会社の会社概要 ${icon.ext}</a>
    </div>
  </div>
</section>`;

const contactPage = () => `
<section class="sec sec-top">
  <div class="wrap contact-row">
    <div>
      <h1 class="serif">${esc(site.contact.title)}</h1>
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
    <div class="done" id="contact-done" hidden><h2 class="serif">${esc(site.contact.done_title)}</h2><p>${esc(site.contact.done_text)}</p><a class="link" href="/">トップへ戻る ${icon.arrow}</a></div>
  </div>
</section>`;

const notFound = () => `
<section class="sec sec-top">
  <div class="wrap">
    <h1 class="serif">ページが見つかりません</h1>
    <p class="lead">URLが変わったか、ページがなくなった可能性があります。</p>
    <div class="btns"><a class="btn btn-y" href="/">トップへ</a><a class="btn btn-o" href="/works/">つくったものを見る</a></div>
  </div>
</section>`;

/* ───────── 書き出し ───────── */
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "assets"), { recursive: true });
if (existsSync(join(ROOT, "public"))) cpSync(join(ROOT, "public"), OUT, { recursive: true });
writeFileSync(join(OUT, "assets/style.css"), css);
writeFileSync(join(OUT, "assets/main.js"), js);

const out = (path, html) => {
  const file = path.endsWith(".html") ? join(OUT, path) : join(OUT, path, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
};

const pages = [];
const add = (path, opts) => { pages.push(path); out(path, page({ path, ...opts })); };

add("/", { title: site.brand, description: site.description, body: home(), type: "WebSite" });
add("/works/", { title: "つくったもの", description: "COANA STUDIO がつくったサイト・LP・業務システム・動画・ゲームの実物です。サイトは本物のページを開け、業務システムは見本をさわって試せます。", body: worksIndex(), type: "CollectionPage" });
for (const w of works) add(`/works/${w.slug}/`, {
  title: w.name, description: `${w.name}（${w.kind}）─ ${w.summary} 担当範囲：${w.scope}`, body: workPage(w), image: w.image, type: "ItemPage", demo: Boolean(w.demo),
  jsonld: { "@context": "https://schema.org", "@type": "CreativeWork", name: w.name, description: w.summary, image: site.url + w.image, url: site.url + `/works/${w.slug}/`, creator: { "@type": "Organization", name: site.brand } },
});
add("/services/", { title: "できること", description: "LP・Webサイト制作、業務システム開発・自動化、生成AIの業務組み込み、SNS運用代行、動画・アニメ制作、ゲーム・キャラクター制作。企画から公開後の運用まで、同じチームで。", body: servicesIndex(), type: "CollectionPage" });
for (const s of services) add(`/services/${s.slug}/`, {
  title: s.name, description: `${s.lead}`, body: servicePage(s), type: "ItemPage",
  jsonld: { "@context": "https://schema.org", "@type": "Service", name: s.name, description: s.short, provider: { "@type": "Organization", name: site.operator.name, url: site.operator.url }, areaServed: "JP", url: site.url + `/services/${s.slug}/` },
});
add("/about/", { title: "スタジオについて", description: site.about.paragraphs[0], body: aboutPage(), type: "AboutPage" });
add("/contact/", { title: "お問い合わせ", description: "COANA STUDIO へのご相談・お見積もりは無料です。フォームかLINEからどうぞ。", body: contactPage(), type: "ContactPage" });
out("404.html", page({ path: "/404", title: "ページが見つかりません", description: "ページが見つかりません。", body: notFound(), noindex: true }));

writeFileSync(join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${site.url}${p}</loc><lastmod>${BUILD}</lastmod></url>`).join("\n")}\n</urlset>\n`);
writeFileSync(join(OUT, "llms.txt"), `# ${site.brand}\n\n> ${site.description}\n\n## ページ\n${pages.map((p) => `- ${site.url}${p}`).join("\n")}\n\n## できること\n${services.map((s) => `- ${s.name}：${s.short}（${s.price_line}${s.price_note}）`).join("\n")}\n`);
console.log(`built ${pages.length + 1} pages → dist/`);
