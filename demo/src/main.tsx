/* 作品ページの中で、さわれる見本（顧客管理・自動化の管理）を動かす。
 * ページ側（build.mjs）が <div class="demo-mount" data-demo="crm"> と <script type="application/json" id="demo-data"> を置く。 */
import { createRoot } from "react-dom/client";
import CrmDemo from "./CrmDemo";
import HubDemo from "./HubDemo";
import "./demo.css";

type DemoData = { steps: string[]; doneText: string; cta: string; note: string; consultHref: string; tourTexts: { key: string; title: string; text: string }[]; tourLabels: { mode: string; auto: string; manual: string; pause: string; play: string; replay: string; end: string } };

const el = document.querySelector<HTMLElement>(".demo-mount[data-demo]");
const raw = document.getElementById("demo-data")?.textContent;
if (el && raw) {
  const d = JSON.parse(raw) as DemoData;
  const onConsult = () => { window.location.href = d.consultHref; };
  const kind = el.dataset.demo;
  const props = { steps: d.steps, doneText: d.doneText, cta: d.cta, note: d.note, onConsult, tourTexts: d.tourTexts, tourLabels: d.tourLabels };
  createRoot(el).render(kind === "hub" ? <HubDemo {...props} /> : <CrmDemo {...props} />);
}
