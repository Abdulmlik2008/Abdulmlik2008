"use strict";
/* صفحة إنشاء القائمة: قائمة جديدة أو إضافة أصناف لقائمة قديمة + معاينة حيّة + دفع بالتحويل + أدوات صاحب القائمة. */
(() => {
  const { LIMITS, clean, slugify, render, str, price, priceLines, THEME } = window.AGMenu;
  const cfg = window.AG_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const LS = "ag-menu-draft", LAST = "ag-menu-last", MINE = "ag-menus";
  const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const DEF_COLOR = "#1f5a85";
  const cur = () => cfg.MENU_CURRENCY || "د.ل";
  const L = (n) => n + " " + cur();

  const blank = () => ({ id: crypto.randomUUID(), title: "", lang: "ar", currency: "LYD", slug: "", slugEdited: false, name: "", phone: "",
    theme: "", logo: "", mode: "new", parent: null, data: [{ name: "", items: [{ name: "", price: "", desc: "", img: "" }] }] });
  let st = blank();
  try { const s = JSON.parse(localStorage.getItem(LS) || "null"); if (s && Array.isArray(s.data)) st = Object.assign(blank(), s, { mode: "new", parent: null }); } catch (_) { /* مسودة تالفة: نبدأ من جديد */ }

  const mk = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
    }
    n.append(...kids);
    return n;
  };
  const save = () => { if (st.mode !== "new") return; try { localStorage.setItem(LS, JSON.stringify(st)); } catch (_) { /* التخزين غير متاح */ } };
  const note = (msg) => { $("note").textContent = msg || ""; };

  /* قائمة قوائمي على هذا الجهاز: [{id, title, slug, parent?}] */
  const mine = () => { try { const a = JSON.parse(localStorage.getItem(MINE) || "[]"); return Array.isArray(a) ? a.filter((x) => x && UUID.test(x.id)) : []; } catch (_) { return []; } };
  const addMine = (e) => { const a = mine().filter((x) => x.id !== e.id); a.push(e); try { localStorage.setItem(MINE, JSON.stringify(a.slice(-40))); } catch (_) { /* تجاهل */ } };

  /* المبلغ المطلوب: قائمة جديدة = السعر كاملًا، وإضافة أصناف = الفرق عن السعر القديم */
  const due = () => Math.max(0, price(st.data) - (st.mode === "addon" && st.parent ? st.parent.price : 0));

  function pricing() {
    const total = due();
    const line = $("price-line"), det = $("price-detail");
    line.hidden = false; det.hidden = false;
    if (st.mode === "addon") {
      line.textContent = "قيمة الأصناف المضافة: " + L(total);
      det.textContent = total ? "الفرق بين قائمتك الجديدة وقائمتك المدفوعة سابقًا." : "أضف أصنافًا جديدة أكثر من القائمة القديمة لتظهر القيمة.";
    } else {
      line.textContent = "الإجمالي: " + L(total) + " (دفعة واحدة بالتحويل المصرفي)";
      det.textContent = priceLines(st.data).map((l) => l.label + ": " + l.amount).join(" • ");
    }
  }
  function preview() {
    render($("preview"), { title: st.title, lang: st.lang, currency: st.currency, theme: st.theme, logo: st.logo, data: st.data });
    pricing(); save();
  }

  /* ───── ضغط الصور ورفعها ───── */
  async function compress(file, side, maxBytes) {
    if (!/^image\//.test(file.type)) throw new Error("الملف ليس صورة.");
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.55, 0.4]) {
      const b = await new Promise((r) => c.toBlob(r, "image/jpeg", q));
      if (b && b.size <= maxBytes) return b;
    }
    throw new Error("الصورة كبيرة جدًا، اختر صورة أصغر.");
  }
  const upload = async (file, side) => window.AGDB.uploadMenuImage(st.id, await compress(file, side, 120000));

  function imgBtn(it) {
    const file = mk("input", { type: "file", accept: "image/*", hidden: "" });
    const lbl = mk("button", { type: "button", class: "btn btn-ghost mk-imgbtn" }, it.img ? "تغيير الصورة" : "+ صورة");
    lbl.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const f = file.files && file.files[0]; file.value = "";
      if (!f) return;
      if (!window.AGDB || !window.AGDB.configured) return note("الخدمة غير مفعّلة بعد.");
      lbl.disabled = true; lbl.textContent = "جارٍ الرفع…"; note("");
      try { it.img = await upload(f, 640); drawCats(); preview(); }
      catch (e) { lbl.disabled = false; lbl.textContent = it.img ? "تغيير الصورة" : "+ صورة"; note("تعذّر رفع الصورة: " + e.message); }
    });
    const box = mk("div", { class: "mk-imgrow" }, lbl, file);
    if (it.img) box.append(mk("button", { type: "button", class: "btn btn-ghost", onclick: () => { it.img = ""; drawCats(); preview(); } }, "حذف الصورة"));
    return box;
  }

  /* ───── بناء حقول الفئات والأصناف ───── */
  function input(value, max, ph, set, cls, dir) {
    const i = mk("input", { maxlength: String(max), placeholder: ph, class: cls || "" });
    if (dir) i.dir = dir;
    i.value = value;
    i.addEventListener("input", () => { set(i.value); preview(); });
    return i;
  }
  const emptyItem = () => ({ name: "", price: "", desc: "", img: "" });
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
            c.items.push(emptyItem()); drawCats(); preview();
          } }, "+ صنف"),
          st.data.length > 1 ? mk("button", { type: "button", class: "btn btn-ghost", onclick: () => { st.data.splice(ci, 1); drawCats(); preview(); } }, "حذف الفئة") : "")));
    });
  }

  /* ───── معلومات المحل ───── */
  function syncInfo() {
    $("f-title").value = st.title; $("f-lang").value = st.lang; $("f-cur").value = st.currency;
    $("f-slug").value = st.slug; $("f-name").value = st.name; $("f-phone").value = st.phone;
    $("f-color").value = THEME.test(st.theme) ? st.theme : DEF_COLOR;
    const addon = st.mode === "addon";
    $("f-title").disabled = addon; $("f-name").disabled = addon; $("f-phone").disabled = addon;
    $("slug-row").hidden = addon;
    const mn = $("mode-note");
    mn.hidden = !addon;
    if (addon) mn.textContent = "إضافة أصناف إلى قائمتك: " + st.title;
    logoUi();
  }
  function logoUi() {
    $("logo-prev").hidden = !st.logo; $("logo-del").hidden = !st.logo;
    $("logo-btn").textContent = st.logo ? "تغيير الشعار" : "+ شعار";
    if (st.logo) $("logo-prev").src = String(cfg.SUPABASE_URL || "").replace(/\/+$/, "") + "/storage/v1/object/public/menu-images/" + st.logo;
  }
  function bindInfo() {
    $("f-origin").textContent = location.host;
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
    $("f-color").addEventListener("input", (e) => { st.theme = e.target.value.toLowerCase(); preview(); });
    $("color-reset").addEventListener("click", () => { st.theme = ""; $("f-color").value = DEF_COLOR; preview(); });
    $("logo-btn").addEventListener("click", () => $("logo-file").click());
    $("logo-del").addEventListener("click", () => { st.logo = ""; logoUi(); preview(); });
    $("logo-file").addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = "";
      if (!f) return;
      if (!window.AGDB || !window.AGDB.configured) return note("الخدمة غير مفعّلة بعد.");
      $("logo-btn").disabled = true; note("");
      try { st.logo = await upload(f, 256); logoUi(); preview(); }
      catch (err) { note("تعذّر رفع الشعار: " + err.message); }
      $("logo-btn").disabled = false;
    });
    $("add-cat").addEventListener("click", () => {
      if (st.data.length >= LIMITS.cats) return note("الحد الأقصى " + LIMITS.cats + " فئة.");
      st.data.push({ name: "", items: [emptyItem()] }); drawCats(); preview();
    });
  }

  /* ───── الشاشات ───── */
  const PANELS = ["start", "pay", "wait", "owner"];
  const show = (name) => {
    for (const id of PANELS) $(id).hidden = id !== name;
    $("form").hidden = !!name; document.querySelector(".mk-preview").hidden = !!name;
  };
  let menuId = "", menuSlug = "", linkSlug = "", payAmt = 0, pollT = null;

  function showPay(msg) {
    const b = cfg.BANK || {};
    $("pay-amt").textContent = L(payAmt);
    $("b-acc").textContent = b.account || ""; $("b-iban").textContent = b.iban || ""; $("b-holder").textContent = b.holder || "";
    $("pay-note").textContent = msg || "";
    show("pay");
  }
  function showWait(kind, claims) {
    $("done-link").hidden = true; $("btn-retry").hidden = true;
    if (kind === "rejected") {
      $("wait-h").textContent = "لم نجد الحوالة بعد";
      $("wait-msg").textContent = claims >= 2
        ? "سنتصل بك على رقم هاتفك لنتفاهم معك. وإن كنت قد حوّلت فعلًا فانتظر اتصالنا."
        : "تأكد من التحويل إلى الحساب الصحيح ثم اضغط «عاود التحويل».";
      $("btn-retry").hidden = false;
    } else {
      $("wait-h").textContent = "بانتظار التأكد من الحوالة";
      $("wait-msg").textContent = "نراجع الحوالة الآن. ابقَ في هذه الصفحة وستظهر قائمتك وفاتورتك فور الموافقة.";
    }
    show("wait");
  }

  /* أدوات صاحب القائمة: رابط + QR + طباعة + الفاتورة */
  async function showOwner(id, slug, heading) {
    const url = location.origin + "/m/" + slug;
    $("owner-h").textContent = heading || "قائمتك جاهزة";
    $("owner-link").textContent = url;
    $("owner-open").href = "/m/" + slug;
    if (typeof qrcode === "function") {
      const q = qrcode(0, "M"); q.addData(url); q.make();
      const src = q.createDataURL(8, 3);
      $("owner-qr").src = src; $("owner-dl").href = src; $("owner-dl").download = "qr-" + slug + ".png";
    }
    $("inv-box").replaceChildren(); $("inv-wrap").hidden = true;
    show("owner");
    try {
      const inv = await window.AGDB.menuInvoice(id);
      if (inv && inv.number) {
        const sheet = window.AGInvoice.build(inv);
        $("inv-box").append(sheet);
        $("inv-wrap").hidden = false;
        requestAnimationFrame(() => { const avail = $("inv-box").clientWidth - 16; if (avail > 0 && avail < 794) sheet.style.setProperty("zoom", String(avail / 794)); });
      }
    } catch (_) { /* الفاتورة ستظهر لاحقًا */ }
  }
  const printSection = (kind) => {
    document.body.dataset.print = kind;
    const done = () => { delete document.body.dataset.print; window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  };

  async function onPaid() {
    try { localStorage.removeItem(LS); } catch (_) { /* تجاهل */ }
    showOwner(menuId, linkSlug || menuSlug, "تمت الموافقة، قائمتك جاهزة");
  }

  async function poll() {
    clearTimeout(pollT);
    try {
      const r = await window.AGDB.menuStatus(menuId);
      if (r.slug) menuSlug = r.slug;
      if (r.status === "paid") return onPaid();
      if (r.status === "rejected") return showWait("rejected", r.claims);
      if (r.status === "pending") showWait("pending");
    } catch (_) { /* نعيد المحاولة */ }
    pollT = setTimeout(poll, 4000);
  }

  /* ───── الإرسال: نحفظ مسودة ببيانات الزبون ثم نعرض صفحة التحويل ───── */
  async function submit(e) {
    e.preventDefault();
    note("");
    if (!window.AGDB || !window.AGDB.configured) return note("الخدمة غير مفعّلة بعد.");
    const addon = st.mode === "addon";
    const data = clean(st.data);
    const title = str(st.title, LIMITS.title);
    const name = str(st.name, 80), phone = str(st.phone, 25);
    if (!title) return note("اكتب اسم المطعم أو المقهى.");
    if (!name) return note("اكتب اسمك.");
    if (phone.replace(/\D/g, "").length < 7) return note("اكتب رقم هاتف صحيح.");
    if (!data.length) return note("أضف صنفًا واحدًا على الأقل (الاسم مطلوب).");
    if (!addon && !SLUG.test(st.slug)) return note("الرابط: 3 إلى 40 حرفًا إنجليزيًا صغيرًا أو أرقامًا أو شرطة.");
    const amount = due();
    if (addon && amount <= 0) return note("أضف أصنافًا جديدة أولًا.");

    const id = addon ? crypto.randomUUID() : st.id;
    const slug = addon ? "add-" + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join("") : st.slug;
    $("submit").disabled = true;
    try {
      await window.AGDB.createMenuDraft(Object.assign({ id, slug, title, customer_name: name, phone,
        lang: st.lang, currency: str(st.currency, 6), data, theme: THEME.test(st.theme) ? st.theme : "", logo: st.logo || "", amount_due: amount },
        addon ? { parent_id: st.parent.id } : {}));
    } catch (err) {
      $("submit").disabled = false;
      if (err.status === 409) return note("هذا الرابط مستخدم. جرّب رابطًا آخر.");
      if (/too_many_menus/.test(err.message)) return note("طلبات كثيرة الآن، حاول بعد دقيقة.");
      return note("تعذّر الحفظ: " + err.message);
    }
    $("submit").disabled = false;
    menuId = id; menuSlug = slug; payAmt = amount; linkSlug = addon ? st.parent.slug : slug;
    try { localStorage.setItem(LAST, id); } catch (_) { /* لا يؤثر على الدفع */ }
    addMine(addon ? { id, title, slug: linkSlug, addon: true } : { id, title, slug });
    showPay();
  }

  async function claim() {
    $("btn-done").disabled = true;
    try {
      const r = await window.AGDB.claimTransfer(menuId);
      if (!r.ok) { showPay(r.error === "too_fast" ? "انتظر لحظات ثم اضغط مرة أخرى." : "تعذّر الإرسال، حاول مرة أخرى."); return; }
      if (r.status === "paid") return onPaid();
      showWait("pending", r.claims);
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
  $("owner-print").addEventListener("click", () => printSection("qr"));
  $("inv-save").addEventListener("click", () => printSection("inv"));
  $("owner-back").addEventListener("click", () => { clearTimeout(pollT); openStart(true); });

  /* ───── البداية: جديدة أو إضافة أصناف ───── */
  function startNew() {
    if (st.mode !== "new" || mine().some((m) => m.id === st.id)) st = blank();   /* معرّف قائمة سبق إرسالها لا يُعاد */
    st.mode = "new"; st.parent = null;
    syncInfo(); drawCats(); preview(); show(null);
  }
  async function startAddon(id) {
    try {
      const p = await window.AGDB.getMyMenu(id);
      if (!p || !p.slug) { $("mine-note").textContent = "تعذّر فتح هذه القائمة."; return; }
      const data = clean(p.data);
      st = Object.assign(blank(), { mode: "addon", title: p.title, lang: p.lang, currency: p.currency, theme: p.theme || "", logo: p.logo || "",
        name: p.customer_name || "", phone: p.phone || "", slug: p.slug, data,
        parent: { id: p.id, slug: p.slug, title: p.title, price: price(data) } });
      syncInfo(); drawCats(); preview(); show(null);
    } catch (_) { $("mine-note").textContent = "تعذّر الاتصال، حاول مرة أخرى."; }
  }

  function drawMine(list) {
    const ul = $("mine-list");
    ul.replaceChildren();
    for (const m of list) {
      const li = mk("li", {}, mk("b", {}, m.title + (m.addon ? " (إضافة أصناف)" : "")));
      const btns = mk("span", { class: "mk-btns" });
      if (!m.addon) btns.append(mk("button", { type: "button", class: "btn", onclick: () => startAddon(m.id) }, "إضافة أصناف"));
      btns.append(mk("button", { type: "button", class: "btn btn-ghost", onclick: () => { menuId = m.id; showOwner(m.id, m.slug, m.title); } }, "الرابط وQR والفاتورة"));
      li.append(btns); ul.append(li);
    }
  }
  /* نُظهر فقط القوائم المدفوعة فعلًا (نتحقق من الخادم) */
  async function loadMine() {
    const checked = [];
    for (const m of mine()) {
      try { const r = await window.AGDB.menuStatus(m.id); if (r.status === "paid") checked.push(m); } catch (_) { /* تجاهل */ }
    }
    drawMine(checked);
    $("mine-note").textContent = checked.length ? "" : "لا توجد قوائم مدفوعة على هذا الجهاز.";
    return checked.length;
  }
  async function openStart(showMine) {
    show("start");
    const n = window.AGDB && window.AGDB.configured ? await loadMine() : 0;
    $("mine").hidden = !(showMine || n);
  }
  $("btn-new").addEventListener("click", startNew);
  $("btn-addon").addEventListener("click", () => { $("mine").hidden = false; loadMine(); });
  $("mine-find").addEventListener("click", async () => {
    const ph = $("mine-phone").value.trim();
    if (ph.replace(/\D/g, "").length < 9) { $("mine-note").textContent = "اكتب رقم الهاتف كاملًا."; return; }
    $("mine-find").disabled = true;
    try {
      const found = await window.AGDB.findMyMenus(ph);
      if (!found.length) { $("mine-note").textContent = "لم نجد قوائم مدفوعة بهذا الرقم."; return; }
      for (const f of found) addMine({ id: f.id, title: f.title, slug: f.slug });
      await loadMine();
    } catch (err) {
      $("mine-note").textContent = /too_many/.test(err.message) ? "محاولات كثيرة، حاول بعد دقيقة." : "تعذّر البحث، حاول مرة أخرى.";
    } finally { $("mine-find").disabled = false; }
  });

  /* ───── استئناف زبون عاد للصفحة بمسودة أو حوالة معلّقة ───── */
  async function resume() {
    let id = "";
    try { id = localStorage.getItem(LAST) || ""; } catch (_) { /* تجاهل */ }
    if (!UUID.test(id) || !window.AGDB || !window.AGDB.configured) return false;
    try {
      const r = await window.AGDB.menuStatus(id);
      if (!r || r.status === "none" || r.status === "paid") return false;
      menuId = id; menuSlug = r.slug || ""; payAmt = Number(r.amount_due) || price(st.data);
      if (r.parent_id) { const p = await window.AGDB.getMyMenu(r.parent_id); linkSlug = (p && p.slug) || ""; }
      if (r.status === "draft") showPay();
      else if (r.status === "rejected") showWait("rejected", r.claims);
      else { showWait("pending"); poll(); }
      return true;
    } catch (_) { return false; }
  }

  bindInfo(); syncInfo(); drawCats(); preview();
  $("form").addEventListener("submit", submit);
  (async () => { if (!(await resume())) openStart(false); })();
})();
