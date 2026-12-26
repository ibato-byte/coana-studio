import { FormEvent, useEffect, useRef, useState } from "react";
import { LogoSymbol } from "./logo";
import { AutoCtx, Ic, RunList, Sheet, TryList, useToast, type IcName } from "./demoParts";
import { TourHead, TourLayer, useTour, type Scene, type TourLabels, type TourText } from "./tour";

/* ───────────────────────── 自動化の管理システムの操作できる見本 ─────────────────────────
 * 動いている自動化の一覧（状態・前回・次回）、人の確認が要るもの、実行の記録、新しい自動化の依頼。
 * 実際のシステムと同じ考え方：ふだんは見るだけ、止まった・確認が要るときだけ人が動く。
 * データは作りもの（自動化の名前は、支援事例で挙げている業務の種類から）。通信はしない。
 * 2026-12-20：行を押すと、その自動化の「実行の流れ」と予定が開く。上に今月の実行の数。次に押す場所を枠で示す。
 * 同日：「自動で見る」（tour.tsx）。この見本そのものを、下の scenes の順に動かす（一覧 → 確認 → 流れ → 停止と再開 → 依頼）。
 */

type Status = "ok" | "wait" | "running" | "paused" | "prep";
type Auto = { id: number; name: string; desc: string; icon: IcName; status: Status; last: string; next: string; every: string; steps: string[] };
type Filter = "all" | "wait" | "ok" | "paused";
type Log = { id: number; time: string; name: string; result: string; ok: boolean };

const STATUS: Record<Status, string> = { ok: "順調", wait: "確認待ち", running: "実行中", paused: "停止中", prep: "準備中" };
const EXAMPLES = ["毎週月曜に、売上の集計をチャットへ送る", "入金を毎朝確かめて、未入金を知らせる", "問い合わせを一覧に記録して、担当に知らせる"];

const seedAutos = (): Auto[] => [
  { id: 1, name: "請求書の回収と振込データの作成", desc: "月末に請求書を集め、振込データを作ります", icon: "yen", status: "wait", last: "先月 成功", next: "確認のあと", every: "毎月末",
    steps: ["メールから請求書を集める", "金額と振込先を読み取る", "振込データを作る", "人が内容を承認する", "銀行に取り込める形で保存する"] },
  { id: 2, name: "シフト・勤怠の転記", desc: "毎朝、勤怠のデータを給与計算へ写します", icon: "clock", status: "ok", last: "今朝 6:10 成功", next: "明日 6:10", every: "毎朝 6:10",
    steps: ["勤怠のデータを取得する", "日付と氏名を照らし合わせる", "給与計算へ転記する", "結果を記録する"] },
  { id: 3, name: "サイトの毎日の点検", desc: "表示・リンク・検索対策を毎朝確かめます", icon: "globe", status: "ok", last: "今朝 6:00 成功", next: "明日 6:00", every: "毎朝 6:00",
    steps: ["全ページを開いて表示を確かめる", "リンク切れを調べる", "検索向けの情報を確かめる", "異常があれば知らせる"] },
  { id: 4, name: "スタッフへの期限の案内", desc: "締め切りの3日前と当日に、LINEで知らせます", icon: "send", status: "ok", last: "昨日 9:00 成功", next: "3日後 9:00", every: "締め切りの3日前と当日",
    steps: ["期限の一覧を読む", "対象の人を選ぶ", "LINEで知らせる", "送った記録を残す"] },
  { id: 5, name: "SNSの週次レポート", desc: "毎週月曜に、先週の数字をまとめて送ります", icon: "doc", status: "ok", last: "月曜 9:00 成功", next: "次の月曜 9:00", every: "毎週月曜 9:00",
    steps: ["先週の数字を集める", "前の週と比べる", "レポートにまとめる", "チャットへ送る"] },
  { id: 6, name: "問い合わせの月次集計", desc: "月初に、前月の問い合わせを集計します", icon: "list", status: "paused", last: "2か月前 成功", next: "停止中", every: "毎月1日",
    steps: ["前月の問い合わせを集める", "入口ごとに数える", "表にまとめる", "共有する"] },
];
const PREP_STEPS = ["依頼の内容を確かめる", "必要な接続と手順を整理する", "作ってテストする", "決まった時間に動かしはじめる"];
const seedLogs = (): Log[] => [
  { id: 1, time: "今朝 6:10", name: "シフト・勤怠の転記", result: "成功", ok: true },
  { id: 2, time: "今朝 6:00", name: "サイトの毎日の点検", result: "成功", ok: true },
  { id: 3, time: "昨日 9:00", name: "スタッフへの期限の案内", result: "成功", ok: true },
  { id: 4, time: "3日前", name: "SNSの週次レポート", result: "失敗（接続の期限切れ）→ つなぎ直して再実行", ok: false },
];

