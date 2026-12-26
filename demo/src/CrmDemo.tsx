import { FormEvent, PointerEvent as RPointerEvent, useEffect, useRef, useState } from "react";
import { LogoSymbol } from "./logo";
import { AutoCtx, Ic, RunList, Sheet, TryList, man, useToast, yen, type IcName } from "./demoParts";
import { TourHead, TourLayer, useTour, type Scene, type TourLabels, type TourText } from "./tour";

/* ───────────────────────── 顧客管理システム（CRM）の操作できる見本 ─────────────────────────
 * 実際のシステムの画面（ホーム・顧客・商談）を、作りもののデータで再現したもの。3つの画面は同じデータを見ていて、
 * 1つの操作がほかの画面にもすぐ反映される（リードを登録 → 商談・顧客・タスクに入る／受注 → 契約中・月額の合計が増える）。
 * 通信はしない。会社名は、ひと目で作りものと分かる名前だけ（実在のお客さまを連想させない）。
 * カードはマウスでつかんで動かせる。タッチとキーボードは、カードの中の欄からステージを選ぶ（実際のシステムと同じ2通り）。
 * 2026-12-20（オーナー「しょぼい・簡単なシステムと思われないように。技術力が伝わり、操作しやすく」）：本物にある仕組みを足した。
 *  - 受信：フォームと窓口のメールを自動で振り分け（問い合わせ／営業メール／メルマガ）。まとめて取り込むと、リードとタスクができる
 *  - 返信：定型文から下書き → 確認の画面で押したときだけ送る（見本では送らない）
 *  - ホーム：ステージ別の集計（カードを動かすと変わる）／顧客：検索／次に押す場所を枠で示す
 * 見本に足すのは、本物にある機能だけ（automation-hub の knowledge/_crm.md）。ない機能を作って見せない。
 * 2026-12-20（オーナー「操作しなくても、自動で動いて一通りの機能が分かるように」）：「自動で見る」を足した（tour.tsx）。
 *  この見本そのものを、下の scenes の順に動かす（受信 → 商談 → 受注 → ホーム → 返信 → 顧客 → レポート）。自動の間は「やってみること」に印を付けない。
 * 同日（オーナー「ダッシュボードも見せたほうが、受けがいい」）：「レポート」の画面を足した（本物のレポートにある項目から：MRR・続いている契約・
 *  進行中の商談の額と受注見込み額・いちばん大きい顧客の割合・月ごとの動き・流入経路別の成果・サービスごとの月額・最初の返信）。
 *  数字は見本のデータから計算するので、取り込み・受注などの操作のたびに変わる。
 */

type Stage = "new" | "hearing" | "proposal" | "closing" | "won";
type OpenStage = Exclude<Stage, "won">;
type Deal = { id: number; company: string; service: string; source: string; monthly: number; stage: Stage; replied: boolean; log: string[] };
type Task = { id: number; dealId: number; title: string; due: "late" | "today" | "later"; done: boolean };
type Kind = "lead" | "sales" | "news";
type Mail = { id: number; from: string; via: "form" | "mail"; subject: string; kind: Kind; service?: string };
type State = { deals: Deal[]; tasks: Task[]; next: number; inbox: Mail[]; sales: Mail[] };
type View = "deals" | "home" | "customers" | "inbox" | "report";
type SheetState = null | { type: "lead" } | { type: "leadDone"; id: number } | { type: "won"; id: number } | { type: "detail"; id: number }
  | { type: "fetched"; leads: number; sales: number; news: number; first: number } | { type: "reply"; id: number };

const STAGES: { id: OpenStage; name: string }[] = [
  { id: "new", name: "新規リード" },
  { id: "hearing", name: "ヒアリング" },
  { id: "proposal", name: "提案・見積" },
  { id: "closing", name: "クロージング" },
];
const STAGE_NAME: Record<Stage, string> = { new: "新規リード", hearing: "ヒアリング", proposal: "提案・見積", closing: "クロージング", won: "受注" };
const SERVICES: { name: string; monthly: number }[] = [
  { name: "経理代行", monthly: 40000 },
  { name: "業務改善・IT化支援", monthly: 30000 },
  { name: "クラウド会計の導入支援", monthly: 15000 },
  { name: "バックオフィス代行", monthly: 80000 },
  { name: "SNS運用代行", monthly: 25000 },
];
const SOURCES = ["ホームページ", "紹介", "検索", "SNS"];
const KIND: Record<Kind, string> = { lead: "問い合わせ", sales: "営業メール", news: "メルマガ" };
const VIA: Record<Mail["via"], string> = { form: "ホームページのフォーム", mail: "窓口のメール" };
const DUE: Record<Task["due"], string> = { late: "期限切れ", today: "今日", later: "予定" };
// レポート：ステージごとの受注確度（受注見込み額＝月額 × 受注確度）と、図の色
const PROB: Record<OpenStage, number> = { new: 0.1, hearing: 0.3, proposal: 0.5, closing: 0.8 };
const TONES = ["#0670cb", "#55b8f3", "#16334d", "#f2b632", "#7fa6c4"];
// 月ごとの動き：今月より前は作りものの数字。今月ぶんは、見本の操作（リードの登録・取り込み・受注）で増える
const PAST_MONTHS: { m: string; leads: number; won: number }[] = [{ m: "7月", leads: 3, won: 0 }, { m: "8月", leads: 4, won: 1 }, { m: "9月", leads: 2, won: 0 }, { m: "10月", leads: 5, won: 1 }, { m: "11月", leads: 4, won: 0 }];
const SEED_DEALS = 7, SEED_WON = 2;

