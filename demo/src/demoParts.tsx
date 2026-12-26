import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/* ───────────────────────── 操作できる見本（制作実績ページ）の共通部品 ─────────────────────────
 * 見本は、実際のシステムの画面を、作りもののデータでこのページの上に再現したもの（2026-12-19 オーナー依頼
 * 「CRM などは少し操作できるようなコピーを実績にのせたい」）。通信はしない（入力も画面の中だけ）。
 * 実在の会社・人の名前は使わない。動きは、人が操作したときだけ・短く。
 */

export type IcName =
  | "home" | "building" | "board" | "check" | "plus" | "mail" | "flag" | "clock" | "yen" | "bolt"
  | "pause" | "play" | "send" | "reset" | "close" | "arrow" | "folder" | "doc" | "user" | "grip" | "list" | "alert" | "globe" | "chat" | "inbox" | "search" | "chart" | "retry" | "shield";

export function Ic({ name, size = 16 }: { name: IcName; size?: number }) {
  const c = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "home": return <svg {...c}><path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" /></svg>;
    case "building": return <svg {...c}><path d="M4 21V6l8-3v18M12 9l8 2v10M3 21h18" /><path d="M7.5 9h1M7.5 13h1M7.5 17h1M15.5 14h1M15.5 18h1" /></svg>;
    case "board": return <svg {...c}><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="9.5" y="4" width="5" height="11" rx="1.5" /><rect x="16" y="4" width="5" height="7" rx="1.5" /></svg>;
    case "check": return <svg {...c} strokeWidth={2.4}><path d="m5 12.5 4.5 4.5L19 7" /></svg>;
    case "plus": return <svg {...c} strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>;
    case "mail": return <svg {...c}><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>;
    case "flag": return <svg {...c}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></svg>;
    case "clock": return <svg {...c}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
    case "yen": return <svg {...c}><path d="m7 5 5 7 5-7M12 12v8M8 13h8M8 16.5h8" /></svg>;
    case "bolt": return <svg {...c}><path d="M13 3 5 14h6l-1 7 8-11h-6z" /></svg>;
    case "pause": return <svg {...c} strokeWidth={2.4}><path d="M9 6v12M15 6v12" /></svg>;
    case "play": return <svg {...c}><path d="M8 5.5v13l10-6.5z" /></svg>;
    case "send": return <svg {...c}><path d="M20 4 3 11l7 3 3 7z" /><path d="m10 14 4-4" /></svg>;
    case "reset": return <svg {...c}><path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5" /><path d="M4 4v4.5h4.5" /></svg>;
    case "close": return <svg {...c} strokeWidth={2.2}><path d="m6 6 12 12M18 6 6 18" /></svg>;
    case "arrow": return <svg {...c}><path d="M5 12h14M14 7l5 5-5 5" /></svg>;
    case "folder": return <svg {...c}><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>;
    case "doc": return <svg {...c}><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h5M10 17h5" /></svg>;
    case "user": return <svg {...c}><circle cx="12" cy="8" r="4" /><path d="M4 21c.6-4.5 3.6-7 8-7s7.4 2.5 8 7" /></svg>;
    case "grip": return <svg {...c} strokeWidth={2.6}><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" /></svg>;
    case "list": return <svg {...c}><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>;
    case "alert": return <svg {...c}><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4.5M12 17.2h.01" /></svg>;
    case "globe": return <svg {...c}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></svg>;
    case "chat": return <svg {...c}><path d="M20 14a4 4 0 0 1-4 4H9l-5 3v-7a4 4 0 0 1-1-2.6V7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4Z" /><path d="M8 9h8M8 13h5" /></svg>;
    case "inbox": return <svg {...c}><path d="M4 13 6.5 5h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" /><path d="M4 13h4.5l1.2 2.5h4.6l1.2-2.5H20" /></svg>;
    case "search": return <svg {...c}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
    case "chart": return <svg {...c}><path d="M4 20V4M4 20h16" /><path d="M8 16v-5M12.5 16V8M17 16v-8" /></svg>;
    case "retry": return <svg {...c}><path d="M20 12a8 8 0 1 1-2.5-5.8L20 8.5" /><path d="M20 4v4.5h-4.5" /></svg>;
    case "shield": return <svg {...c}><path d="M12 3 5 6v5.5c0 4.3 2.9 7.6 7 9.5 4.1-1.9 7-5.2 7-9.5V6z" /><path d="m9 12 2.2 2.2L15.2 10" /></svg>;
    default: return <svg {...c}><circle cx="12" cy="12" r="9" /></svg>;
  }
}

