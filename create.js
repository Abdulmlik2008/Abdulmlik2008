"use strict";
/* صفحة إنشاء القائمة: نموذج + معاينة حيّة + مسودة في قاعدة البيانات + تحويل لصفحة الدفع. */
(() => {
  const { LIMITS, clean, slugify, render, str } = window.AGMenu;
  const cfg = window.AG_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const LS = "ag-menu-draft", LAST = "ag-menu-last";   /* LAST = معرّف قائمة الزبون (يعرفه هو فقط) */
  const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

  const blank = () => ({ id: crypto.randomUUID(), title: "", lang: "ar", currency: "LYD", slug: "", slugEdited: false, name: "", phone: "",
    data: [{ name: "", items: [{ name: "", price: "", desc: "", img: "" }] }] });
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
  /* ضغط الصورة في المتصفح: أطول ضلع 640px، JPEG، أقل من ~120KB */
  async function compress(file) {
    if (!/^image\//.test(file.type)) throw new Error("الملف ليس صورة.");
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.55, 0.4]) {
      const b = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
      if (b && b.size <= 120000) return b;
    }
    throw new Error("الصورة كبيرة جدًا، اختر صورة أصغر.");
  }
  function imgBtn(it) {
    const file = mk("input", { type: "file", accept: "image/*", hidden: "" });
    const lbl = mk("button", { type: "button", class: "btn btn-ghost mk-imgbtn" }, it.img ? "تغيير الصورة" : "+ صورة");
    lbl.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files && file.files[0]; file.value = "";
      if (!f) return;
      if (!window.AGDB || !window.AGDB.configured) return note("الخدمة غير مفعّلة بعد.");
      lbl.disabled = true; lbl.textContent = "جارٍ الرفع…"; note("");
      try { it.img = await window.AGDB.uploadMenuImage(st.id, await compress(f)); drawCats(); preview(); }
      catch (e) { lbl.disabled = false; lbl.textContent = it.img ? "تغيير الصورة" : "+ صورة"; note("تعذّر رفع الصورة: " + e.message); }
    });
    const box = mk("div", { class: "mk-imgrow" }, lbl, file);
    if (it.img) box.append(mk("button", { type: "button", class: "btn btn-ghost", onclick: () => { it.img = ""; drawCats(); preview(); } }, "حذف الصورة"));
    return box;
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
          input(it.desc, LIMITS.desc, "وصف قصير (اختياري)", (v) => { it.desc = v; }, "d"),
          imgBtn(it)));
      });
      box.append(mk("fieldset", { class: "card" },
        mk("legend", {}, "فئة " + (ci + 1)),
        input(c.name, LIMITS.cat, "اسم الفئة (مثال: مشروبات ساخنة)", (v) => { c.name = v; }),
        items,
        mk("div", { class: "mk-btns" },
          mk("button", { type: "button", class: "btn btn-ghost", onclick: () => {
            if (c.items.length >= LIMITS.items) return note("الحد الأقصى " + LIMITS.items + " صنفًا في الفئة.");
            c.items.push({ name: "", price: "", desc: "", img: "" }); drawCats();
          } }, "+ صنف"),
          st.data.length > 1 ? mk("button", { type: "button", class: "btn btn-ghost", onclick: () => { st.data.splice(ci, 1); drawCats(); preview(); } }, "حذف الفئة") : "")));
    });
  }

  /* ───── معلومات المحل ───── */
  function bindInfo() {
    $("f-origin").textContent = location.host;
    $("f-title").value = st.title; $("f-lang").value = st.lang; $("f-cur").value = st.currency;
    $("f-slug").value = st.slug; $("f-name").value = st.name; $("f-phone").value = st.phone;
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
    $("f-name").addEventListener("input", (e) => { st.name = e.target.value; save(); });
    $("f-phone").addEventListener("input", (e) => { st.phone = e.target.value; save(); });
    $("add-cat").addEventListener("click", () => {
      if (st.data.length >= LIMITS.cats) return note("الحد الأقصى " + LIMITS.cats + " فئة.");
      st.data.push({ name: "", items: [{ name: "", price: "", desc: "", img: "" }] }); drawCats();
    });
    $("price-line").textContent = "رسوم النشر: " + price() + " (دفعة واحدة بالتحويل المصرفي)"; $("price-line").hidden = false;
  }

  /* ───── الإرسال: نحفظ مسودة ببيانات الزبون ثم نعرض صفحة التحويل ───── */
  const price = () => cfg.MENU_PRICE + " " + (cfg.MENU_CURRENCY || "");
  const show = (name) => { for (const id of ["pay", "wait"]) $(id).hidden = id !== name; $("form").hidden = !!name; document.querySelector(".mk-preview").hidden = !!name; };
  let menuId = "", menuSlug = "", pollT = null;

  function showPay(msg) {
    const b = cfg.BANK || {};
    $("pay-amt").textContent = price();
    $("b-acc").textContent = b.account || ""; $("b-iban").textContent = b.iban || ""; $("b-holder").textContent = b.holder || "";
    $("pay-note").textContent = msg || "";
    show("pay");
  }
  function showWait(kind, claims) {
    $("done-link").hidden = true; $("btn-retry").hidden = true;
    if (kind === "paid") {
      $("wait-h").textContent = "تمت الموافقة، قائمتك جاهزة";
      $("wait-msg").textContent = "رابط قائمتك ورمز QR جاهزان للطباعة.";
      $("done-link").href = "/m/" + menuSlug; $("done-link").hidden = false;
      try { localStorage.removeItem(LS); } catch (_) { /* تجاهل */ }
    } else if (kind === "rejected") {
      $("wait-h").textContent = "لم نجد الحوالة بعد";
      $("wait-msg").textContent = claims >= 2
        ? "سنتصل بك على رقم هاتفك لنتفاهم معك. وإن كنت قد حوّلت فعلًا فانتظر اتصالنا."
        : "تأكد من التحويل إلى الحساب الصحيح ثم اضغط «عاود التحويل».";
      $("btn-retry").hidden = false;
    } else {
      $("wait-h").textContent = "بانتظار التأكد من الحوالة";
      $("wait-msg").textContent = "نراجع الحوالة الآن. ابقَ في هذه الصفحة وستظهر قائمتك فور الموافقة.";
    }
    show("wait");
  }

  async function poll() {
    clearTimeout(pollT);
    try {
      const r = await window.AGDB.menuStatus(menuId);
      if (r.slug) menuSlug = r.slug;
      if (r.status === "paid") return showWait("paid");
      if (r.status === "rejected") return showWait("rejected", r.claims);
      if (r.status === "pending") showWait("pending");
    } catch (_) { /* نعيد المحاولة */ }
    pollT = setTimeout(poll, 4000);
  }

  async function submit(e) {
    e.preventDefault();
    note("");
    if (!window.AGDB || !window.AGDB.configured) return note("الخدمة غير مفعّلة بعد.");
    const data = clean(st.data);
    const title = str(st.title, LIMITS.title);
    const name = str(st.name, 80), phone = str(st.phone, 25);
    if (!title) return note("اكتب اسم المطعم أو المقهى.");
    if (!name) return note("اكتب اسمك.");
    if (phone.replace(/\D/g, "").length < 7) return note("اكتب رقم هاتف صحيح.");
    if (!data.length) return note("أضف صنفًا واحدًا على الأقل (الاسم مطلوب).");
    if (!SLUG.test(st.slug)) return note("الرابط: 3 إلى 40 حرفًا إنجليزيًا صغيرًا أو أرقامًا أو شرطة.");

    const id = st.id;
    $("submit").disabled = true;
    try {
      await window.AGDB.createMenuDraft({ id, slug: st.slug, title, customer_name: name, phone,
        lang: st.lang, currency: str(st.currency, 6), data });
    } catch (err) {
      $("submit").disabled = false;
      if (err.status === 409) return note("هذا الرابط مستخدم. جرّب رابطًا آخر.");
      if (/too_many_menus/.test(err.message)) return note("طلبات كثيرة الآن، حاول بعد دقيقة.");
      return note("تعذّر الحفظ: " + err.message);
    }
    $("submit").disabled = false;
    menuId = id; menuSlug = st.slug;
    try { localStorage.setItem(LAST, id); } catch (_) { /* لا يؤثر على الدفع */ }
    showPay();
  }

  async function claim() {
    $("btn-done").disabled = true;
    try {
      const r = await window.AGDB.claimTransfer(menuId);
      if (!r.ok) { showPay(r.error === "too_fast" ? "انتظر لحظات ثم اضغط مرة أخرى." : "تعذّر الإرسال، حاول مرة أخرى."); return; }
      showWait(r.status === "paid" ? "paid" : "pending", r.claims);
      poll();
    } catch (_) {
      showPay("تعذّر الاتصال بالخادم، حاول مرة أخرى.");
    } finally { $("btn-done").disabled = false; }
  }

  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($(b.dataset.copy).textContent); b.textContent = "تم النسخ"; setTimeout(() => { b.textContent = "نسخ"; }, 1500); } catch (_) { /* النسخ غير متاح */ }
  }));
  $("btn-done").addEventListener("click", claim);
  $("btn-retry").addEventListener("click", () => { clearTimeout(pollT); showPay("حوّل المبلغ ثم اضغط «تم التحويل»."); });

  /* ───── استئناف زبون عاد للصفحة (يتذكر قائمته على نفس الجهاز) ───── */
  async function resume() {
    let id = "";
    try { id = localStorage.getItem(LAST) || ""; } catch (_) { /* تجاهل */ }
    if (!/^[0-9a-f-]{36}$/i.test(id) || !window.AGDB || !window.AGDB.configured) return;
    try {
      const r = await window.AGDB.menuStatus(id);
      if (!r || r.status === "none") return;
      menuId = id; menuSlug = r.slug || "";
      if (r.status === "draft") showPay();
      else if (r.status === "paid") showWait("paid");
      else if (r.status === "rejected") showWait("rejected", r.claims);
      else { showWait("pending"); poll(); }
    } catch (_) { /* نترك النموذج ظاهرًا */ }
  }

  bindInfo(); drawCats(); preview();
  $("form").addEventListener("submit", submit);
  resume();
})();
