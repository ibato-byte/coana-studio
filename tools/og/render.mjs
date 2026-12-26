// 共有画像（og-image.jpg）と apple-touch-icon.png を作る。手元のフォント（LOCAL_FONTS）で dist を作ってから実行。
// 使い方: LOCAL_FONTS=... node build.mjs && node tools/serve.mjs & node tools/og/render.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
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
console.log("og-image.jpg / apple-touch-icon.png / icon-192.png / icon-512.png を書き出した");