export const yen = (n: number) => n.toLocaleString("ja-JP") + "円";
export const man = (n: number) => (n % 10000 === 0 ? String(n / 10000) : (n / 10000).toFixed(1)) + "万円";

/** 「自動で見る」の間か（tour.tsx）。その間、小窓はフォーカスを動かさない（見ている人が別の場所を操作していても、取り上げない） */
export const AutoCtx = createContext(false);

/** 動きを減らす設定か */
export const prefersReduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 画面の下に短く出る知らせ（数秒で消える。読み上げにも伝える） */
export function useToast(): [string, (text: string) => void] {
  const [text, setText] = useState("");
  const timer = useRef(0);
  const show = useCallback((t: string) => {
    window.clearTimeout(timer.current);
    setText(t);
    timer.current = window.setTimeout(() => setText(""), 3600);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [text, show];
}

/** 見本の中に重ねて出す小さな画面（登録・結果）。見本の枠の外には出ない。Esc で閉じ、閉じたら元のボタンへ戻る */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const back = useRef<HTMLElement | null>(null);
  const auto = useContext(AutoCtx);
  useEffect(() => {
    if (auto) return;
    back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = ref.current?.querySelector<HTMLElement>("[data-first], input, select, textarea, button:not(.dm-sheet-x)");
    first?.focus({ preventScroll: true });
    return () => { if (back.current?.isConnected) back.current.focus({ preventScroll: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="dm-sheet-wrap" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={wide ? "dm-sheet is-wide" : "dm-sheet"} role="dialog" aria-label={title}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
        <div className="dm-sheet-head">
          <h4>{title}</h4>
          <button type="button" className="dm-sheet-x" onClick={onClose} aria-label="閉じる"><Ic name="close" size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** 「1回の操作でここまで進む」を、上から1つずつ見せる一覧（動きを減らす設定では最初から全部） */
export function RunList({ items, onDone }: { items: { icon: IcName; text: string }[]; onDone?: () => void }) {
  const [n, setN] = useState(() => (prefersReduced() ? items.length : 0));
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (n >= items.length) { done.current?.(); return; }
    const t = window.setTimeout(() => setN((v) => v + 1), n === 0 ? 260 : 440);
    return () => window.clearTimeout(t);
  }, [n, items.length]);
  return (
    <ol className="dm-run">
      {items.map((it, i) => (
        <li key={it.text} className={i < n ? "is-done" : i === n ? "is-now" : ""}>
          <span className="dm-run-mark" aria-hidden="true">{i < n ? <Ic name="check" size={14} /> : <Ic name={it.icon} size={14} />}</span>
          <span className="dm-run-text">{it.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** 見本の上に並べる「ためしてみる」の手順。済んだものに印が付く */
export function TryList({ steps, done, label, now }: { steps: string[]; done: boolean[]; label: string; now?: number }) {
  // 「次」の印：見本が示している場所（青い枠）と同じ手順に付ける。指定がなければ、まだの手順の最初
  const cur = now !== undefined && now >= 0 && !done[now] ? now : done.indexOf(false);
  return (
    <ol className="dm-try" aria-label={label}>
      {steps.map((s, i) => (
        <li key={s} className={done[i] ? "is-done" : i === cur ? "is-now" : ""} aria-current={!done[i] && i === cur ? "step" : undefined}>
          <span className="dm-try-no" aria-hidden="true">{done[i] ? <Ic name="check" size={14} /> : i + 1}</span>
          <span className="dm-try-text">{s}</span>
          {done[i] && <span className="visually-hidden">（済み）</span>}
        </li>
      ))}
    </ol>
  );
}
