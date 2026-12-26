import { ReactNode, RefObject, useCallback, useEffect, useRef, useState } from "react";
import { Ic, prefersReduced } from "./demoParts";

/* ───────────────────────── 見本の「自動で見る」（2026-12-20） ─────────────────────────
 * オーナー依頼「操作できるのはいい。ただ、操作しなくても自動で動いて、だれでも一通りの機能を確かめられるほうが、
 * 初めての人も負担なく技術を確かめやすい」。
 * つくり：別の動画や絵ではなく、操作できる見本そのものを、決めた順番で動かす（同じ画面・同じデータ・同じ処理）。
 *  - 画面に入ったら始まり、画面の外・ほかのタブでは止まる。「一時停止」で止められる。1回流れたら止まる（くり返さない）
 *  - 自動の間、見本の枠は決まった高さの「画面」になり、中だけが動く（ページの長さは変わらない）。枠のいちばん上に、いまの場面の説明
 *  - 自動の間は、見本の中を押せない（枠を押す・「自分で操作する」を選ぶと、最初の状態から自分で操作できる）
 *  - 「動きを減らす」設定でも自動で始める（2026-12-20 オーナー判断。オーナーの Chrome がこの設定で、自動で始まらなかった）。
 *    その設定では、すべる動きをなくす：矢印は動かずにその場所へ移り、画面の中の送りも一度に移る。押す前の間を長めに取る。
 *    画面が切り替わるだけで、大きく動くもの・点滅するものはない。止める（一時停止）・自分で操作する、はいつでもできる
 * 動かすのは、矢印（transform）と、見本がもともと持っている動きだけ。ページはスクロールさせない。
 */

type Target = string | (() => Element | null | undefined);
export type Tour = {
  /** 少し待つ（ミリ秒。止めている間は進まない） */
  wait: (ms: number) => Promise<void>;
  /** 画面が描き直されるのを待つ */
  settle: () => Promise<void>;
  /** 見本の画面の中を、いちばん上に戻す */
  top: () => Promise<void>;
  /** 矢印をそこへ動かす */
  point: (target: Target) => Promise<void>;
  /** 矢印をそこへ動かして押す（押したあとに run を呼ぶ） */
  press: (target: Target, run?: () => void) => Promise<void>;
  /** カードをつかんで、列へ運ぶ */
  carry: (card: Target, lane: Target, on: { lift: () => void; over: () => void; drop: () => void }) => Promise<void>;
  /** 1文字ずつ入れる */
  type: (text: string, set: (s: string) => void) => Promise<void>;
  /** 見本の枠がせまい（スマホの並び）か */
  narrow: () => boolean;
};
export type Scene = { key: string; play: (t: Tour) => Promise<void> };
export type TourText = { key: string; title: string; text: string };
export type TourLabels = { mode: string; auto: string; manual: string; pause: string; play: string; replay: string; end: string };

