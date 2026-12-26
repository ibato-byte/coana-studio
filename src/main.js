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
    btn.addEventListener("click", function () { setMenu(true); });
    closeBtn.addEventListener("click", function () { setMenu(false); });
    menu.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) setMenu(false); });
  }

  // 画面に入ったら少し浮かぶ（カードと章の見出しだけ。動きを減らす設定では何もしない）
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce && "IntersectionObserver" in window) {
    var targets = document.querySelectorAll(".card, .svc-row, .pt, .steps li, .plan");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.1 });
    targets.forEach(function (el, i) { el.classList.add("rv"); el.style.transitionDelay = (i % 4) * 60 + "ms"; io.observe(el); });
    // 念のため：何かの理由で画面に入った合図が来なくても、2秒後には全部見える
    setTimeout(function () { targets.forEach(function (el) { el.classList.add("in"); }); }, 2000);
  }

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
    var f = form.querySelector("#" + id).closest(".f");
    var m = f.querySelector(".msg");
    if (msg) { f.classList.add("is-bad"); if (!m) { m = document.createElement("p"); m.className = "msg"; f.appendChild(m); } m.textContent = msg; }
    else { f.classList.remove("is-bad"); if (m) m.remove(); }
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

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    err.hidden = true;
    var d = {
      company: form.company.value.trim(), name: form.name.value.trim(), email: form.email.value.trim(),
      type: form.type.value, message: form.message.value.trim(), consent: form.consent.checked, website: form.website.value,
    };
    if (!validate(d)) return;
    if (!d.consent) { err.textContent = "プライバシーポリシーへの同意をお願いします。"; err.hidden = false; return; }
    if (d.website) { form.hidden = true; done.hidden = false; return; } // 機械の送信は送らずに完了の形に
    submit.disabled = true; submit.textContent = "送信しています…";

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
        form.hidden = true; done.hidden = false; done.scrollIntoView({ block: "start" });
        if (window.gtag) window.gtag("event", "generate_lead", { form_name: "studio_contact", inquiry_type: d.type });
      })
      .catch(function () {
        err.textContent = "送信に失敗しました。時間をおいて再度お試しいただくか、LINEからご連絡ください。"; err.hidden = false;
      })
      .finally(function () { clearTimeout(timer); submit.disabled = false; submit.textContent = "送信する"; });
  });
})();