const seed = (): State => ({
  deals: [
    { id: 1, company: "ひな形商店", service: "経理代行", source: "ホームページ", monthly: 40000, stage: "new", replied: false, log: ["ホームページの問い合わせから登録"] },
    { id: 2, company: "仮名ベーカリー", service: "SNS運用代行", source: "SNS", monthly: 25000, stage: "new", replied: false, log: ["SNSの問い合わせから登録"] },
    { id: 3, company: "サンプル工務店", service: "業務改善・IT化支援", source: "紹介", monthly: 30000, stage: "hearing", replied: true, log: ["電話で状況をうかがった", "紹介から登録"] },
    { id: 4, company: "みほん食堂", service: "クラウド会計の導入支援", source: "検索", monthly: 15000, stage: "proposal", replied: true, log: ["打ち合わせで要望をうかがった", "検索からの問い合わせを登録"] },
    { id: 5, company: "例示クリニック", service: "バックオフィス代行", source: "紹介", monthly: 80000, stage: "closing", replied: true, log: ["見積書を送った", "打ち合わせで要望をうかがった", "紹介から登録"] },
    { id: 6, company: "見本運送", service: "経理代行", source: "紹介", monthly: 60000, stage: "won", replied: true, log: ["受注：契約を登録", "紹介から登録"] },
    { id: 7, company: "テスト商事", service: "SNS運用代行", source: "ホームページ", monthly: 40000, stage: "won", replied: true, log: ["受注：契約を登録", "ホームページの問い合わせから登録"] },
  ],
  tasks: [
    { id: 101, dealId: 1, title: "問い合わせに返信する", due: "today", done: false },
    { id: 102, dealId: 2, title: "問い合わせに返信する", due: "today", done: false },
    { id: 103, dealId: 3, title: "打ち合わせの日程を決める", due: "today", done: false },
    { id: 104, dealId: 4, title: "見積書を送る", due: "late", done: false },
    { id: 105, dealId: 5, title: "契約書の内容を確かめる", due: "today", done: false },
    { id: 106, dealId: 6, title: "月次の資料を受け取る", due: "today", done: false },
  ],
  next: 200,
  // 届いたばかりのもの。自動の振り分けの結果（kind）つき
  inbox: [
    { id: 301, from: "お試し商会", via: "form", subject: "経理代行の相談", kind: "lead", service: "経理代行" },
    { id: 302, from: "作例デザイン室", via: "mail", subject: "クラウド会計を入れたい", kind: "lead", service: "クラウド会計の導入支援" },
    { id: 303, from: "架空マーケティング", via: "mail", subject: "広告運用のご提案", kind: "sales" },
    { id: 304, from: "ダミー通信", via: "mail", subject: "【メルマガ】今月のお知らせ", kind: "news" },
  ],
  sales: [],
});

const statusOf = (d: Deal) => (d.stage === "won" ? "契約中" : d.stage === "new" ? "リード" : "商談中");
const hueOf = (id: number) => id % 5;

function Avatar({ deal }: { deal: Deal }) {
  return <span className="dm-avatar" data-hue={hueOf(deal.id)} aria-hidden="true">{deal.company.slice(0, 1)}</span>;
}