const CANCEL = Symbol("cancel");
const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
/** 検査を速く回すための倍率（tools/qa/works-demo.cjs が window.__dmTourSpeed を入れる。ふだんは 1） */
const speed = () => (typeof window !== "undefined" && (window as unknown as { __dmTourSpeed?: number }).__dmTourSpeed) || 1;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function useTour({ app, scenes, reset }: { app: RefObject<HTMLDivElement | null>; scenes: Scene[]; reset: (to: "auto" | "manual") => void }) {
  const [mode, setModeState] = useState<"auto" | "manual">("auto");
  const [scene, setScene] = useState(0);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [round, setRound] = useState(0);
  const cur = useRef<HTMLSpanElement | null>(null);
  const live = useRef({ id: 0, user: false, seen: false, shown: true });
  const list = useRef(scenes);
  list.current = scenes;
  const ghost = useRef<HTMLElement | null>(null);
  const marked = useRef<Element | null>(null);

  /* このタブを見ているか */
  useEffect(() => {
    const onShow = () => { live.current.shown = document.visibilityState !== "hidden"; };
    onShow();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);
  /* 見本の枠が画面に入っているか。始めるのは、枠のいちばん上の説明の帯が見えていて、その下の画面が少なくとも 260px（画面の高さの4割近く）
   * 入ってから（2026-12-20：実際の Chrome で、説明の帯が画面の外にあるうちに始まった。カードのリンクから見本の位置に着いたときは、
   * 送らなくても始まる）。枠の上が切れていても、ほとんど入っていれば始める。止めるのは、ほとんど見えなくなってから（境目で行ったり来たりしない） */
  const inView = useCallback(() => {
    const el = app.current;
    if (!el) return false;
    const r = el.getBoundingClientRect(); const vh = window.innerHeight;
    const shown = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
    const ratio = shown / Math.max(1, r.height);
    live.current.seen = live.current.seen
      ? ratio >= 0.25 || shown >= vh * 0.3
      : (r.top >= 40 && r.top <= vh - Math.max(260, vh * 0.38)) || ratio >= 0.8 || shown >= vh * 0.9;
    return live.current.seen;
  }, [app]);

  const clear = useCallback(() => {
    ghost.current?.remove(); ghost.current = null;
    marked.current?.removeAttribute("data-tour-at"); marked.current = null;
    cur.current?.classList.remove("is-on", "is-press");
  }, []);

  useEffect(() => {
    if (mode !== "auto") return;
    const id = ++live.current.id;
    const box = () => app.current;
    const gate = async () => {
      for (;;) {
        if (live.current.id !== id) throw CANCEL;
        if (!live.current.user && live.current.shown && inView()) return;
        await sleep(140);
      }
    };
    const wait = async (ms: number) => {
      let left = ms / speed();
      while (left > 0) { await gate(); const d = Math.min(left, 90); await sleep(d); left -= d; }
      await gate();
    };
    const settle = async () => { await frame(); await frame(); await gate(); };
    const find = (t: Target) => (typeof t === "string" ? box()?.querySelector(t) : t()) ?? null;
    const scrollerOf = (el: Element) => (el.closest(".dm-sheet-wrap") ?? el.closest(".dm-main")) as HTMLElement | null;
    const still = () => prefersReduced() || speed() > 1;
    /** そこが画面の中に見えるよう、見本の画面の中だけを動かす（ページは動かさない） */
    const reveal = async (el: Element) => {
      const sc = scrollerOf(el);
      if (!sc) return;
      const m = sc.getBoundingClientRect(); const r = el.getBoundingClientRect();
      if (r.top >= m.top + 10 && r.bottom <= m.bottom - 64) return;
      const to = clamp(sc.scrollTop + (r.top + r.height / 2) - (m.top + m.height * 0.46), 0, sc.scrollHeight - sc.clientHeight);
      if (Math.abs(to - sc.scrollTop) < 2) return;
      sc.scrollTo({ top: to, behavior: still() ? "auto" : "smooth" });
      await wait(still() ? 40 : 560);
    };
    const aim = (el: Element, dx?: number, dy?: number) => {
      const a = box()!.getBoundingClientRect(); const r = el.getBoundingClientRect();
      return { x: r.left - a.left + (dx ?? Math.min(r.width / 2, 150)), y: r.top - a.top + (dy ?? r.height / 2) };
    };
    const pos = { x: -1, y: -1 };
    const glide = async (x: number, y: number) => {
      const c = cur.current;
      if (!c) return;
      if (pos.x < 0) { // 最初は、画面の右下あたりから入ってくる
        const a = box()!.getBoundingClientRect();
        pos.x = a.width * 0.72; pos.y = Math.min(a.height * 0.7, y + 160);
        c.style.setProperty("--ms", "0ms"); c.style.transform = `translate3d(${Math.round(pos.x)}px, ${Math.round(pos.y)}px, 0)`;
        await frame(); c.classList.add("is-on"); await frame();
      }
      const ms = prefersReduced() ? 0 : clamp(380 + Math.hypot(x - pos.x, y - pos.y) * 0.9, 480, 1000) / speed();
      c.style.setProperty("--ms", `${Math.round(ms)}ms`);
      c.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      pos.x = x; pos.y = y;
      // 「動きを減らす」設定では、矢印は動かずにその場所へ移る。どこへ移ったかが分かるよう、押す前に少し間を置く
      await wait(ms * speed() + (prefersReduced() ? 560 : 120));
    };
    const tap = async (el: Element | null) => {
      const c = cur.current;
      marked.current?.removeAttribute("data-tour-at");
      if (el) { el.setAttribute("data-tour-at", ""); marked.current = el; }
      c?.classList.remove("is-press"); void c?.offsetWidth; c?.classList.add("is-press");
      await wait(300);
    };
    const t: Tour = {
      wait, settle,
      narrow: () => { const b = box(); return !!b && b.clientWidth <= 620; },
      top: async () => { await settle(); box()?.querySelector(".dm-main")?.scrollTo({ top: 0, behavior: "auto" }); },
      point: async (target) => {
        await gate();
        const el = find(target);
        if (!el) return;
        await reveal(el);
        const p = aim(el);
        await glide(p.x, p.y);
      },
      press: async (target, run) => {
        await gate();
        const el = find(target);
        if (el) { await reveal(el); const p = aim(el); await glide(p.x, p.y); await tap(el); }
        if (live.current.id !== id) throw CANCEL;
        run?.();
        await settle();
        marked.current?.removeAttribute("data-tour-at"); marked.current = null;
      },
      carry: async (cardT, laneT, on) => {
        await gate();
        const card = find(cardT) as HTMLElement | null; const lane = find(laneT);
        if (!card || !lane) { on.drop(); await settle(); return; }
        await reveal(card);
        const grab = { x: Math.min(64, card.clientWidth / 2), y: 22 };
        const from = aim(card, grab.x, grab.y);
        await glide(from.x, from.y);
        await tap(null);
        if (live.current.id !== id) throw CANCEL;
        const g = card.cloneNode(true) as HTMLElement;
        g.classList.add("dm-ghost", "is-tour"); g.removeAttribute("data-id"); g.setAttribute("aria-hidden", "true");
        g.style.width = `${card.getBoundingClientRect().width}px`;
        const at = (x: number, y: number) => `translate3d(${Math.round(x - grab.x)}px, ${Math.round(y - grab.y)}px, 0) rotate(1.5deg)`;
        g.style.setProperty("--ms", "0ms"); g.style.transform = at(from.x, from.y);
        box()!.appendChild(g); ghost.current = g;
        on.lift();
        await settle();
        const a = box()!.getBoundingClientRect(); const l = lane.getBoundingClientRect();
        const to = { x: l.left - a.left + 10 + grab.x, y: l.top - a.top + 66 + grab.y };
        on.over();
        const ms = prefersReduced() ? 0 : clamp(420 + Math.hypot(to.x - from.x, to.y - from.y) * 1.1, 700, 1100) / speed();
        const c = cur.current;
        g.style.setProperty("--ms", `${Math.round(ms)}ms`); g.style.transform = at(to.x, to.y);
        if (c) { c.style.setProperty("--ms", `${Math.round(ms)}ms`); c.style.transform = `translate3d(${Math.round(to.x)}px, ${Math.round(to.y)}px, 0)`; }
        pos.x = to.x; pos.y = to.y;
        await wait(ms * speed() + (prefersReduced() ? 700 : 260));
        g.remove(); ghost.current = null;
        on.drop();
        await settle();
      },
      type: async (text, set) => {
        for (let i = 1; i <= text.length; i++) { set(text.slice(0, i)); await wait(260); }
      },
    };
    (async () => {
      try {
        await gate();
        await wait(700);
        for (let i = 0; i < list.current.length; i++) {
          setScene(i);
          await list.current[i].play(t);
        }
        await wait(600);
        clear();
        setEnded(true);
      } catch (e) {
        if (e !== CANCEL) throw e;
      }
    })();
    return () => { live.current.id++; clear(); };
  }, [mode, round, app, clear, inView]);

  const start = useCallback((to: "auto" | "manual") => {
    live.current.id++; live.current.user = false; live.current.seen = false;
    clear(); reset(to);
    app.current?.querySelector(".dm-main")?.scrollTo({ top: 0, behavior: "auto" });
    setPaused(false); setEnded(false); setScene(0);
  }, [app, clear, reset]);
  const setMode = useCallback((m: "auto" | "manual") => {
    start(m);
    setModeState(m);
    if (m === "auto") setRound((r) => r + 1);
  }, [start]);
  const toggle = useCallback(() => {
    if (ended) { start("auto"); setRound((r) => r + 1); return; }
    live.current.user = !live.current.user;
    setPaused(live.current.user);
  }, [ended, start]);

  return { mode, auto: mode === "auto", setMode, scene, paused, ended, toggle, cur };
}

/** 見本の上：見かたの切り替え（自動で見る／自分で操作する）。自分で操作するときは、その下に「やってみること」（children） */
export function TourHead({ tour, labels, children }: { tour: ReturnType<typeof useTour>; labels: TourLabels; children: ReactNode }) {
  return (
    <>
      <div className="dm-mode" role="group" aria-label={labels.mode}>
        <button type="button" aria-pressed={tour.auto} onClick={() => { if (!tour.auto) tour.setMode("auto"); }}><i aria-hidden="true" />{labels.auto}</button>
        <button type="button" aria-pressed={!tour.auto} onClick={() => { if (tour.auto) tour.setMode("manual"); }}><i aria-hidden="true" />{labels.manual}</button>
      </div>
      {!tour.auto && children}
    </>
  );
}

/** 見本の枠の中（自動で見ている間だけ）：矢印、枠を押したら自分で操作に切り替える面、
 *  いちばん上に「いま紹介している内容」の帯（場面の番号・名前・説明と、一時停止）。
 *  説明を枠の中に置くのは、スマホで枠だけが画面に入っているときも、説明が一緒に見えるようにするため。
 *  上に置くのは、ページを下へ送ってきて枠の上のほうだけが見えているときも、説明が見えるようにするため（見た目の順は CSS。demo.css） */
export function TourLayer({ tour, texts, labels }: { tour: ReturnType<typeof useTour>; texts: TourText[]; labels: TourLabels }) {
  if (!tour.auto) return null;
  const now = texts[Math.min(tour.scene, texts.length - 1)];
  return (
    <>
      {/* 枠を押すのは「自分で操作する」と同じはたらきなので、読み上げ・キーボードには出さない（上の切り替えを使う） */}
      <div className="dm-veil" aria-hidden="true" onClick={() => tour.setMode("manual")} />
      <span className="dm-cur" ref={tour.cur} aria-hidden="true">
        <i className="dm-cur-halo" />
        <svg className="dm-cur-arrow" width="24" height="24" viewBox="0 0 24 24"><path d="M4.5 2.5 19 11.2l-6.6 1.5-3.2 6.6z" fill="#0d2338" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
        <i className="dm-cur-dot" />
        <i className="dm-cur-ring" />
      </span>
      <div className={tour.ended ? "dm-now is-end" : "dm-now"}>
        <button type="button" className="dm-now-btn" onClick={tour.toggle}>
          <Ic name={tour.ended ? "reset" : tour.paused ? "play" : "pause"} size={16} />{tour.ended ? labels.replay : tour.paused ? labels.play : labels.pause}
        </button>
        {tour.ended
          ? <p className="dm-now-text"><span className="dm-now-say">{labels.end}</span></p>
          : (
            <p className="dm-now-text">
              <span className="dm-now-at"><b>{tour.scene + 1} / {texts.length}</b><strong>{now?.title}</strong></span>
              <span className="dm-now-say">{now?.text}</span>
            </p>
          )}
        <span className="dm-now-dots" aria-hidden="true">
          {texts.map((x, i) => <i key={x.key} className={tour.ended || i < tour.scene ? "is-done" : i === tour.scene ? "is-now" : undefined} />)}
        </span>
      </div>
    </>
  );
}
