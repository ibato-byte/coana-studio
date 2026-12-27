/* COANA STUDIO ─ メニューの開閉・画面に入ったら浮かぶ・お問い合わせフォームの送信 */
(function () {
  "use strict";

  // 全画面のメニュー（黄色の面）
  var btn = document.querySelector(".menu-btn");
  var menu = document.getElementById("menu");
  if (btn && menu) {
    var closeBtn = menu.querySelector(".menu-close");
    function setMenu(open) {
      menu.hidden = !open;
      menu.classList.toggle("is-open", open);
      document.body.classList.toggle("menu-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) { (menu.querySelector(".menu-list a") || closeBtn).focus(); } else { btn.focus(); }
    }
    menu.querySelectorAll(".menu-list li").forEach(function (li, i) { li.style.setProperty("--i", i); });
    btn.addEventListener("click", function () { setMenu(true); });
    closeBtn.addEventListener("click", function () { setMenu(false); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", function (e) {
      if (menu.hidden) return;
      if (e.key === "Escape") { setMenu(false); return; }
      if (e.key === "Tab") { // メニューの中でフォーカスを回す
        var f = menu.querySelectorAll("a[href], button:not([disabled])"); if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  // ───────── 動き（すべて transform／opacity だけ。動きを減らす設定では何もしない） ─────────
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  document.documentElement.classList.add(reduce ? "no-js" : "js");
  document.documentElement.classList.remove(reduce ? "js" : "no-js");
  if (fine) document.documentElement.classList.add("fine");

  // 読み込みの幕：このタブで最初の一度だけ。見出しの書体が届いたら上へ開く（作りものの進み具合の数字は出さない）
  var loader = document.getElementById("loader");
  var seen = false;
  try { seen = sessionStorage.getItem("studio-seen") === "1"; } catch (e) { /* 使えなければ毎回 */ }
  if (loader && !reduce && !seen) {
        var t0 = performance.now();
    // 見出しの書体（Dela Gothic One）が届くまで幕を開けない（最長 2.5 秒）。代わりの書体から切り替わる瞬間の行のずれを、幕の裏で済ませる
    var fontReady = false;
    try { document.fonts.load('1em "Dela Gothic One"', "伝わるデザインとCOANA").then(function () { fontReady = true; }, function () { fontReady = true; }); } catch (eF) { fontReady = true; }
    (function tick(now) {
      var el = now - t0;
      var p = Math.min(1, el / 600);
      if (p >= 1 && !fontReady && el < 2500) p = 0.99; // 99% で待つ
      if (p < 1) requestAnimationFrame(tick);
      else {
        loader.classList.add("is-done");
        setTimeout(function () { loader.classList.add("is-off"); }, 900);
        try { sessionStorage.setItem("studio-seen", "1"); } catch (e2) { /* そのまま */ }
        startHero();
      }
    })(t0);
  } else {
    if (loader) loader.classList.add("is-off");
    try { sessionStorage.setItem("studio-seen", "1"); } catch (e3) { /* そのまま */ }
    startHero();
  }
  function startHero() {
    document.querySelectorAll(".hero").forEach(function (h) { h.classList.add("is-in"); });
    document.querySelectorAll(".hero .split, .hero .fade").forEach(function (el) { el.classList.add("is-in"); });
  }

  // 日本時間の時計（ヒーローとフッター）
  var clocks = document.querySelectorAll("[data-clock]");
  if (clocks.length) {
    var fmt = new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Tokyo" });
    var tickClock = function () { var s = fmt.format(new Date()); clocks.forEach(function (c) { c.textContent = "JST " + s; }); };
    tickClock(); setInterval(tickClock, 20000);
  }

  // ページの切り替わり：サイト内のリンクは少し暗転してから移る（別タブ・アンカー・修飾キーは除く）
  var lastShot = null;
  if (!reduce) {
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[href]");
      if (e.defaultPrevented) return; // ほかの処理（画面写真の拡大など）が受け取ったリンクは、暗転も移動もしない
      if (!a || a.target === "_blank" || a.hasAttribute("download") || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      // ページをまたぐ切り替え（View Transitions）に対応するブラウザは、ブラウザに任せる（待ち時間なしで、前の画面から次の画面へつながる）。
      // 作品のカードを押したときは、その画面写真に名前を付けて、作品ページの画面写真へつなげる
      if ("CSSViewTransitionRule" in window) {
        if (lastShot) lastShot.style.viewTransitionName = "";
        lastShot = null;
        if (/^\/works\/[^/]+\/$/.test(url.pathname)) { lastShot = a.querySelector(".frame") || (a.classList.contains("tile") ? a : null); if (lastShot) lastShot.style.viewTransitionName = "work-shot"; }
        return;
      }
      e.preventDefault();
      document.documentElement.classList.add("is-leaving");
      setTimeout(function () { location.href = url.href; }, 320);
    });
    window.addEventListener("pageshow", function (e) {
      document.documentElement.classList.remove("is-leaving");
      if (e.persisted && menu && !menu.hidden) { var c = menu.querySelector(".menu-close"); if (c) c.click(); } // 戻るで復元されたとき、開いたままのメニューを閉じる
    });
  }

  // 「上へ戻る」
  var totop = document.querySelector("[data-totop]");
  if (totop) totop.addEventListener("click", function (e) { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); });

  // ヘッダー：下にある章（data-theme）に合わせて色を変える。下へ送ると隠れ、上へ戻すと出る
  var hd = document.querySelector(".hd");
  var lastY = window.scrollY, themeEl = null;
  function headerTheme() {
    var y = window.scrollY;
    if (hd) {
      hd.classList.toggle("is-away", y > 160 && y > lastY + 2 && !document.body.classList.contains("menu-open"));
      hd.classList.toggle("is-scrolled", y > 80);
      lastY = y;
      hd.style.pointerEvents = "none";
      var probe = document.elementFromPoint(Math.min(40, window.innerWidth - 1), 44);
      hd.style.pointerEvents = "";
      var sec = probe && probe.closest("[data-theme]");
      if (sec && sec !== themeEl) {
        themeEl = sec;
        var t = sec.getAttribute("data-theme");
        hd.classList.toggle("hd-dark", t === "dark");
        hd.classList.toggle("hd-sun", t === "sun");
      }
    }
  }

  // できること：画面の中の位置（-1〜1）を --p に入れる（2枚目の札が少し起き上がる）
  var arts = Array.prototype.slice.call(document.querySelectorAll(".svc-art"));
  function parallax() {
    var vh = window.innerHeight;
    arts.forEach(function (a) {
      var r = a.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      var p = ((r.top + r.height / 2) - vh / 2) / vh;
      a.style.setProperty("--p", Math.max(-1, Math.min(1, p)).toFixed(3));
    });
    // ヒーローの作品の壁：送った分だけ、2つの列が上下に少しずれる（0〜1 を --sp に入れる。動かすのは transform だけ）
    if (wallHero) {
      var hr = wallHero.getBoundingClientRect();
      if (hr.bottom > -100) wallHero.style.setProperty("--sp", Math.max(0, Math.min(1, -hr.top / Math.max(1, hr.height))).toFixed(3));
    }
  }
  var wallHero = document.querySelector(".hero-wall") ? document.querySelector(".hero") : null;

  var ticking = false;
  function onScroll() {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () { headerTheme(); if (!reduce) parallax(); ticking = false; });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  // ヘッダーの色は読み込み直後にも合わせる（上に重ねているので、下の章が紺なら白い字に）
  headerTheme();
  if (!reduce) parallax();

  if (!reduce) {
    // 見出しを1字ずつに分ける（読み上げは元の文のまま）
    var splitEl = function (el) {
      if (el.querySelector(".ch")) return;
      el.__orig = el.innerHTML; el.__w = el.clientWidth || (el.parentElement && el.parentElement.clientWidth) || 0;
      var text = el.textContent;
      var n = 0;
      function wrap(node) {
        if (node.nodeType === 3) {
          var frag = document.createDocumentFragment();
          // 「、」「。」や空白で区切った語ごとにまとめ、語の途中で行が折れないようにする（「〜もの／を。」のような1〜2字の行を作らない）
          var words = node.textContent.replace(/\n/g, "").match(/[^、。，．,.!?！？ ]+[、。，．,.!?！？ ]*|[、。，．,.!?！？ ]+/g) || [];
          // 長い語は、ひらがな→漢字・カタカナ・英数の切れ目（おおよその文節）で分ける。1行に入る字数（幅÷字の大きさ）を超える塊は等分する
          var boxW = el.clientWidth || (el.parentElement && el.parentElement.clientWidth) || 320; // インラインの要素は clientWidth が 0 なので親の幅で
          var maxChars = Math.max(4, Math.floor(boxW / (parseFloat(getComputedStyle(el).fontSize) || 16)));
          var chunks = [];
          words.forEach(function (w) {
            var m = w.match(/^(.*?)([、。，．,.!?！？ ]*)$/), body = m[1], tail = m[2];
            var segs = [], cur = "", isHira = function (c) { return /[\u3041-\u309f]/.test(c); }, isWordStart = function (c) { return /[\u4e00-\u9fff\u30a1-\u30fa\u30fc\uff21-\uff5aA-Za-z0-9０-９]/.test(c); };
            for (var ci = 0; ci < body.length; ci++) { var ch = body[ci], pv = body[ci - 1]; if (ci > 0 && isHira(pv) && pv !== "お" && pv !== "ご" && isWordStart(ch)) { segs.push(cur); cur = ""; } cur += ch; }
            segs.push(cur);
            var merged = [];
            segs.forEach(function (s) { if (merged.length && (s.length < 2 || merged[merged.length - 1].length < 2)) merged[merged.length - 1] += s; else merged.push(s); });
            // 切ってはいけない語（問い合わせ・つくり方 など）が切れ目をまたぐときはつなぐ
            var keep = ["問い合わせ", "つくり方", "作り方", "使い方", "やり方", "考え方", "見せ方", "見た人", "使い続け", "見える化", "動き出", "立ち上げ", "振り返り", "取り込み", "作り込"];
            for (var k = 1; k < merged.length; k++) {
              var pair = merged[k - 1] + merged[k], cut = merged[k - 1].length;
              if (keep.some(function (w) { var p = pair.indexOf(w); return p > -1 && p < cut && p + w.length > cut; })) { merged.splice(k - 1, 2, pair); k--; }
            }
            if (merged.length) merged[merged.length - 1] += tail; else merged.push(tail);
            var isKata = function (c) { return /[\u30a1-\u30fa\u30fc]/.test(c || ""); }, isKanji = function (c) { return /[\u4e00-\u9fff]/.test(c || ""); };
            var subsplit = function (s) { // 長い塊の中の第2の切れ目：カタカナ語の終わり・名詞に付いた助詞（が・を・に…）のあと
              var out = [], c2 = "";
              for (var i = 0; i < s.length; i++) {
                var p1 = s[i - 1], p2 = s[i - 2], c = s[i];
                var cut = i > 0 && ((isKata(p1) && !isKata(c)) || ("がをにはとのもへで".indexOf(p1) > -1 && (isKanji(p2) || isKata(p2)) && !/[、。，．,.!?！？]/.test(c)));
                if (cut && c2.length >= 2) { out.push(c2); c2 = ""; }
                c2 += c;
              }
              if (c2) { if (c2.length < 2 && out.length) out[out.length - 1] += c2; else out.push(c2); }
              return out;
            };
            merged.forEach(function (s) {
              if (s.length <= maxChars || /^[\x00-\x7f\u00a0]+$/.test(s)) { chunks.push(s); return; } // 英字だけの語（COANA・STUDIO）は途中で折らない
              subsplit(s).forEach(function (t) {
                if (t.length <= maxChars) { chunks.push(t); return; }
                // それでも1行に入らない塊は、前の部分は自然に折り返させ（free）、終わりの3字だけ固定して1〜2字の行を残さない
                chunks.push({ text: t.slice(0, -3), free: true }); chunks.push(t.slice(-3));
              });
            });
          });
          chunks.forEach(function (w) {
            var wd = document.createElement("span"); wd.className = "wd" + (typeof w === "string" ? "" : " wd-free");
            (typeof w === "string" ? w : w.text).split("").forEach(function (c) {
              var s = document.createElement("span"); s.className = "ch"; s.textContent = c === " " ? "\u00a0" : c; s.style.setProperty("--i", n++); wd.appendChild(s);
            });
            frag.appendChild(wd);
          });
          node.parentNode.replaceChild(frag, node);
        } else if (node.nodeType === 1 && node.tagName !== "BR" && !node.classList.contains("dot") && !node.classList.contains("visually-hidden")) {
          Array.prototype.slice.call(node.childNodes).forEach(wrap);
        }
      }
      Array.prototype.slice.call(el.childNodes).forEach(wrap);
      var plain = text.replace(/\s+/g, " ").trim();
      if (/^H[1-6]$/.test(el.tagName)) el.setAttribute("aria-label", plain);
      else { var sr = document.createElement("span"); sr.className = "visually-hidden"; sr.textContent = plain; el.insertBefore(sr, el.firstChild); } // p などは aria-label を使えない
      el.querySelectorAll(".ch").forEach(function (s) { s.setAttribute("aria-hidden", "true"); });
      el.classList.add("is-split");
    };
    document.querySelectorAll(".split").forEach(splitEl);
    // 幅が大きく変わったら（向きの変更など）語のまとめ直し。動きは付けず完成形で出す
    var resplitT;
    window.addEventListener("resize", function () {
      clearTimeout(resplitT);
      resplitT = setTimeout(function () {
        document.querySelectorAll(".split.is-split").forEach(function (el) {
          var w = el.clientWidth || (el.parentElement && el.parentElement.clientWidth) || 0; if (!el.__w || (w > el.__w * 0.85 && w < el.__w * 1.3)) return;
          var wasIn = el.classList.contains("is-in");
          el.innerHTML = el.__orig; el.classList.remove("is-split"); el.removeAttribute("aria-label");
          splitEl(el);
          if (wasIn) { el.classList.add("no-anim"); el.classList.add("is-in"); }
        });
      }, 200);
    });

    // 画面に入ったら .is-in（見出しの字・カード・できること・もっと見る・考え方の丸）
    var targets = document.querySelectorAll(".split:not(.hero .split), .fade:not(.hero .fade), .collage, .grid2, .steps-line, .more-bar, .manifesto .big, .rule-draw, .shots");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.08 });
    targets.forEach(function (el) {
      Array.prototype.forEach.call(el.children, function (c, i) { c.style.setProperty("--i", i); });
      io.observe(el);
    });
    // 何かの理由で合図が来なくても 2.5 秒で全部見せる
    setTimeout(function () { targets.forEach(function (el) { el.classList.add("is-in"); }); }, 2500);
    // 印刷のときは FAQ をすべて開く（閉じたままだと答えが紙に出ない）。終わったら元に戻す
    var printOpened = [];
    window.addEventListener("beforeprint", function () { printOpened = []; document.querySelectorAll("details:not([open])").forEach(function (d) { d.open = true; printOpened.push(d); }); });
    window.addEventListener("afterprint", function () { printOpened.forEach(function (d) { d.open = false; }); printOpened = []; });
    window.__coanaReady = true; // ここまで動けば、頭の 4 秒の保険（js を外して静的な見た目に戻す）は要らない

    if (fine) {
      // ヒーロー：マウスの位置で札とランプが少し動く
      var hero = document.querySelector(".hero");
      if (hero) {
        hero.addEventListener("pointermove", function (e) {
          var r = hero.getBoundingClientRect();
          var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
          hero.style.setProperty("--mx", (x * 24).toFixed(1) + "px");
          hero.style.setProperty("--my", (y * 24).toFixed(1) + "px");
        });
        hero.addEventListener("pointerleave", function () { hero.style.setProperty("--mx", "0px"); hero.style.setProperty("--my", "0px"); });
      }
    }
  }

  // 作品ページ：画面写真を押すと大きく見られる（dialog）。左右の矢印キー・画面の矢印で前後へ、Esc・×・地の部分で閉じる
  (function () {
    var lb = document.getElementById("lb");
    if (!lb || typeof lb.showModal !== "function") return; // 古いブラウザは、リンクのまま画像が開く
    var links = [].slice.call(document.querySelectorAll("a[data-zoom]"));
    if (!links.length) return;
    var cap = lb.querySelector("figcaption"), img = document.createElement("img"), navs = lb.querySelectorAll(".lb-nav"), at = 0;
    img.decoding = "async"; img.alt = ""; // 画像は開いている間だけ置く（閉じている間、中身のない画像を残さない）
    function show(i, step) {
      at = (i + links.length) % links.length;
      var a = links[at];
      if (!img.parentNode) cap.parentNode.insertBefore(img, cap);
      img.src = a.getAttribute("href");
      img.alt = a.getAttribute("data-caption") || "";
      cap.textContent = img.alt;
      if (step) { lb.classList.remove("is-step"); void lb.offsetWidth; lb.classList.add("is-step"); }
    }
    for (var n = 0; n < navs.length; n++) navs[n].hidden = links.length < 2;
    links.forEach(function (a, i) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // 新しいタブで開く操作はそのまま
        e.preventDefault();
        lb.classList.remove("is-step");
        show(i);
        lb.showModal();
      });
    });
    lb.addEventListener("click", function (e) {
      var t = e.target;
      if (t === lb) { lb.close(); return; } // 地の部分
      var b = t.closest ? t.closest("button") : null;
      if (!b) return;
      if (b.hasAttribute("data-lb-close")) lb.close();
      else if (b.hasAttribute("data-lb-step")) show(at + Number(b.getAttribute("data-lb-step")), true);
    });
    lb.addEventListener("keydown", function (e) {
      if (links.length < 2) return;
      if (e.key === "ArrowRight") { e.preventDefault(); show(at + 1, true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); show(at - 1, true); }
    });
    lb.addEventListener("close", function () { if (img.parentNode) img.parentNode.removeChild(img); img.removeAttribute("src"); if (links[at]) links[at].focus(); });
    window.addEventListener("pageshow", function (e) { if (e.persisted && lb.open) lb.close(); });
  })();

  // 作品一覧：種類でしぼる（すべて／サイト・LP／業務システム・AI／ゲーム・動画）。選んだ種類は URL（?kind=）に残り、戻っても同じ並びになる
  (function () {
    var bar = document.querySelector("[data-filter]"), list = document.querySelector("[data-filter-list]");
    if (!bar || !list) return;
    var btns = [].slice.call(bar.querySelectorAll("button")), cards = [].slice.call(list.children), status = document.querySelector("[data-filter-status]");
    bar.hidden = false; list.classList.add("is-live");
    function apply(kind, announce) {
      var shown = 0, last = null;
      cards.forEach(function (c) {
        var on = kind === "all" || c.getAttribute("data-group") === kind;
        c.hidden = !on; c.classList.remove("is-alone");
        if (on) { shown++; last = c; }
      });
      if (last && shown % 2 === 1) last.classList.add("is-alone"); // 最後の1つだけが半分の幅で残らないように
      btns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-kind") === kind)); });
      if (announce && status) status.textContent = shown + " 件の作品を表示しています";
    }
    function go(kind, push) {
      if (!btns.some(function (b) { return b.getAttribute("data-kind") === kind; })) kind = "all";
      var run = function () { apply(kind, push); };
      if (push && !reduce && document.startViewTransition) {
        cards.forEach(function (c) { c.style.viewTransitionName = "wk-" + c.getAttribute("data-slug"); }); // 並び替わる間だけ、カードごとに名前を付ける
        var t = document.startViewTransition(run);
        var clear = function () { cards.forEach(function (c) { c.style.viewTransitionName = ""; }); };
        t.finished.then(clear, clear);
        // 途中で次の操作やページの移動が来ると、切り替えは打ち切られる。打ち切りはエラーとして扱わない（コンソールに出さない）
        if (t.ready) t.ready.catch(function () {});
        if (t.updateCallbackDone) t.updateCallbackDone.catch(function () {});
      } else run();
      if (push) { try { history.replaceState(history.state, "", kind === "all" ? location.pathname : location.pathname + "?kind=" + kind); } catch (e) {} }
    }
    bar.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) go(b.getAttribute("data-kind"), true); });
    var q = /[?&]kind=([a-z]+)/.exec(location.search);
    go(q ? q[1] : "all", false);
  })();

  // お問い合わせフォーム
  var form = document.getElementById("contact-form");
  if (!form) return;
  var done = document.getElementById("contact-done");
  var err = form.querySelector(".form-err");
  var submit = form.querySelector('button[type="submit"]');

  // サービスのページから来たときは、つくりたいものを選んでおく（?type=）
  try {
    var preset = new URLSearchParams(location.search).get("type");
    var sel = form.querySelector("#type");
    if (preset && sel) { Array.prototype.forEach.call(sel.options, function (o) { if (o.text === preset) sel.value = preset; }); }
  } catch (e) { /* 読めなければそのまま */ }

  function setBad(id, msg) {
    var input = form.querySelector("#" + id), f = input.closest(".f");
    var m = f.querySelector(".msg");
    if (msg) { f.classList.add("is-bad"); if (!m) { m = document.createElement("p"); m.className = "msg"; m.id = id + "-msg"; f.appendChild(m); } m.textContent = msg; input.setAttribute("aria-invalid", "true"); input.setAttribute("aria-describedby", id + "-msg"); }
    else { f.classList.remove("is-bad"); if (m) m.remove(); input.removeAttribute("aria-invalid"); input.removeAttribute("aria-describedby"); }
  }
  function validate(d) {
    var ok = true;
    setBad("name", d.name ? "" : "お名前を入力してください。"); if (!d.name) ok = false;
    var mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email);
    setBad("email", mailOk ? "" : "正しいメールアドレスを入力してください。"); if (!mailOk) ok = false;
    setBad("type", d.type ? "" : "つくりたいものを選んでください。"); if (!d.type) ok = false;
    setBad("message", d.message ? "" : "内容を入力してください。"); if (!d.message) ok = false;
    return ok;
  }

  // 下書き：書いている途中でほかのページを見て戻っても、内容が消えないように、このタブの中だけに覚えておく（sessionStorage。送信が済んだら消す。同意のチェックは覚えない）
  var DRAFT = "studio-contact-draft", draftFields = ["company", "name", "email", "type", "message"];
  try {
    var saved = JSON.parse(sessionStorage.getItem(DRAFT) || "{}");
    draftFields.forEach(function (k) { if (saved[k] && form[k] && !form[k].value) form[k].value = saved[k]; });
  } catch (e0) { /* 覚えていなくても動く */ }
  var saveDraft = function () {
    try { var o = {}; draftFields.forEach(function (k) { o[k] = form[k].value; }); sessionStorage.setItem(DRAFT, JSON.stringify(o)); } catch (e1) { /* 覚えられなくても動く */ }
  };
  form.addEventListener("input", function (e) {
    saveDraft();
    // 直した欄のエラーは、その場で消す（直したのに赤い文が残ったままにしない）
    var t = e.target;
    if (t && t.id && t.getAttribute("aria-invalid") === "true" && String(t.value).trim()) setBad(t.id, "");
    if (t && t.name === "consent" && t.checked) err.hidden = true;
  });
  // メールアドレスは、欄を離れたときに形を確かめる（送る直前まで分からない、をなくす）
  form.email.addEventListener("blur", function () {
    var v = form.email.value.trim();
    if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) setBad("email", "正しいメールアドレスを入力してください。");
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.hidden = true;
    var d = {
      company: form.company.value.trim(), name: form.name.value.trim(), email: form.email.value.trim(),
      type: form.type.value, message: form.message.value.trim(), consent: form.consent.checked, website: form.website.value,
    };
    if (!validate(d)) { var firstBad = form.querySelector('[aria-invalid="true"]'); if (firstBad) firstBad.focus(); return; } // 最初の直す所へ移る（読み上げにも伝わる）
    if (!d.consent) { err.textContent = "プライバシーポリシーへの同意をお願いします。"; err.hidden = false; form.consent.focus(); return; }
    if (d.website) { form.hidden = true; done.hidden = false; return; } // 機械の送信は送らずに完了の形に
    window.__arrow = window.__arrow || (submit.querySelector("svg") ? submit.querySelector("svg").outerHTML : ""); submit.disabled = true; submit.textContent = "送信しています…";

    // 顧客管理（CRM）の受け口にも同じ内容を送る。失敗してもフォームの送信は止めない
    try {
      fetch(form.dataset.lead, {
        method: "POST", mode: "cors", keepalive: true, headers: { "content-type": "application/json" },
        body: JSON.stringify({ company: d.company, name: d.name, email: d.email, type: "【STUDIO】" + d.type, message: d.message, meeting: "", page: "/studio" + location.pathname, consent: true, website: "" }),
      }).catch(function () {});
    } catch (e2) { /* 送れなければそのまま */ }

    var body = new URLSearchParams({ company: d.company, name: d.name, email: d.email, type: "【COANA STUDIO】" + d.type, message: d.message, meeting: "", preferred_dates: "", consent: "同意する" });
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 20000);
    fetch(form.dataset.endpoint, { method: "POST", body: body, signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) { return res.json().then(function (j) { return { ok: res.ok && j && j.ok }; }).catch(function () { return { ok: res.ok }; }); })
      .then(function (r) {
        if (!r.ok) throw new Error("ng");
        try { sessionStorage.removeItem(DRAFT); } catch (e4) { /* 消せなくても動く */ }
        form.hidden = true; done.hidden = false; done.scrollIntoView({ block: "start" });
        if (!done.hasAttribute("tabindex")) done.setAttribute("tabindex", "-1");
        done.focus({ preventScroll: true }); // 読み上げにも「送信できた」が伝わる
        if (window.gtag) window.gtag("event", "generate_lead", { form_name: "studio_contact", inquiry_type: d.type });
      })
      .catch(function () {
        err.textContent = navigator.onLine === false
          ? "インターネットにつながっていないようです。接続を確かめてから、もう一度「送信する」を押してください。入力した内容は残っています。"
          : "送信に失敗しました。時間をおいて再度お試しいただくか、LINEからご連絡ください。";
        err.hidden = false;
      })
      .finally(function () { clearTimeout(timer); submit.disabled = false; submit.innerHTML = "送信する " + (window.__arrow || ""); });
  });
})();