export default function CrmDemo({ steps, doneText, cta, note, onConsult, tourTexts, tourLabels }: { steps: string[]; doneText: string; cta: string; note: string; onConsult: () => void; tourTexts: TourText[]; tourLabels: TourLabels }) {
  const [state, setState] = useState<State>(seed);
  const [view, setView] = useState<View>("deals");
  const [tab, setTab] = useState<OpenStage>("new"); // 幅のせまい画面で見せているステージ
  const [sheet, setSheet] = useState<SheetState>(null);
  const [done, setDone] = useState([false, false, false]);
  const [arrived, setArrived] = useState<number | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [over, setOver] = useState<OpenStage | null>(null);
  const [query, setQuery] = useState("");
  const [toast, showToast] = useToast();
  const app = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ id: number; from: Stage; x: number; y: number; ox: number; oy: number; w: number; active: boolean; el: HTMLElement; ghost: HTMLElement | null; over: OpenStage | null; pid: number } | null>(null);
  const arriveTimer = useRef(0);

  useEffect(() => () => { window.clearTimeout(arriveTimer.current); drag.current?.ghost?.remove(); }, []);

  // 自動で見ている間は、「やってみること」に印を付けない（見ている人がやったことではないため）
  const mark = (i: number) => { if (!tour.auto) setDone((v) => (v[i] ? v : v.map((x, k) => (k === i ? true : x)))); };
  const flash = (id: number) => { setArrived(id); window.clearTimeout(arriveTimer.current); arriveTimer.current = window.setTimeout(() => setArrived(null), 1400); };
  const dealOf = (id: number) => state.deals.find((d) => d.id === id);
  const openTask = (dealId: number) => state.tasks.find((t) => t.dealId === dealId && !t.done && t.due !== "later");

  const open = state.deals.filter((d) => d.stage !== "won");
  const won = state.deals.filter((d) => d.stage === "won");
  const pipeline = open.reduce((a, d) => a + d.monthly, 0);
  const mrr = won.reduce((a, d) => a + d.monthly, 0);
  const todayTasks = state.tasks.filter((t) => t.due !== "later");
  const openTasks = todayTasks.filter((t) => !t.done);
  const lateCount = openTasks.filter((t) => t.due === "late").length;
  const waiting = state.deals.filter((d) => d.stage === "new" && !d.replied);

  function move(id: number, to: OpenStage) {
    const d = dealOf(id);
    if (!d || d.stage === to) return;
    setState((s) => ({ ...s, deals: s.deals.map((x) => (x.id === id ? { ...x, stage: to, log: [`ステージを「${STAGE_NAME[to]}」に変更`, ...x.log] } : x)) }));
    flash(id);
    mark(0);
    showToast(`「${d.company}」を「${STAGE_NAME[to]}」に移しました`);
  }
  function win(id: number) {
    const d = dealOf(id);
    if (!d || d.stage === "won") return;
    setState((s) => ({
      ...s,
      deals: s.deals.map((x) => (x.id === id ? { ...x, stage: "won" as Stage, log: ["受注：契約を登録・顧客フォルダを作成", ...x.log] } : x)),
      tasks: [...s.tasks.map((t) => (t.dealId === id ? { ...t, done: true } : t)), { id: s.next, dealId: id, title: "単価の見直し（更新の60日前）", due: "later" as const, done: false }],
      next: s.next + 1,
    }));
    mark(2);
    setSheet({ type: "won", id });
  }
  function addLead(company: string, service: string, source: string) {
    const svc = SERVICES.find((s) => s.name === service) ?? SERVICES[0];
    const id = state.next;
    setState((s) => ({
      ...s,
      deals: [{ id, company, service: svc.name, source, monthly: svc.monthly, stage: "new", replied: false, log: [`${source}の問い合わせから登録`] }, ...s.deals],
      tasks: [{ id: id + 1, dealId: id, title: "問い合わせに返信する", due: "today", done: false }, ...s.tasks],
      next: s.next + 2,
    }));
    setTab("new");
    setSheet({ type: "leadDone", id });
  }
  /** 確認の画面で「送信する」を押したとき（見本では送らない。実際のシステムも、この画面で押したときだけ送る） */
  function sendReply(id: number) {
    const d = dealOf(id);
    if (!d) return;
    setState((s) => ({ ...s, deals: s.deals.map((x) => (x.id === id ? { ...x, replied: true, log: ["メールを送信：お問い合わせありがとうございます", ...x.log] } : x)), tasks: s.tasks.map((t) => (t.dealId === id && /返信/.test(t.title) ? { ...t, done: true } : t)) }));
    setSheet(null);
    showToast("送信しました（見本なので、実際には送られません）");
  }
  const leadFrom = (m: Mail, id: number): Deal => {
    const svc = SERVICES.find((x) => x.name === m.service) ?? SERVICES[1];
    return { id, company: m.from, service: svc.name, source: m.via === "form" ? "ホームページ" : "メール", monthly: svc.monthly, stage: "new", replied: false, log: [`${VIA[m.via]}から自動で登録：${m.subject}`] };
  };
  /** 受信：届いたものをまとめて取り込む。問い合わせはリードとタスクに、営業メールは分け、メルマガは外す */
  function fetchInbox() {
    const leads = state.inbox.filter((m) => m.kind === "lead");
    const sales = state.inbox.filter((m) => m.kind === "sales");
    const news = state.inbox.filter((m) => m.kind === "news");
    if (!state.inbox.length) return;
    const base = state.next;
    setState((s) => ({
      ...s,
      deals: [...leads.map((m, i) => leadFrom(m, base + i * 2)), ...s.deals],
      tasks: [...leads.map((m, i) => ({ id: base + i * 2 + 1, dealId: base + i * 2, title: "問い合わせに返信する", due: "today" as const, done: false })), ...s.tasks],
      next: s.next + leads.length * 2,
      inbox: [],
      sales: [...sales, ...s.sales],
    }));
    mark(1);
    setTab("new");
    setSheet({ type: "fetched", leads: leads.length, sales: sales.length, news: news.length, first: base });
  }
  /** 営業メールを、人の判断でリードにする／除外する */
  function promote(id: number) {
    const m = state.sales.find((x) => x.id === id);
    if (!m) return;
    const nid = state.next;
    setState((s) => ({ ...s, deals: [leadFrom(m, nid), ...s.deals], tasks: [{ id: nid + 1, dealId: nid, title: "問い合わせに返信する", due: "today", done: false }, ...s.tasks], next: s.next + 2, sales: s.sales.filter((x) => x.id !== id) }));
    showToast(`「${m.from}」をリードにしました`);
  }
  function dismiss(id: number) {
    const m = state.sales.find((x) => x.id === id);
    if (!m) return;
    setState((s) => ({ ...s, sales: s.sales.filter((x) => x.id !== id) }));
    showToast("除外しました。同じ相手は、次から自動で外します");
  }
  function toggleTask(id: number) {
    const t = state.tasks.find((x) => x.id === id);
    if (!t) return;
    const d = dealOf(t.dealId);
    // 「返信する」のタスクは、ホームの「返信待ちのリード」と同じことを指す。片方だけが残らないよう、一緒に動かす
    const isReply = /返信/.test(t.title);
    setState((s) => ({
      ...s,
      tasks: s.tasks.map((x) => (x.id === id ? { ...x, done: !x.done } : x)),
      deals: d ? s.deals.map((x) => (x.id === d.id ? { ...x, replied: isReply ? !t.done : x.replied, log: !t.done ? [`タスクを完了：${t.title}`, ...x.log] : x.log } : x)) : s.deals,
    }));
    if (!t.done) showToast("タスクを完了にしました");
  }
  function reset(quiet = false) {
    setState(seed()); setView("deals"); setTab("new"); setSheet(null); setDone([false, false, false]); setArrived(null); setQuery(""); setDragId(null); setOver(null);
    showToast(quiet ? "" : "最初の状態に戻しました");
  }

  /* ── カードをマウスでつかんで動かす（タッチは、ページのスクロールとぶつかるので使わない） ── */
  function onDown(e: RPointerEvent<HTMLLIElement>, d: Deal) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    if ((e.target as Element).closest("select, button, label")) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    drag.current = { id: d.id, from: d.stage, x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, w: r.width, active: false, el, ghost: null, over: null, pid: e.pointerId };
    el.setPointerCapture(e.pointerId);
  }
  function onMove(e: RPointerEvent<HTMLLIElement>) {
    const g = drag.current;
    if (!g) return;
    if (!g.active) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return;
      g.active = true;
      const ghost = g.el.cloneNode(true) as HTMLElement;
      ghost.classList.add("dm-ghost");
      ghost.removeAttribute("data-id");
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.width = `${g.w}px`;
      app.current?.appendChild(ghost);
      g.ghost = ghost;
      setDragId(g.id);
    }
    // 持ち上げたカードの位置は、見本の枠の左上からの距離で決める（古いブラウザでは、枠の中の position: fixed が枠を基準にするため）
    const box = app.current?.getBoundingClientRect();
    if (g.ghost && box) g.ghost.style.transform = `translate3d(${Math.round(e.clientX - box.left - g.ox)}px, ${Math.round(e.clientY - box.top - g.oy)}px, 0) rotate(1.5deg)`;
    // 落とす先は「どの列の上にいるか（横の位置）」で決める。列の高さは中身しだいなので、カードの少ない列の下の空いた所に
    // 落としても、その列に入るようにする（2026-12-20：実際の Chrome で、列の下端より 4px 下に落として何も起きなかった）
    const board = app.current?.querySelector<HTMLElement>(".dm-board")?.getBoundingClientRect();
    let st: OpenStage | null = null;
    if (board && e.clientY > board.top - 48 && e.clientY < board.bottom + 48) {
      for (const lane of app.current?.querySelectorAll<HTMLElement>("[data-lane]") ?? []) {
        const r = lane.getBoundingClientRect();
        if (r.width && e.clientX >= r.left - 5 && e.clientX <= r.right + 5) { st = lane.dataset.lane as OpenStage; break; }
      }
    }
    if (st !== g.over) { g.over = st; setOver(st); }
  }
  function endDrag(e: RPointerEvent<HTMLLIElement>, commit: boolean) {
    const g = drag.current;
    if (!g) return;
    drag.current = null;
    try { g.el.releasePointerCapture(g.pid); } catch { /* すでに外れている */ }
    g.ghost?.remove();
    if (!g.active) return;
    setDragId(null);
    setOver(null);
    if (commit && g.over && g.over !== g.from) move(g.id, g.over);
    e.preventDefault();
  }

  /* ── 自動で見る：この見本を、決めた順番で動かす。押すのは画面の上の矢印で、処理は人が押したときと同じものを呼ぶ ── */
  const api = useRef({ setView, setTab, setSheet, setQuery, setDragId, setOver, fetchInbox, move, win, sendReply, flash, waiting, sheet, found: [] as Deal[] });
  const A = () => api.current;
  const card = (id: number) => () => app.current?.querySelector(`.dm-card[data-id="${id}"]`);
  const side = (label: string) => () => [...(app.current?.querySelectorAll(".dm-side-item") ?? [])].find((b) => b.textContent?.includes(label));
  const stageTab = (i: number) => () => app.current?.querySelectorAll(".dm-tabs button")[i];
  const scenes: Scene[] = [
    { key: "inbox", play: async (t) => {
      await t.press(side("受信"), () => A().setView("inbox"));
      await t.top(); await t.wait(2600);
      await t.press(".dm-head .dm-btn.is-primary", () => A().fetchInbox());
      await t.wait(3000);
    } },
    { key: "deals", play: async (t) => {
      const s = A().sheet; const id = s && s.type === "fetched" ? s.first : 200;
      await t.press(".dm-sheet .dm-btn.is-primary", () => { A().setSheet(null); A().setView("deals"); A().setTab("new"); A().flash(id); });
      await t.top(); await t.wait(1500);
      if (t.narrow()) {
        await t.press(() => card(id)()?.querySelector(".dm-pick"), () => A().move(id, "hearing"));
        await t.wait(1100);
        await t.press(stageTab(1), () => { A().setTab("hearing"); A().flash(id); });
      } else {
        await t.carry(card(id), ".dm-lane[data-lane=\"hearing\"]", { lift: () => A().setDragId(id), over: () => A().setOver("hearing"), drop: () => { A().setDragId(null); A().setOver(null); A().move(id, "hearing"); } });
      }
      await t.wait(1700);
    } },
    { key: "won", play: async (t) => {
      if (t.narrow()) { await t.press(stageTab(3), () => A().setTab("closing")); await t.wait(700); }
      await t.press(".dm-btn.is-win", () => A().win(5));
      await t.wait(3500);
    } },
    { key: "home", play: async (t) => {
      await t.press(".dm-sheet .dm-btn.is-primary", () => { A().setSheet(null); A().setView("home"); });
      await t.top(); await t.wait(900);
      await t.point(".dm-stats li:nth-child(2)");
      await t.wait(2400);
    } },
    { key: "reply", play: async (t) => {
      const id = A().waiting[0]?.id ?? 1;
      await t.press(".dm-rows .dm-btn.is-small", () => A().setSheet({ type: "reply", id }));
      await t.wait(2800);
      await t.press(".dm-sheet .dm-btn.is-primary", () => A().sendReply(id));
      await t.wait(1900);
    } },
    { key: "customers", play: async (t) => {
      await t.press(side("顧客"), () => A().setView("customers"));
      await t.top(); await t.wait(1000);
      await t.point(".dm-search");
      await t.type("経理", (q) => A().setQuery(q));
      await t.wait(1200);
      await t.press(".dm-cust-row", () => { const d = A().found[0]; if (d) A().setSheet({ type: "detail", id: d.id }); });
      await t.wait(2800);
      await t.press(".dm-sheet .dm-btn.is-block", () => A().setSheet(null));
      await t.wait(400);
    } },
    { key: "report", play: async (t) => {
      await t.press(side("レポート"), () => { A().setQuery(""); A().setView("report"); });
      await t.top(); await t.wait(900);
      await t.point(".dm-stats li:first-child");
      await t.wait(2200);
      await t.point(".dm-donut");
      await t.wait(2600);
    } },
  ];
  const tour = useTour({ app, scenes, reset: (to) => { reset(true); if (to === "manual") showToast("ここからは、自由にさわって試せます"); } });

  const sheetDeal = sheet && "id" in sheet ? dealOf(sheet.id) : undefined;
  const navItems: { id: View; label: string; icon: IcName; badge?: number }[] = [
    { id: "home", label: "ホーム", icon: "home", badge: openTasks.length },
    { id: "inbox", label: "受信", icon: "inbox", badge: state.inbox.length },
    { id: "customers", label: "顧客", icon: "building" },
    { id: "deals", label: "商談", icon: "board" },
    { id: "report", label: "レポート", icon: "chart" },
  ];
  /* 次に押す場所を、青い枠で示す（3つの「やってみること」のうち、まだのものの最初）。
   * 動かさない（点滅させない）。小窓が開いている間は出さない */
  // どの順番で試してもよい：いま開いている画面でできる手順があれば、その場所を示す。なければ、まだの手順がある画面のメニューを示す
  const todo = sheet ? [] : [0, 1, 2].filter((i) => !done[i]);
  const closing = open.find((d) => d.stage === "closing");
  const step = view === "deals" ? (todo.includes(0) ? 0 : todo.includes(2) && closing ? 2 : -1) : view === "inbox" ? (todo.includes(1) && state.inbox.length ? 1 : -1) : -1;
  const guideCard = step === 0 ? (open.find((d) => d.stage === tab) ?? open.find((d) => d.stage === "new") ?? open[0])?.id : undefined;
  const elsewhere = step >= 0 ? undefined : todo.find((i) => (i === 1 ? view !== "inbox" : view !== "deals"));
  const guideNav: View | null = elsewhere === undefined ? null : elsewhere === 1 ? "inbox" : "deals";
  const g = (on: boolean) => (on && !tour.auto ? " is-guide" : "");
  const stageMax = Math.max(1, ...STAGES.map((st) => open.filter((d) => d.stage === st.id).reduce((a, d) => a + d.monthly, 0)));
  const q = query.trim();
  const found = q ? state.deals.filter((d) => (d.company + d.service + d.source).includes(q)) : state.deals;
  api.current = { setView, setTab, setSheet, setQuery, setDragId, setOver, fetchInbox, move, win, sendReply, flash, waiting, sheet, found };
  /* レポートの数字（どれも、見本のデータから計算する） */
  const weighted = Math.round(open.reduce((a, d) => a + d.monthly * PROB[d.stage as OpenStage], 0));
  const topShare = mrr ? Math.round((Math.max(...won.map((d) => d.monthly)) / mrr) * 100) : null;
  const months = [...PAST_MONTHS, { m: "12月", leads: 3 + Math.max(0, state.deals.length - SEED_DEALS), won: Math.max(0, won.length - SEED_WON) }];
  const monthMax = Math.max(1, ...months.map((x) => Math.max(x.leads, x.won)));
  const sources = [...new Set(state.deals.map((d) => d.source))].map((name) => { const list = state.deals.filter((d) => d.source === name); const w = list.filter((d) => d.stage === "won").length; return { name, leads: list.length, won: w, rate: Math.round((w / list.length) * 100) }; }).sort((a, b) => b.leads - a.leads);
  const byService = [...new Set(won.map((d) => d.service))].map((name) => ({ name, sum: won.filter((d) => d.service === name).reduce((a, d) => a + d.monthly, 0) })).sort((a, b) => b.sum - a.sum);
  let acc = 0;
  const donut = byService.map((x, i) => { const from = acc; acc += mrr ? (x.sum / mrr) * 100 : 0; return `${TONES[i % TONES.length]} ${from.toFixed(2)}% ${acc.toFixed(2)}%`; }).join(", ");

  return (
    <div className="dm-wrap">
      <TourHead tour={tour} labels={tourLabels}>
        <TryList steps={steps} done={done} label="この見本でためせること" now={step >= 0 ? step : elsewhere} />
      </TourHead>
      <div className={`dm-app dm-crm${dragId !== null && !tour.auto ? " is-dragging" : ""}${tour.auto ? " is-auto" : ""}`} ref={app}>
        <AutoCtx.Provider value={tour.auto}>
        <div className="dm-bar" inert={tour.auto}>
          <span className="dm-bar-name"><LogoSymbol size={18} />顧客管理</span>
          <span className="dm-bar-tag">見本</span>
          <button type="button" className="dm-bar-reset" onClick={() => reset()}><Ic name="reset" size={15} />最初に戻す</button>
        </div>
        <div className="dm-body" inert={tour.auto}>
          <nav className="dm-side" aria-label="見本のメニュー">
            {navItems.map((n) => (
              <button key={n.id} type="button" className={`dm-side-item${g(guideNav === n.id)}`} aria-pressed={view === n.id} onClick={() => setView(n.id)}>
                <Ic name={n.icon} size={17} /><span>{n.label}</span>
                {n.badge ? <b className="dm-badge">{n.badge}</b> : null}
              </button>
            ))}
          </nav>
          <div className="dm-main">
            {view === "deals" && (
              <div className="dm-view">
                <div className="dm-head">
                  <div><h4 className="dm-title">商談</h4><p className="dm-sub">進行中 {open.length}件・受注見込み 月額{yen(pipeline)}</p></div>
                  <button type="button" className="dm-btn is-primary" onClick={() => setSheet({ type: "lead" })}><Ic name="plus" />リードを登録</button>
                </div>
                <p className="dm-hint"><Ic name="grip" size={15} /><span className="dm-hint-wide">カードをつかんで動かすか、カードの欄からステージを選びます</span><span className="dm-hint-narrow">カードの欄からステージを選ぶと、商談が動きます</span></p>
                <div className="dm-tabs" role="group" aria-label="表示するステージ">
                  {STAGES.map((s) => (
                    <button key={s.id} type="button" className={g(step === 2 && !!closing && s.id === "closing" && tab !== "closing").trim() || undefined} aria-pressed={tab === s.id} onClick={() => setTab(s.id)}>{s.name}<b>{open.filter((d) => d.stage === s.id).length}</b></button>
                  ))}
                </div>
                <div className="dm-board">
                  {STAGES.map((s) => {
                    const list = open.filter((d) => d.stage === s.id);
                    return (
                      <section key={s.id} className="dm-lane" data-lane={s.id} data-active={tab === s.id} data-over={over === s.id && dragId !== null}>
                        <header className="dm-lane-head">
                          <h5>{s.name}</h5>
                          <span className="dm-lane-sum">{list.length}件{list.length > 0 && `・${yen(list.reduce((a, d) => a + d.monthly, 0))}`}</span>
                        </header>
                        <ul className="dm-cards">
                          {list.map((d) => {
                            const t = openTask(d.id);
                            return (
                              <li key={d.id} data-id={d.id} className={`dm-card${dragId === d.id ? " is-lifted" : ""}${arrived === d.id ? " is-arrived" : ""}`}
                                onPointerDown={(e) => onDown(e, d)} onPointerMove={onMove} onPointerUp={(e) => endDrag(e, true)} onPointerCancel={(e) => endDrag(e, false)}>
                                <div className="dm-card-top"><Avatar deal={d} /><b className="dm-card-name">{d.company}</b></div>
                                <p className="dm-card-svc">{d.service}</p>
                                <p className="dm-card-fee">月額 {yen(d.monthly)}</p>
                                <div className="dm-na">
                                  {t ? <><span className={`dm-due is-${t.due}`}>{DUE[t.due]}</span><span className="dm-na-text">{t.title}</span></> : <span className="dm-na-none">次の対応を入れる</span>}
                                </div>
                                <label className={`dm-pick${g(guideCard === d.id)}`}>
                                  <span className="visually-hidden">{d.company}のステージ</span>
                                  <select value={d.stage} onChange={(e) => move(d.id, e.target.value as OpenStage)}>
                                    {STAGES.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                                  </select>
                                </label>
                                {d.stage === "closing" && <button type="button" className={`dm-btn is-win${g(step === 2 && closing?.id === d.id)}`} onClick={() => win(d.id)}><Ic name="flag" size={15} />受注にする</button>}
                              </li>
                            );
                          })}
                        </ul>
                        {list.length === 0 && <p className="dm-lane-empty">このステージの商談はありません</p>}
                      </section>
                    );
                  })}
                </div>
              </div>
            )}

            {view === "home" && (
              <div className="dm-view">
                <div className="dm-head">
                  <div><h4 className="dm-title">ホーム</h4><p className="dm-sub">今日のタスク {openTasks.length}件・返信待ち {waiting.length}件</p></div>
                </div>
                <ul className="dm-stats">
                  <li><span className="dm-stat-label">契約中の顧客</span><b className="dm-stat-num">{won.length}<i>社</i></b></li>
                  <li><span className="dm-stat-label">月額の合計</span><b className="dm-stat-num">{man(mrr).replace("万円", "")}<i>万円</i></b></li>
                  <li><span className="dm-stat-label">進行中の商談</span><b className="dm-stat-num">{open.length}<i>件</i></b></li>
                  <li className={lateCount ? "is-warn" : ""}><span className="dm-stat-label">期限切れ</span><b className="dm-stat-num">{lateCount}<i>件</i></b></li>
                </ul>
                <section className="dm-panel">
                  <h5 className="dm-panel-title"><Ic name="chart" />ステージ別の商談<small>受注見込み 月額{yen(pipeline)}</small></h5>
                  <ul className="dm-bars">
                    {STAGES.map((st) => {
                      const list = open.filter((d) => d.stage === st.id);
                      const sum = list.reduce((a, d) => a + d.monthly, 0);
                      return (
                        <li key={st.id}>
                          <span className="dm-bars-name">{st.name}</span>
                          <span className="dm-bars-track" aria-hidden="true"><i data-lane={st.id} style={{ width: `${sum ? Math.max(4, Math.round((sum / stageMax) * 100)) : 0}%` }} /></span>
                          <span className="dm-bars-val">{list.length}件・{man(sum)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
                <div className="dm-cols">
                  <section className="dm-panel">
                    <h5 className="dm-panel-title"><Ic name="mail" />返信待ちのリード<span className="dm-count">{waiting.length}</span></h5>
                    {waiting.length ? (
                      <ul className="dm-rows">
                        {waiting.map((d) => (
                          <li key={d.id}>
                            <Avatar deal={d} />
                            <span className="dm-row-main"><b>{d.company}</b><small>{d.source}</small></span>
                            <button type="button" className="dm-btn is-small" onClick={() => setSheet({ type: "reply", id: d.id })}><Ic name="mail" size={14} />返信を書く</button>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="dm-empty">返信待ちのリードはありません</p>}
                  </section>
                  <section className="dm-panel">
                    <h5 className="dm-panel-title"><Ic name="list" />今日のタスク<span className="dm-count">{openTasks.length}</span></h5>
                    <ul className="dm-rows">
                      {todayTasks.map((t) => (
                        <li key={t.id} className={t.done ? "is-done" : ""}>
                          <button type="button" className="dm-check" aria-pressed={t.done} aria-label={`${dealOf(t.dealId)?.company ?? ""}：${t.title}`} onClick={() => toggleTask(t.id)}>{t.done && <Ic name="check" size={13} />}</button>
                          <span className="dm-row-main"><b>{t.title}</b><small>{dealOf(t.dealId)?.company}</small></span>
                          {!t.done && <span className={`dm-due is-${t.due}`}>{DUE[t.due]}</span>}
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            )}

            {view === "inbox" && (
              <div className="dm-view">
                <div className="dm-head">
                  <div><h4 className="dm-title">受信</h4><p className="dm-sub">フォームと窓口のメールを、自動で振り分けます</p></div>
                  {state.inbox.length > 0 && <button type="button" className={`dm-btn is-primary${g(step === 1)}`} onClick={fetchInbox}><Ic name="inbox" />まとめて取り込む</button>}
                </div>
                {state.inbox.length > 0 ? (
                  <>
                    <div className="dm-mail-head" aria-hidden="true"><span>差出人・件名</span><span>届いた場所</span><span>自動の振り分け</span></div>
                    <ul className="dm-mails">
                      {state.inbox.map((m) => (
                        <li key={m.id}>
                          <span className="dm-mail-main"><b>{m.from}</b><small>{m.subject}</small></span>
                          <span className="dm-mail-via">{VIA[m.via]}</span>
                          <span className="dm-mail-kind"><i className="dm-pill" data-s={m.kind === "lead" ? "deal" : m.kind === "sales" ? "wait" : "idle"}>{KIND[m.kind]}</i></span>
                        </li>
                      ))}
                    </ul>
                    <p className="dm-hint"><Ic name="shield" size={15} /><span>営業メールとメルマガは、リードに登録しません</span></p>
                  </>
                ) : <p className="dm-empty is-box">新しい問い合わせはありません。5分ごとに自動で確かめます</p>}
                {state.sales.length > 0 && (
                  <section className="dm-panel">
                    <h5 className="dm-panel-title"><Ic name="alert" />営業メール<span className="dm-count">{state.sales.length}</span><small>リードにするかは、人が決めます</small></h5>
                    <ul className="dm-rows">
                      {state.sales.map((m) => (
                        <li key={m.id}>
                          <span className="dm-row-main"><b>{m.from}</b><small>{m.subject}</small></span>
                          <span className="dm-row-acts">
                            <button type="button" className="dm-btn is-small" onClick={() => promote(m.id)}>リードにする</button>
                            <button type="button" className="dm-btn is-small" onClick={() => dismiss(m.id)}>除外</button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

            {view === "report" && (
              <div className="dm-view dm-rep">
                <div className="dm-head">
                  <div><h4 className="dm-title">レポート</h4><p className="dm-sub">記録した内容から計算しています</p></div>
                </div>
                <ul className="dm-stats">
                  <li><span className="dm-stat-label">MRR（月額合計）</span><b className="dm-stat-num">{man(mrr).replace("万円", "")}<i>万円</i></b><span className="dm-stat-sub">年にすると {man(mrr * 12)}</span></li>
                  <li><span className="dm-stat-label">続いている契約</span><b className="dm-stat-num">{won.length}<i>件</i></b><span className="dm-stat-sub">契約中の顧客 {won.length}社</span></li>
                  <li><span className="dm-stat-label">進行中の商談の額</span><b className="dm-stat-num">{man(pipeline).replace("万円", "")}<i>万円</i></b><span className="dm-stat-sub">受注見込み額 {yen(weighted)}</span></li>
                  <li className={topShare !== null && topShare >= 50 ? "is-warn" : ""}><span className="dm-stat-label">いちばん大きい顧客の割合</span><b className="dm-stat-num">{topShare === null ? "—" : topShare}{topShare !== null && <i>%</i>}</b><span className="dm-stat-sub">{topShare !== null && topShare >= 50 ? "1社に寄っています" : "MRRに占める割合"}</span></li>
                </ul>
                <div className="dm-rep-grid">
                  <div className="dm-rep-col">
                    <section className="dm-panel">
                      <h5 className="dm-panel-title"><Ic name="chart" />月ごとの動き<small className="dm-keys"><i data-k="lead" />リード<i data-k="won" />受注</small></h5>
                      <div className="dm-months" role="img" aria-label={months.map((x) => `${x.m}：リード${x.leads}件・受注${x.won}件`).join("、")}>
                        {months.map((x) => (
                          <div key={x.m} className="dm-month" aria-hidden="true">
                            <div className="dm-mbars">
                              <span className="dm-mb"><em>{x.leads || ""}</em><i style={{ height: `${Math.round((x.leads / monthMax) * 78)}px` }} /></span>
                              <span className="dm-mb is-won"><em>{x.won || ""}</em><i style={{ height: `${Math.round((x.won / monthMax) * 78)}px` }} /></span>
                            </div>
                            <span className="dm-month-name">{x.m}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                    <section className="dm-panel">
                      <h5 className="dm-panel-title"><Ic name="inbox" />流入経路別の成果</h5>
                      <div className="dm-src-head" aria-hidden="true"><span>流入経路</span><span>リード数</span><span>受注</span><span>受注率</span></div>
                      <ul className="dm-src">
                        {sources.map((x) => <li key={x.name}><b>{x.name}</b><span><span className="visually-hidden">リード数 </span>{x.leads}件</span><span><span className="visually-hidden">受注 </span>{x.won}件</span><span><span className="visually-hidden">受注率 </span>{x.rate}%</span></li>)}
                      </ul>
                    </section>
                  </div>
                  <div className="dm-rep-col">
                    <section className="dm-panel">
                      <h5 className="dm-panel-title"><Ic name="yen" />サービスごとの月額</h5>
                      <div className="dm-donut-wrap">
                        <div className="dm-donut" style={{ background: `conic-gradient(${donut || "#e4eef7 0 100%"})` }} role="img" aria-label={`サービスごとの月額：${byService.map((x) => `${x.name} ${yen(x.sum)}`).join("、")}`}>
                          <span className="dm-donut-in" aria-hidden="true"><b>{man(mrr)}</b><small>MRR</small></span>
                        </div>
                        <ul className="dm-legend">
                          {byService.map((x, i) => <li key={x.name}><i style={{ background: TONES[i % TONES.length] }} /><span>{x.name}</span><b>{yen(x.sum)}</b></li>)}
                        </ul>
                      </div>
                    </section>
                    <section className="dm-panel">
                      <h5 className="dm-panel-title"><Ic name="mail" />問い合わせへの最初の返信</h5>
                      <ul className="dm-stats is-two">
                        <li><span className="dm-stat-label">真ん中の値</span><b className="dm-stat-num">3<i>時間</i></b></li>
                        <li className={waiting.length ? "is-warn" : ""}><span className="dm-stat-label">返信待ち</span><b className="dm-stat-num">{waiting.length}<i>件</i></b></li>
                      </ul>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {view === "customers" && (
              <div className="dm-view">
                <div className="dm-head">
                  <div><h4 className="dm-title">顧客</h4><p className="dm-sub">登録 {state.deals.length}社・契約中 {won.length}社</p></div>
                  <button type="button" className="dm-btn is-primary" onClick={() => setSheet({ type: "lead" })}><Ic name="plus" />リードを登録</button>
                </div>
                <label className="dm-search">
                  <Ic name="search" size={16} /><span className="visually-hidden">顧客を探す</span>
                  <input type="search" value={query} placeholder="会社名・サービスで探す" autoComplete="off" maxLength={20} onChange={(e) => setQuery(e.target.value)} />
                </label>
                {found.length === 0 && <p className="dm-empty">「{q}」に合う顧客はありません</p>}
                <div className="dm-cust-head" aria-hidden="true"><span>会社名</span><span>ステータス</span><span>サービス</span><span>月額</span></div>
                <ul className="dm-cust">
                  {found.map((d) => (
                    <li key={d.id}>
                      <button type="button" className={arrived === d.id ? "dm-cust-row is-arrived" : "dm-cust-row"} onClick={() => setSheet({ type: "detail", id: d.id })}>
                        <span className="dm-cust-name"><Avatar deal={d} /><b>{d.company}</b></span>
                        <span className="dm-cust-status"><i className="dm-pill" data-s={d.stage === "won" ? "won" : d.stage === "new" ? "lead" : "deal"}>{statusOf(d)}</i></span>
                        <span className="dm-cust-svc">{d.service}</span>
                        <span className="dm-cust-fee">{yen(d.monthly)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {sheet?.type === "lead" && <LeadForm onClose={() => setSheet(null)} onSubmit={addLead} />}
          {sheet?.type === "leadDone" && sheetDeal && (
            <Sheet title="リードを登録しました" onClose={() => setSheet(null)}>
              <p className="dm-sheet-lead">1回の登録で、ここまで作られます。</p>
              <RunList items={[
                { icon: "building", text: `顧客「${sheetDeal.company}」を登録` },
                { icon: "board", text: `商談を作成（新規リード・月額${yen(sheetDeal.monthly)}）` },
                { icon: "list", text: "タスク「問い合わせに返信する」を今日の期限で追加" },
                { icon: "doc", text: "対応の記録に問い合わせを追加" },
              ]} />
              <button type="button" data-first className="dm-btn is-primary is-block" onClick={() => { setSheet(null); setView("deals"); setTab("new"); flash(sheetDeal.id); }}>商談の画面で見る</button>
            </Sheet>
          )}
          {sheet?.type === "fetched" && (
            <Sheet title="取り込みました" onClose={() => setSheet(null)}>
              <p className="dm-sheet-lead">届いた {sheet.leads + sheet.sales + sheet.news}件を、中身で振り分けました。</p>
              <RunList items={[
                { icon: "building", text: `問い合わせ ${sheet.leads}件を、リードとして登録` },
                { icon: "list", text: `返信のタスクを ${sheet.leads}件追加（期限：今日）` },
                { icon: "alert", text: `営業メール ${sheet.sales}件は、リードにせず分ける` },
                { icon: "shield", text: `メルマガ ${sheet.news}件は外す` },
              ]} />
              <button type="button" data-first className="dm-btn is-primary is-block" onClick={() => { setSheet(null); setView("deals"); setTab("new"); flash(sheet.first); }}>商談の画面で見る</button>
            </Sheet>
          )}
          {sheet?.type === "reply" && sheetDeal && (
            <Sheet title="返信の下書き" onClose={() => setSheet(null)} wide>
              <dl className="dm-info is-rows">
                <div><dt>宛先</dt><dd>{sheetDeal.company} ご担当者さま</dd></div>
                <div><dt>件名</dt><dd>お問い合わせありがとうございます</dd></div>
              </dl>
              <p className="dm-draft">{`${sheetDeal.company} ご担当者さま\n\nお問い合わせありがとうございます。\n${sheetDeal.service}について、30分ほどオンラインでお話をうかがえればと思います。\nご都合のよい日時を、2〜3つお知らせください。`}</p>
              <p className="dm-sheet-note"><Ic name="shield" size={15} /><span>定型文から作った下書きです。送るのは、この確認の画面で押したときだけです。</span></p>
              <button type="button" data-first className="dm-btn is-primary is-block" onClick={() => sendReply(sheetDeal.id)}><Ic name="send" size={15} />この内容で送信する</button>
            </Sheet>
          )}
          {sheet?.type === "won" && sheetDeal && (
            <Sheet title={`「${sheetDeal.company}」を受注にしました`} onClose={() => setSheet(null)}>
              <p className="dm-sheet-lead">1回の操作で、ここまで進みます。</p>
              <RunList items={[
                { icon: "doc", text: `契約を登録（${sheetDeal.service}・月額${yen(sheetDeal.monthly)}）` },
                { icon: "user", text: "顧客のステータスを「契約中」に変更" },
                { icon: "clock", text: "更新の60日前に、単価の見直しのタスクを追加" },
                { icon: "folder", text: "顧客フォルダを作成（Google ドライブ）" },
                { icon: "yen", text: "会計ソフトに取引先を登録" },
              ]} />
              <button type="button" data-first className="dm-btn is-primary is-block" onClick={() => { setSheet(null); setView("home"); }}>ホームで数字を見る</button>
            </Sheet>
          )}
          {sheet?.type === "detail" && sheetDeal && (
            <Sheet title={sheetDeal.company} onClose={() => setSheet(null)} wide>
              <ol className="dm-steps" aria-label="顧客のステータス">
                {["リード", "商談中", "契約中"].map((s) => <li key={s} className={statusOf(sheetDeal) === s ? "is-now" : ""}>{s}</li>)}
              </ol>
              <dl className="dm-info">
                <div><dt>サービス</dt><dd>{sheetDeal.service}</dd></div>
                <div><dt>流入経路</dt><dd>{sheetDeal.source}</dd></div>
                <div><dt>月額</dt><dd>{yen(sheetDeal.monthly)}</dd></div>
                <div><dt>ステージ</dt><dd>{STAGE_NAME[sheetDeal.stage]}</dd></div>
                {sheetDeal.stage === "won" && <div><dt>連携</dt><dd>顧客フォルダ・会計ソフトの取引先を登録済み</dd></div>}
              </dl>
              <h5 className="dm-log-title">活動履歴</h5>
              <ul className="dm-log">
                {sheetDeal.log.map((l, i) => <li key={`${i}-${l}`}>{l}</li>)}
              </ul>
              <button type="button" data-first className="dm-btn is-block" onClick={() => setSheet(null)}>閉じる</button>
            </Sheet>
          )}
          <div className="dm-toast-at"><p className="dm-toast" role="status" aria-live="polite">{toast}</p></div>
        </div>
        </AutoCtx.Provider>
        <TourLayer tour={tour} texts={tourTexts} labels={tourLabels} />
      </div>
      <div className="dm-foot">
        {done.every(Boolean) && !tour.auto
          ? <p className="dm-foot-done"><span>{doneText}</span><button type="button" className="dm-foot-cta" onClick={onConsult}>{cta}<Ic name="arrow" size={17} /></button></p>
          : <p className="dm-foot-note">{note}</p>}
      </div>
    </div>
  );
}

function LeadForm({ onClose, onSubmit }: { onClose: () => void; onSubmit: (company: string, service: string, source: string) => void }) {
  const [company, setCompany] = useState("ためし工房");
  const [service, setService] = useState(SERVICES[1].name);
  const [source, setSource] = useState(SOURCES[0]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(company.trim().slice(0, 16) || "ためし工房", service, source);
  };
  return (
    <Sheet title="リードを登録" onClose={onClose}>
      <form className="dm-form" onSubmit={submit}>
        <label className="dm-field"><span className="dm-field-name">会社名</span><input type="text" value={company} maxLength={16} autoComplete="off" onChange={(e) => setCompany(e.target.value)} /></label>
        <label className="dm-field"><span className="dm-field-name">相談のサービス</span>
          <select value={service} onChange={(e) => setService(e.target.value)}>{SERVICES.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}</select>
        </label>
        <label className="dm-field"><span className="dm-field-name">流入経路</span>
          <select value={source} onChange={(e) => setSource(e.target.value)}>{SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        </label>
        <button type="submit" className="dm-btn is-primary is-block">登録する</button>
      </form>
    </Sheet>
  );
}
