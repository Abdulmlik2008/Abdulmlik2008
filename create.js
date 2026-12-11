"use strict";
/* صفحة إنشاء القائمة: نموذج + معاينة حيّة + مسودة في قاعدة البيانات + تحويل لصفحة الدفع. */
(() => {
  const { LIMITS, clean, slugify, render, str } = window.AGMenu;
  const cfg = window.AG_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const LS = "ag-menu-draft", LAST = "ag-menu-last";
  const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

  const blank = () => ({ title: "", lang: "ar", currency: "LYD", slug: "", slugEdited: false, contact: "",
    data: [{ name: "", items: [{ name: "", price: "", desc: "" }] }] });
  let st = blank();
  try { const s = JSON.parse(localStorage.getItem(LS) || "null"); if (s && Array.isArray(s.data)) st = Object.assign(blank(), s); } catch (_) { /* مسودة تالفة: نبدأ من جديد */ }

  const mk = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
    }
    n.append(...kids);
    return n;
  };
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (_) { /* التخزين غير متاح */ } };
  const note = (msg) => { $("note").textContent = msg || ""; };

  function preview() {
    render($("preview"), { title: st.title, lang: st.lang, currency: st.currency, data: st.data });
    save();
  }

  /* ───── بناء حقول الفئات والأصناف ───── */
  function input(value, max, ph, set, cls, dir) {
    const i = mk("input", { maxlength: String(max), placeholder: ph, class: cls || "" });
    if (dir) i.dir = dir;
    i.value = value;
    i.addEventListener("input", () => { set(i.value); preview(); });
    return i;
  }
  function drawCats() {
    const box = $("cats");
    box.replaceChildren();
    st.data.forEach((c, ci) => {
      const items = mk("div", { class: "mk-items-edit" });
      c.items.forEach((it, ii) => {
        items.append(mk("div", { class: "mk-item-edit" },
          input(it.name, LIMITS.name, "اسم الصنف", (v) => { it.name = v; }, "n"),
          input(it.price, LIMITS.price, "السعر", (v) => { it.price = v; }, "p", "ltr"),
          mk("button", { type: "button", class: "x", "aria-label": "حذف الصنف", onclick: () => { c.items.splice(ii, 1); drawCats(); preview(); } }, "×"),
          input(it.desc, LIMITS.desc, "وصف قصير (اختياري)", (v) => { it.desc = v; }, "d")));
      });
      box.append(mk("fieldset", { class: "card" },
        mk("legend", {}, "فئة " + (ci + 1)),
        input(c.name, LIMITS.cat, "اسم الفئة (مثال: مشروبات ساخنة)", (v) => { c.name = v; }),
        items,
        mk("div", { class: "mk-btns" },
          mk("button", { type: "button", class: "btn btn-ghost", onclick: () => {
            if (c.items.length >= LIMITS.items) return note("الحد الأقصى " + LIMITS.items + " صنفًا في الفئة.");
            c.items.push({ name: "", price: "", desc: "" }); drawCats();
          } }, "+ صنف"),
          st.data.length > 1 ? mk("button", { type: "button", class: "btn btn-ghost", onclick: () => { st.data.splice(ci, 1); drawCats(); preview(); } }, "حذف الفئة") : "")));
    });
  }

  /* ───── معلومات المحل ───── */
  function bindInfo() {
    $("f-origin").textContent = location.host;
    $("f-title").value = st.title; $("f-lang").value = st.lang; $("f-cur").value = st.currency;
    $("f-slug").value = st.slug; $("f-contact").value = st.contact;
    $("f-title").addEventListener("input", (e) => {
      st.title = e.target.value;
      if (!st.slugEdited) { st.slug = slugify(st.title); $("f-slug").value = st.slug; }
      preview();
    });
    $("f-lang").addEventListener("change", (e) => { st.lang = e.target.value === "en" ? "en" : "ar"; preview(); });
    $("f-cur").addEventListener("change", (e) => { st.currency = e.target.value; preview(); });
    $("f-slug").addEventListener("input", (e) => {
      st.slugEdited = true;
      st.slug = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
      e.target.value = st.slug; save();
    });
    $("f-contact").addEventListener("input", (e) => { st.contact = e.target.value; save(); });
    $("add-cat").addEventListener("click", () => {
      if (st.data.length >= LIMITS.cats) return note("الحد الأقصى " + LIMITS.cats + " فئة.");
      st.data.push({ name: "", items: [{ name: "", price: "", desc: "" }] }); drawCats();
    });
    if (cfg.MENU_PRICE_LABEL) { $("price-line").textContent = "رسوم النشر: " + cfg.MENU_PRICE_LABEL + " (دفعة واحدة)"; $("price-line").hidden = false; }
  }

  /* ───── الإرسال: مسودة ثم الدفع ───── */
  async function submit(e) {
    e.preventDefault();
    note("");
    if (!window.AGDB || !window.AGDB.configured) return note("الخدمة غير مفعّلة بعد.");
    if (!cfg.CHECKOUT_URL) return note("الدفع الإلكتروني غير مفعّل بعد. تواصل معنا لإنشاء قائمتك.");
    const data = clean(st.data);
    const title = str(st.title, LIMITS.title);
    if (!title) return note("اكتب اسم المحل.");
    if (!data.length) return note("أضف صنفًا واحدًا على الأقل (الاسم مطلوب).");
    if (!SLUG.test(st.slug)) return note("الرابط: 3 إلى 40 حرفًا إنجليزيًا صغيرًا أو أرقامًا أو شرطة.");

    const id = crypto.randomUUID();
    $("submit").disabled = true;
    try {
      await window.AGDB.createMenuDraft({ id, slug: st.slug, title, contact: str(st.contact, 120),
        lang: st.lang, currency: str(st.currency, 6), data });
    } catch (err) {
      $("submit").disabled = false;
      if (err.status === 409) return note("هذا الرابط مستخدم. جرّب رابطًا آخر.");
      if (/too_many_menus/.test(err.message)) return note("طلبات كثيرة الآن، حاول بعد دقيقة.");
      return note("تعذّر الحفظ: " + err.message);
    }
    try { localStorage.setItem(LAST, st.slug); } catch (_) { /* لا يؤثر على الدفع */ }
    let url;
    try {
      url = new URL(cfg.CHECKOUT_URL);
      if (url.protocol !== "https:") throw new Error("https");
    } catch (_) { $("submit").disabled = false; return note("رابط الدفع غير صحيح في الإعدادات."); }
    url.searchParams.set("checkout[custom][menu_id]", id);
    if (/@/.test(st.contact)) url.searchParams.set("checkout[email]", st.contact.trim());
    location.assign(url.toString());
  }

  /* ───── بعد الرجوع من الدفع: ننتظر تأكيد الـ Webhook ثم نعرض الرابط ───── */
  async function afterPayment() {
    let slug = "";
    try { slug = localStorage.getItem(LAST) || ""; } catch (_) { /* تجاهل */ }
    $("done").hidden = false;
    if (!SLUG.test(slug) || !window.AGDB || !window.AGDB.configured) { $("done-msg").textContent = "إن اكتمل الدفع ستصلك قائمتك على رابطها خلال دقائق."; return; }
    for (let i = 0; i < 40; i++) {
      try {
        if (await window.AGDB.getMenu(slug)) {
          $("done-msg").textContent = "تم النشر! رابط قائمتك جاهز، وفيه رمز QR للطباعة.";
          $("done-link").href = "/m/" + slug; $("done-link").hidden = false;
          try { localStorage.removeItem(LS); } catch (_) { /* تجاهل */ }
          return;
        }
      } catch (_) { /* نعيد المحاولة */ }
      await new Promise((r) => setTimeout(r, 3000));
    }
    $("done-msg").textContent = "لم يصلنا تأكيد الدفع بعد. إن كنت قد دفعت فلا تقلق، ستظهر قائمتك على رابطها فور التأكيد.";
  }

  bindInfo(); drawCats(); preview();
  $("form").addEventListener("submit", submit);
  if (new URLSearchParams(location.search).get("paid") === "1") afterPayment();
})();