export default function HubDemo({ steps, doneText, cta, note, onConsult, tourTexts, tourLabels }: { steps: string[]; doneText: string; cta: string; note: string; onConsult: () => void; tourTexts: TourText[]; tourLabels: TourLabels }) {
  const [autos, setAutos] = useState<Auto[]>(seedAutos);
  const [logs, setLogs] = useState<Log[]>(seedLogs);
  const [filter, setFilter] = useState<Filter>("all");
  const [sheet, setSheet] = useState<null | "ask" | "asked">(null);
  const [asked, setAsked] = useState("");
  const [approve, setApprove] = useState<"wait" | "running" | "done" | "later">("wait");
  const [done, setDone] = useState([false, false, false]);
  const [touched, setTouched] = useState({ paused: false, resumed: false });
  const [detailId, setDetailId] = useState<number | null>(null);
  const [runs, setRuns] = useState({ all: 128, ok: 127, human: 3 }); // 今月の数（作りもの）。承認して実行すると増える
  const [toast, showToast] = useToast();
  const next = useRef(100);
  const timer = useRef(0);
  const app = useRef<HTMLDivElement | null>(null);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // 自動で見ている間は、「やってみること」に印を付けない（見ている人がやったことではないため）
  const mark = (i: number) => { if (!tour.auto) setDone((v) => (v[i] ? v : v.map((x, k) => (k === i ? true : x)))); };
  const count = (s: Filter) => (s === "all" ? autos.length : autos.filter((a) => (s === "ok" ? a.status === "ok" || a.status === "running" : a.status === s)).length);
  const shown = autos.filter((a) => filter === "all" || (filter === "ok" ? a.status === "ok" || a.status === "running" : a.status === filter));
  const waitCount = autos.filter((a) => a.status === "wait").length;

  function runApprove() {
    if (approve !== "wait" && approve !== "later") return;
    setApprove("running");
    setAutos((list) => list.map((a) => (a.id === 1 ? { ...a, status: "running", next: "実行中" } : a)));
    mark(0);
    timer.current = window.setTimeout(() => {
      setApprove("done");
      setAutos((list) => list.map((a) => (a.id === 1 ? { ...a, status: "ok", last: "たったいま 成功", next: "来月末" } : a)));
      const logId = next.current++;
      setLogs((l) => [{ id: logId, time: "たったいま", name: "請求書の回収と振込データの作成", result: "成功（承認して実行）", ok: true }, ...l]);
      setRuns((r) => ({ all: r.all + 1, ok: r.ok + 1, human: r.human + 1 }));
      showToast("承認した作業が終わりました");
    }, 1500);
  }
  function toggle(id: number) {
    const a = autos.find((x) => x.id === id);
    if (!a || a.status === "wait" || a.status === "running" || a.status === "prep") return;
    const pause = a.status === "ok";
    setAutos((list) => list.map((x) => (x.id === id ? { ...x, status: pause ? "paused" : "ok", next: pause ? "停止中" : "次の予定どおり" } : x)));
    const logId = next.current++;
    setLogs((l) => [{ id: logId, time: "たったいま", name: a.name, result: pause ? "一時停止にしました" : "再開しました", ok: !pause }, ...l]);
    const t = { paused: touched.paused || pause, resumed: touched.resumed || !pause };
    setTouched(t);
    if (t.paused && t.resumed) mark(1);
    showToast(pause ? `「${a.name}」を一時停止にしました` : `「${a.name}」を再開しました`);
  }
  function ask(text: string) {
    const t = text.trim().slice(0, 40) || EXAMPLES[0];
    setAsked(t);
    // 新しい依頼は一覧のいちばん上に入れる（下に足すと、枠の外に隠れて見えない）
    const autoId = next.current++;
    const logId = next.current++;
    // 何度も依頼しても一覧が伸びつづけないよう、準備中は新しい3件まで
    setAutos((list) => {
      const prep = list.filter((x) => x.status === "prep").slice(0, 2).map((x) => x.id);
      return [{ id: autoId, name: t, desc: "依頼を受け付けました。作り方を整理しています", icon: "bolt" as IcName, status: "prep" as Status, last: "まだありません", next: "準備ができしだい", every: "準備ができたら決めます", steps: PREP_STEPS }, ...list.filter((x) => x.status !== "prep" || prep.includes(x.id))];
    });
    setLogs((l) => [{ id: logId, time: "たったいま", name: t, result: "依頼を受け付けました", ok: true }, ...l]);
    mark(2);
    setFilter("all");
    setSheet("asked");
  }
  function reset(quiet = false) {
    window.clearTimeout(timer.current);
    setAutos(seedAutos()); setLogs(seedLogs()); setFilter("all"); setSheet(null); setApprove("wait"); setDone([false, false, false]); setTouched({ paused: false, resumed: false });
    setDetailId(null); setRuns({ all: 128, ok: 127, human: 3 });
    showToast(quiet ? "" : "最初の状態に戻しました");
  }

  /* ── 自動で見る：この見本を、決めた順番で動かす。処理は、人が押したときと同じものを呼ぶ ── */
  const api = useRef({ runApprove, toggle, ask, setDetailId, setSheet });
  api.current = { runApprove, toggle, ask, setDetailId, setSheet };
  const A = () => api.current;
  const row = (id: number, inner: string) => () => app.current?.querySelector(`.dm-auto[data-id="${id}"] ${inner}`);
  const scenes: Scene[] = [
    { key: "list", play: async (t) => {
      await t.wait(1200);
      await t.point(row(2, ".dm-auto-main"));
      await t.wait(2400);
    } },
    { key: "approve", play: async (t) => {
      await t.press(".dm-need .dm-btn.is-primary", () => A().runApprove());
      await t.wait(3600);
    } },
    { key: "detail", play: async (t) => {
      await t.press(row(2, ".dm-auto-main"), () => A().setDetailId(2));
      await t.wait(3000);
      await t.press(".dm-sheet .dm-btn.is-block", () => A().setDetailId(null));
      await t.wait(500);
    } },
    { key: "pause", play: async (t) => {
      await t.press(row(3, ".dm-auto-act .dm-btn"), () => A().toggle(3));
      await t.wait(1900);
      await t.press(row(3, ".dm-auto-act .dm-btn"), () => A().toggle(3));
      await t.wait(1700);
    } },
    { key: "ask", play: async (t) => {
      await t.press(".dm-head .dm-btn.is-primary", () => A().setSheet("ask"));
      await t.wait(1900);
      await t.press(".dm-sheet button[type=submit]", () => A().ask(EXAMPLES[0]));
      await t.wait(2700);
      await t.press(".dm-sheet .dm-btn.is-primary", () => A().setSheet(null));
      await t.top(); await t.wait(2200);
    } },
  ];
  const tour = useTour({ app, scenes, reset: (to) => { reset(true); if (to === "manual") showToast("ここからは、自由にさわって試せます"); } });

  /* 次に押す場所を、青い枠で示す（まだの手順の最初。小窓が開いている間は出さない） */
  const step = sheet || detailId !== null ? -1 : done.indexOf(false);
  const guideToggle = step === 1 ? shown.find((a) => (touched.paused ? a.status === "paused" : a.status === "ok"))?.id : undefined;
  const g = (on: boolean) => (on && !tour.auto ? " is-guide" : "");
  const detail = detailId !== null ? autos.find((a) => a.id === detailId) : undefined;
  const stopped = autos.filter((a) => a.status === "paused").length;
  const filters: { id: Filter; label: string }[] = [{ id: "all", label: "すべて" }, { id: "wait", label: "確認待ち" }, { id: "ok", label: "稼働中" }, { id: "paused", label: "停止中" }];

  return (
    <div className="dm-wrap">
      <TourHead tour={tour} labels={tourLabels}>
        <TryList steps={steps} done={done} label="この見本でためせること" />
      </TourHead>
      <div className={tour.auto ? "dm-app dm-hub is-auto" : "dm-app dm-hub"} ref={app}>
        <AutoCtx.Provider value={tour.auto}>
        <div className="dm-bar" inert={tour.auto}>
          <span className="dm-bar-name"><LogoSymbol size={18} />自動化の管理</span>
          <span className="dm-bar-tag">見本</span>
          <button type="button" className="dm-bar-reset" onClick={() => reset()}><Ic name="reset" size={15} />最初に戻す</button>
        </div>
        <div className="dm-body is-flat" inert={tour.auto}>
          <div className="dm-main">
            <div className="dm-view">
              <div className="dm-head">
                <div><h4 className="dm-title">自動化</h4><p className="dm-sub">稼働中 {count("ok")}件・確認待ち {waitCount}件・停止中 {count("paused")}件</p></div>
                <button type="button" className={`dm-btn is-primary${g(step === 2)}`} onClick={() => setSheet("ask")}><Ic name="plus" />依頼する</button>
              </div>
              <ul className="dm-stats">
                <li><span className="dm-stat-label">今月の実行</span><b className="dm-stat-num">{runs.all}<i>回</i></b></li>
                <li><span className="dm-stat-label">うち成功</span><b className="dm-stat-num">{runs.ok}<i>回</i></b></li>
                <li><span className="dm-stat-label">人が確認した回数</span><b className="dm-stat-num">{runs.human}<i>回</i></b></li>
                <li><span className="dm-stat-label">止めている自動化</span><b className="dm-stat-num">{stopped}<i>件</i></b></li>
              </ul>
              <div className="dm-hub-grid">
                <div className="dm-hub-list">
                  <div className="dm-tabs is-filter" role="group" aria-label="状態でしぼる">
                    {filters.map((f) => <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}<b>{count(f.id)}</b></button>)}
                  </div>
                  <div className="dm-auto-head" aria-hidden="true"><span>自動化（何をするか）</span><span>状態</span><span>前回・次回</span><span /></div>
                  <ul className="dm-autos">
                    {shown.map((a) => (
                      <li key={a.id} className="dm-auto" data-s={a.status} data-id={a.id}>
                        <span className="dm-auto-icon" aria-hidden="true"><Ic name={a.icon} size={17} /></span>
                        <button type="button" className="dm-auto-main" onClick={() => setDetailId(a.id)} aria-label={`${a.name}の実行の流れを見る`}><b>{a.name}</b><small>{a.desc}</small></button>
                        <span className="dm-auto-status"><i className="dm-pill" data-s={a.status}>{STATUS[a.status]}</i></span>
                        <span className="dm-auto-times"><span className="dm-auto-last"><em>前回</em>{a.last}</span><span className="dm-auto-next"><em>次回</em>{a.next}</span></span>
                        <span className="dm-auto-act">
                          {(a.status === "ok" || a.status === "paused") && (
                            <button type="button" className={`dm-btn is-small${g(guideToggle === a.id)}`} onClick={() => toggle(a.id)} aria-label={`${a.name}を${a.status === "ok" ? "一時停止する" : "再開する"}`}>
                              <Ic name={a.status === "ok" ? "pause" : "play"} size={14} />{a.status === "ok" ? "一時停止" : "再開"}
                            </button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {shown.length === 0 && <p className="dm-empty">この状態の自動化はありません</p>}
                </div>
                <div className="dm-hub-side">
                  <section className={`dm-panel dm-need is-${approve}`}>
                    {approve === "done" ? (
                      <>
                        <h5 className="dm-panel-title"><Ic name="check" />確認が必要なものはありません</h5>
                        <p className="dm-need-text">承認した作業は終わり、記録に残りました。</p>
                      </>
                    ) : (
                      <>
                        <h5 className="dm-panel-title"><Ic name="alert" />確認が必要なもの<span className="dm-count">1</span></h5>
                        <p className="dm-need-text">振込データを作りました。内容を確かめて、承認してください。</p>
                        <p className="dm-need-meta">請求書 3件・合計 184,800円</p>
                        <div className="dm-need-acts">
                          <button type="button" className={`dm-btn is-primary${g(step === 0)}`} disabled={approve === "running"} onClick={runApprove}>{approve === "running" ? "実行しています" : "承認して実行する"}</button>
                          {approve === "wait" && <button type="button" className="dm-btn" onClick={() => { setApprove("later"); showToast("あとで確認する一覧に残しました"); }}>あとで</button>}
                        </div>
                      </>
                    )}
                  </section>
                  <section className="dm-panel">
                    <h5 className="dm-panel-title"><Ic name="list" />実行の記録</h5>
                    <ul className="dm-logs">
                      {logs.slice(0, 5).map((l) => (
                        <li key={l.id}><span className="dm-logs-time">{l.time}</span><span className="dm-logs-main"><b>{l.name}</b><small className={l.ok ? "" : "is-off"}>{l.result}</small></span></li>
                      ))}
                    </ul>
                  </section>
                </div>
              </div>
            </div>
          </div>
          {detail && !sheet && (
            <Sheet title={detail.name} onClose={() => setDetailId(null)} wide>
              <dl className="dm-info">
                <div><dt>状態</dt><dd>{STATUS[detail.status]}</dd></div>
                <div><dt>動くとき</dt><dd>{detail.every}</dd></div>
                <div><dt>前回</dt><dd>{detail.last}</dd></div>
                <div><dt>次回</dt><dd>{detail.next}</dd></div>
              </dl>
              <h5 className="dm-log-title">実行の流れ</h5>
              <ol className="dm-flow">
                {detail.steps.map((t, i) => <li key={t}><span className="dm-flow-no" aria-hidden="true">{i + 1}</span><span>{t}</span></li>)}
              </ol>
              <p className="dm-sheet-note"><Ic name="shield" size={15} /><span>ふだんは見るだけです。止まったとき・人の確認が要るときだけ、この画面で知らせます。</span></p>
              <button type="button" data-first className="dm-btn is-block" onClick={() => setDetailId(null)}>閉じる</button>
            </Sheet>
          )}
          {sheet === "ask" && <AskForm onClose={() => setSheet(null)} onSubmit={ask} />}
          {sheet === "asked" && (
            <Sheet title="依頼を受け付けました" onClose={() => setSheet(null)}>
              <p className="dm-sheet-lead">依頼は、画面から出すだけです。</p>
              <RunList items={[
                { icon: "doc", text: `依頼を記録（${asked}）` },
                { icon: "chat", text: "内容を確かめ、足りない点だけ質問" },
                { icon: "bolt", text: "必要な接続と手順を整理" },
                { icon: "list", text: "一覧に「準備中」として追加" },
              ]} />
              <button type="button" data-first className="dm-btn is-primary is-block" onClick={() => setSheet(null)}>一覧で見る</button>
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

function AskForm({ onClose, onSubmit }: { onClose: () => void; onSubmit: (text: string) => void }) {
  const [text, setText] = useState(EXAMPLES[0]);
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit(text); };
  return (
    <Sheet title="自動化を依頼する" onClose={onClose}>
      <form className="dm-form" onSubmit={submit}>
        <label className="dm-field"><span className="dm-field-name">自動にしたい作業</span>
          <textarea rows={2} value={text} maxLength={40} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="dm-chips" role="group" aria-label="依頼の例">
          {EXAMPLES.map((x) => <button key={x} type="button" aria-pressed={text === x} onClick={() => setText(x)}>{x}</button>)}
        </div>
        <button type="submit" className="dm-btn is-primary is-block">依頼を出す</button>
      </form>
    </Sheet>
  );
}
