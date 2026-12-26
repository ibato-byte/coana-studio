// 共有画像（og-image.jpg）と apple-touch-icon.png を作る。手元のフォント（LOCAL_FONTS）で dist を作ってから実行。
// 使い方: LOCAL_FONTS=... node build.mjs && node tools/serve.mjs & node tools/og/render.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const ROOT = new URL("../../", import.meta.url).pathname;
const mark = readFileSync(ROOT + "public/images/brand/mark.svg", "utf8");
const html = readFileSync(ROOT + "tools/og/og.html", "utf8").replace("MARK", mark);
mkdirSync(ROOT + "dist/_og", { recursive: true });
writeFileSync(ROOT + "dist/_og/index.html", html);
const chrome = process.env.CHROME_PATH || "/usr/bin/google-chrome";
execFileSync(chrome, ["--headless=new", "--no-sandbox", "--hide-scrollbars", "--window-size=1200,630", "--virtual-time-budget=4000", `--screenshot=${ROOT}dist/_og/og.png`, "http://localhost:4173/_og/"], { stdio: "ignore" });
// favicon → apple-touch-icon（180px）
writeFileSync(ROOT + "dist/_og/icon.html", `<!doctype html><body style="margin:0;background:#16334d"><img src="/favicon.svg" style="width:180px;height:180px;display:block"></body>`);
execFileSync(chrome, ["--headless=new", "--no-sandbox", "--hide-scrollbars", "--window-size=180,180", `--screenshot=${ROOT}dist/_og/icon.png`, "http://localhost:4173/_og/icon.html"], { stdio: "ignore" });
execFileSync("python3", ["-c", `
from PIL import Image
im=Image.open('${ROOT}dist/_og/og.png').convert('RGB'); im.save('${ROOT}public/og-image.jpg', quality=88)
ic=Image.open('${ROOT}dist/_og/icon.png').convert('RGB'); ic.save('${ROOT}public/apple-touch-icon.png')
ic.resize((192,192)).save('${ROOT}public/icon-192.png'); ic.resize((512,512), Image.LANCZOS).save('${ROOT}public/icon-512.png')
print(im.size, ic.size)`]);
// サービスごとの共有画像（黄色の地）
const services = JSON.parse(readFileSync(ROOT + "content/services.json", "utf8"));
const works = JSON.parse(readFileSync(ROOT + "content/works.json", "utf8"));
const wItems = works.items || works, sItems = services.items || services;
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const svcTpl = readFileSync(ROOT + "tools/og/svc.html", "utf8").replace("MARK", mark);
mkdirSync(ROOT + "public/images/og", { recursive: true });
for (const s of sItems) {
  const w = wItems.find((x) => x.slug === s.works[0]);
  const html = svcTpl.replace("IMG", w ? w.image : "/images/works/crm.webp").replace("TALL", w && w.vertical ? "tall" : "").replace("NUM", s.num).replace("NAME", esc(s.name)).replace("SHORT", esc(s.short)).replace("PRICE", esc(s.price_line + (s.price_note ? " " + s.price_note : "")));
  writeFileSync(ROOT + "dist/_og/svc.html", html);
  execFileSync(chrome, ["--headless=new", "--no-sandbox", "--hide-scrollbars", "--window-size=1200,630", "--virtual-time-budget=4000", `--screenshot=${ROOT}dist/_og/svc.png`, "http://localhost:4173/_og/svc.html"], { stdio: "ignore" });
  execFileSync("python3", ["-c", `from PIL import Image\nImage.open('${ROOT}dist/_og/svc.png').convert('RGB').save('${ROOT}public/images/og/svc-${s.slug}.jpg', quality=86)`]);
  console.log("public/images/og/svc-" + s.slug + ".jpg");
}
rmSync(ROOT + "dist/_og", { recursive: true, force: true }); // 作業用のページを dist に残さない（check.mjs が拾ってしまう）
console.log("og-image.jpg / apple-touch-icon.png / icon-192.png / icon-512.png / svc-*.jpg を書き出した");
