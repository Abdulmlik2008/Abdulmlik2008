"use strict";
/* لوحة إدارة AG Studio — واجهة فقط؛ كل البيانات في Supabase وتحميها قواعد RLS.
   ملاحظة أمان: لا نستخدم innerHTML إطلاقًا، كل نص يدخل الصفحة عبر textContent. */

const DB = window.AGDB;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.classList.add("js");

const $ = (s, r = document) => r.querySelector(s);
const STAGES = ["قيد التفاهم", "قيد التنفيذ", "قيد التجربة", "تم التسليم"];
const PHASES = ["العربون", "دفعة بدء العمل", "دفعة ما قبل التسليم"];
const METHODS = { cash: "كاش", transfer: "حوالة" };
const SERVICES = ["موقع إلكتروني لمتجر", "مشروع تخرج", "هوية بصرية وشعار", "قائمة أسعار لمطعم أو مقهى", "شيء آخر"];
const CATS = { hosting: "استضافة ودومين", ads: "إعلانات", tools: "أدوات واشتراكات", salary: "رواتب وأجور", other: "أخرى" };
const CURS = { LYD: "د.ل", USD: "$" };
const IDLE_MS = 20 * 60 * 1000;

const S = { orders: [], projects: [], payments: [], expenses: [], invoices: [], menus: [], employees: [], tasks: [], refs: [], office: { ready: false, error: "" } };
const UI = { filter: "new", stage: 1, search: "", month: "all", view: "orders", tf: "pending" };
let ANIM = true;

/* ───────────────────────── أدوات عامة ───────────────────────── */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  kids.flat(Infinity).forEach((c) => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
  return el;
}
const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const digits = (s) => String(s == null ? "" : s)
  .replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660)
  .replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x6f0);
const clean = (s) => digits(s).replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
const fnum = (v) => num(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
const moneyT = (v, c) => `${fnum(v)} ${CURS[c] || c}`;
const money = (v, c) => h("bdi", { dir: "ltr", class: "mny", text: moneyT(v, c) });
const pad = (x) => String(x).padStart(2, "0");
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parseD = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
const fmtDate = (s) => { if (!s) return "—"; const d = parseD(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const fmtTime = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const localDay = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const daysBetween = (a, b) => Math.max(1, Math.round((parseD(b) - parseD(a)) / 864e5));
const waNumber = (p) => {
  let d = digits(p).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "218" + d.slice(1);
  return d;
};
const waHref = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

const projOf = (id) => S.projects.find((p) => p.id === id);
const paysOf = (id) => S.payments.filter((p) => p.project_id === id);
const paidOf = (id) => paysOf(id).reduce((a, p) => a + num(p.amount), 0);
const remOf = (p) => (p.price == null ? null : Math.max(0, num(p.price) - paidOf(p.id)));

function toast(msg, bad, ms) {
  const box = $("#toast");
  box.replaceChildren(h("div", { class: bad ? "err" : "", text: msg }));
  clearTimeout(toast.t);
  toast.t = setTimeout(() => box.replaceChildren(), ms || 3600);
}
function errText(e) {
  if (!e) return "حدث خطأ غير متوقع.";
  if (/too_many_orders/.test(e.message)) return "طلبات كثيرة، حاول بعد قليل.";
  return e.message || "حدث خطأ غير متوقع.";
}
async function act(fn) {
  try { return await fn(); }
  catch (e) {
    if (e && e.status === 401) { forceLogout("انتهت الجلسة، سجّل الدخول من جديد."); return undefined; }
    toast(errText(e), true);
    return undefined;
  }
}

/* حركة الدخول: تُستخدم عند فتح القسم فقط، لا عند كل تحديث للبيانات */
function rv(el, i) {
  if (ANIM && !calm) { el.classList.add("reveal", "in"); el.style.setProperty("--i", Math.min(i || 0, 14)); }
  return el;
}
function titleEl(t) {
  const el = h("h1", { class: "h2" });
  if (!ANIM || calm) { el.textContent = t; return el; }
  el.classList.add("head", "in");
  t.split(" ").forEach((w, i) => { const s = h("span", { class: "w", text: w }); s.style.setProperty("--i", i); el.append(s, " "); });
  return el;
}
const head = (title, ...actions) => h("div", { class: "page-head" }, titleEl(title), h("div", { class: "actions" }, actions));
const btn = (label, cls, onclick, extra) => h("button", { type: "button", class: "btn " + (cls || ""), onclick, ...(extra || {}), text: label });
const empty = (t) => h("div", { class: "empty", text: t });

/* ───────────────────────── النوافذ ───────────────────────── */
const dlg = $("#dlg");
function openModal(title, body, wide) {
  dlg.className = "modal" + (wide ? " wide" : "");
  dlg.replaceChildren(
    h("div", { class: "modal-head" }, h("h2", { text: title }), h("button", { class: "x", type: "button", "aria-label": "إغلاق", onclick: closeModal, text: "×" })),
    h("div", { class: "modal-body" }, body)
  );
  if (!dlg.open) dlg.showModal();
}
function closeModal() { if (dlg.open) dlg.close(); }
// حدث close يصل بعد الإغلاق بقليل؛ إن أُعيد فتح النافذة بمحتوى جديد في الأثناء فلا نمسحه
dlg.addEventListener("close", () => { if (!dlg.open) dlg.replaceChildren(); });
dlg.addEventListener("click", (e) => { if (e.target === dlg) closeModal(); });

function confirmBox(msg, ok, danger) {
  return new Promise((res) => {
    const d = $("#cfm");
    let done = false;
    const fin = (v) => { if (done) return; done = true; if (d.open) d.close(); res(v); };
    d.replaceChildren(h("div", { class: "modal-body" },
      h("p", { class: "cfm-msg", text: msg }),
      h("div", { class: "form-actions" },
        btn("إلغاء", "plain sm", () => fin(false)),
        btn(ok || "تأكيد", "sm" + (danger ? " danger" : ""), () => fin(true)))));
    d.addEventListener("close", () => fin(false), { once: true });
    d.showModal();
  });
}

const field = (label, input, hint) => h("label", {}, h("span", { text: label }), input, hint ? h("small", { class: "hint", text: hint }) : null);
const sel = (name, opts, value) => h("select", { name }, opts.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) ? true : null, text: t })));
const projOpts = () => S.projects.map((p) => [p.id, `${p.client_name} — ${p.title}`]);

/* ───────────────────────── تحميل البيانات ───────────────────────── */
async function loadAll() {
  const [orders, projects, payments, expenses, invoices, menus] = await Promise.all([
    DB.select("orders", "select=*&order=created_at.desc&limit=2000"),
    DB.select("projects", "select=*&order=created_at.desc&limit=2000"),
    DB.select("payments", "select=*&order=paid_at.desc,created_at.desc&limit=5000"),
    DB.select("expenses", "select=*&order=spent_at.desc,created_at.desc&limit=5000"),
    DB.select("invoices", "select=*&order=created_at.desc&limit=2000"),
    DB.select("menus", "select=id,created_at,slug,title,customer_name,phone,status,claims,claimed_at,decided_at,amount,paid_at,parent_id,amount_due,invoice_id&order=created_at.desc&limit=2000")
  ]);
  Object.assign(S, { orders, projects, payments, expenses, invoices, menus });
  await loadOffice();
}
/* مركز الموظفين: جداوله إضافية؛ إن لم تُنشأ بعد (404) يعمل باقي اللوحة كالمعتاد ويظهر إشعار في تبويباته فقط */
async function loadOffice() {
  try {
    const [employees, tasks, refs] = await Promise.all([
      DB.select("employees", "select=*&order=created_at.asc&limit=100"),
      DB.select("tasks", "select=*&order=created_at.desc&limit=5000"),
      DB.select("reference_files", "select=*&order=created_at.desc&limit=2000")
    ]);
    Object.assign(S, { employees, tasks, refs, office: { ready: true, error: "" } });
  } catch (e) {
    if (e && e.status === 401) throw e;
    if (e && e.status === 404) { Object.assign(S, { employees: [], tasks: [], refs: [], office: { ready: false, error: "" } }); return; }
    if (!S.office.ready) S.office = { ready: false, error: errText(e) };   // خطأ عابر بعد نجاح سابق: نُبقي البيانات الحالية
  }
}
const sig = () => JSON.stringify([S.orders, S.projects, S.payments, S.expenses, S.invoices, S.menus, S.employees, S.tasks, S.refs, S.office]);

function updateBadge() {
  const n = S.orders.filter((o) => o.status === "new").length;
  const b = $("#badge-orders");
  b.hidden = n === 0; b.textContent = n;
  document.title = (n ? `(${n}) ` : "") + "AG Studio — لوحة الإدارة";
  const t = S.menus.filter((m) => m.status === "pending").length, bt = $("#badge-transfers");
  bt.hidden = t === 0; bt.textContent = t;
  const bk = $("#badge-tasks");
  if (bk) { const k = window.AGX && S.office.ready ? AGX.reviewCount() : 0; bk.hidden = k === 0; bk.textContent = k; bk.title = "مهام بانتظار مراجعتك"; }
  document.title = (n + t ? `(${n + t}) ` : "") + "AG Studio — لوحة الإدارة";
}

/* ───────────────────────── 1) الطلبيات ───────────────────────── */
function renderOrders(root) {
  const cnt = (s) => S.orders.filter((o) => o.status === s).length;
  const list = S.orders.filter((o) => o.status === UI.filter);
  root.append(head("الطلبيات", btn("＋ طلب من واتساب", "sm", () => openOrderForm())));
  root.append(h("div", { class: "chips" }, [["new", "جديدة"], ["accepted", "مقبولة"], ["rejected", "مرفوضة"]].map(([k, t]) =>
    h("button", { type: "button", class: "chip-btn", "aria-pressed": UI.filter === k ? "true" : "false", onclick: () => { UI.filter = k; ANIM = false; renderCurrent(); } },
      t, h("b", { text: cnt(k) })))));
  if (!list.length) {
    root.append(empty(UI.filter === "new" ? "لا توجد طلبات جديدة الآن." : "لا شيء هنا."));
    return;
  }
  const names = { [todayStr()]: "اليوم" };
  const y = new Date(); y.setDate(y.getDate() - 1);
  names[`${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`] = "أمس";
  let i = 0, last = null, grid = null;
  list.forEach((o) => {
    const day = localDay(o.created_at);
    if (day !== last) {
      last = day;
      root.append(h("div", { class: "day", text: names[day] || fmtDate(day) }));
      grid = h("div", { class: "list" });
      root.append(grid);
    }
    grid.append(rv(orderCard(o), i++));
  });
}

function orderCard(o) {
  const proj = S.projects.find((p) => p.order_id === o.id);
  const greet = `مرحبًا ${o.name}، معك AG Studio بخصوص طلبك: ${o.service}.`;
  const buttons = [];
  if (o.status === "new") {
    buttons.push(btn("قبول", "ok sm", () => acceptOrder(o)), btn("رفض", "ghost-danger sm", () => rejectOrder(o)));
  } else if (o.status === "accepted" && proj) {
    buttons.push(btn("عرض المشروع", "plain sm", () => { UI.stage = proj.stage; location.hash = "#projects"; }));
  } else if (o.status === "rejected") {
    buttons.push(btn("استرجاع", "plain sm", () => setOrderStatus(o, "new")), btn("حذف", "ghost-danger sm", () => deleteOrder(o)));
  }
  const linked = window.AGX && AGX.orderTasks ? AGX.orderTasks(o, buttons) : null;
  buttons.push(h("a", { class: "btn plain sm", href: waHref(o.phone, greet), target: "_blank", rel: "noopener noreferrer", text: "واتساب" }));
  return h("article", { class: "card ocard" },
    h("div", { class: "row" }, h("h3", { text: o.name }), h("span", { class: "chip " + (o.source === "whatsapp" ? "wa" : ""), text: o.source === "whatsapp" ? "واتساب" : "الموقع" })),
    h("div", { class: "row" }, h("a", { class: "phone", href: "tel:" + waNumber(o.phone).replace(/^/, "+"), dir: "ltr", text: o.phone }), h("span", { class: "time", text: `${fmtTime(o.created_at)} · ${fmtDate(localDay(o.created_at))}` })),
    h("div", {}, h("span", { class: "chip navy", text: o.service })),
    o.details ? h("p", { class: "details", text: o.details }) : null,
    linked,
    h("div", { class: "btns" }, buttons));
}

async function setOrderStatus(o, status) {
  await act(async () => { Object.assign(o, await DB.update("orders", o.id, { status })); ANIM = false; updateBadge(); renderCurrent(); });
}
async function rejectOrder(o) {
  if (await confirmBox(`رفض طلب ${o.name}؟ يمكنك استرجاعه لاحقًا من تبويب "مرفوضة".`, "رفض", true)) setOrderStatus(o, "rejected");
}
async function deleteOrder(o) {
  if (!(await confirmBox(`حذف طلب ${o.name} نهائيًا؟`, "حذف", true))) return;
  await act(async () => { await DB.remove("orders", o.id); S.orders = S.orders.filter((x) => x.id !== o.id); ANIM = false; renderCurrent(); });
}
async function acceptOrder(o) {
  await act(async () => {
    const p = await DB.insert("projects", { order_id: o.id, client_name: o.name, client_phone: o.phone, title: o.service, notes: o.details || "", stage: 1, started_at: todayStr() });
    try { Object.assign(o, await DB.update("orders", o.id, { status: "accepted" })); }
    catch (e) { await DB.remove("projects", p.id); throw e; }
    S.projects.unshift(p);
    updateBadge();
    toast("تم القبول، انتقل الطلب إلى «تحت التنفيذ».");
    ANIM = false; renderCurrent();
    openProject(p, true);
  });
}

function openOrderForm() {
  const err = h("p", { class: "form-err", role: "alert" });
  const f = h("form", { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const name = clean(f.elements.name.value).slice(0, 80), phone = clean(f.elements.phone.value).slice(0, 25);
    const service = clean(f.elements.service.value).slice(0, 120), details = String(f.elements.details.value).trim().slice(0, 1000);
    if (!name || phone.length < 5 || !service) { err.textContent = "أدخل الاسم ورقمًا صحيحًا ونوع الخدمة."; return; }
    await act(async () => {
      S.orders.unshift(await DB.insert("orders", { name, phone, service, details, source: "whatsapp", status: "new" }));
      closeModal(); UI.filter = "new"; ANIM = false; updateBadge(); renderCurrent(); toast("أُضيف الطلب.");
    });
  } },
  field("اسم الزبون", h("input", { name: "name", required: true, maxlength: 80, autocomplete: "off" })),
  field("رقم الهاتف", h("input", { name: "phone", required: true, maxlength: 25, inputmode: "tel", dir: "ltr", autocomplete: "off" })),
  field("الخدمة المطلوبة", h("input", { name: "service", list: "svc", maxlength: 120, value: SERVICES[0] })),
  h("datalist", { id: "svc" }, SERVICES.map((s) => h("option", { value: s }))),
  field("ماذا يريد بالضبط؟", h("textarea", { name: "details", rows: 4, maxlength: 1000 })),
  err, h("div", { class: "form-actions" }, btn("إلغاء", "plain", closeModal), h("button", { class: "btn", type: "submit", text: "إضافة الطلب" })));
  openModal("طلب جديد من واتساب", f);
}

/* ───────────────────────── التحويلات (قوائم الزبائن المدفوعة بالتحويل المصرفي) ───────────────────────── */
const TF = [["pending", "بانتظار التأكيد"], ["paid", "موافق عليها"], ["rejected", "مرفوضة"], ["draft", "لم يحوّل بعد"]];

function renderTransfers(root) {
  const cnt = (s) => S.menus.filter((m) => m.status === s).length;
  const list = S.menus.filter((m) => m.status === UI.tf);
  root.append(head("التحويلات"));
  root.append(h("div", { class: "chips" }, TF.map(([k, t]) =>
    h("button", { type: "button", class: "chip-btn", "aria-pressed": UI.tf === k ? "true" : "false", onclick: () => { UI.tf = k; ANIM = false; renderCurrent(); } },
      t, h("b", { text: cnt(k) })))));
  if (!list.length) { root.append(empty(UI.tf === "pending" ? "لا توجد حوالات تنتظر التأكيد الآن." : "لا شيء هنا.")); return; }
  const grid = h("div", { class: "list" });
  list.forEach((m, i) => grid.append(rv(transferCard(m), i)));
  root.append(grid);
}

function transferCard(m) {
  const cfg = window.AG_CONFIG || {};
  const repeat = m.claims >= 2 && m.status !== "paid";
  const buttons = [];
  if (m.status === "pending") buttons.push(btn("موافق", "ok sm", () => approveTransfer(m)), btn("رفض", "ghost-danger sm", () => rejectTransfer(m)));
  if (m.status === "rejected") buttons.push(btn("موافق (وصلت لاحقًا)", "ok sm", () => approveTransfer(m)));
  buttons.push(btn("معاينة القائمة", "plain sm", () => previewMenu(m)));
  if (m.status === "paid") buttons.push(h("a", { class: "btn plain sm", href: "/m/" + m.slug, target: "_blank", rel: "noopener noreferrer", text: "فتح الرابط" }));
  const greet = `مرحبًا ${m.customer_name || ""}، معك AG Studio بخصوص قائمة «${m.title}».`;
  buttons.push(h("a", { class: "btn plain sm", href: waHref(m.phone, greet), target: "_blank", rel: "noopener noreferrer", text: "واتساب" }));
  if (m.status !== "paid") buttons.push(btn("حذف", "ghost-danger sm", () => deleteMenu(m)));
  return h("article", { class: "card ocard" },
    h("div", { class: "row" }, h("h3", { text: m.title }),
      repeat ? h("span", { class: "chip hot", text: "تواصل معه" }) : null),
    h("div", { class: "row" }, h("span", { text: m.customer_name || "—" }),
      h("a", { class: "phone", href: "tel:+" + waNumber(m.phone), dir: "ltr", text: m.phone || "—" })),
    h("div", {}, h("span", { class: "chip navy", text: `${m.amount_due != null ? num(m.amount_due) : cfg.MENU_PRICE || ""} ${cfg.MENU_CURRENCY || ""}` }),
      h("span", { class: "chip " + (m.parent_id ? "warn" : ""), text: m.parent_id ? "إضافة أصناف إلى «" + ((S.menus.find((x) => x.id === m.parent_id) || {}).title || "قائمة سابقة") + "»" : "قائمة جديدة" }),
      m.claims ? h("span", { class: "chip", text: `المحاولة ${m.claims}` }) : null,
      h("span", { class: "time", text: ` ${fmtTime(m.claimed_at || m.created_at)} · ${fmtDate(localDay(m.claimed_at || m.created_at))}` })),
    repeat ? h("p", { class: "details", text: "كرّر الضغط بعد الرفض — اتصل به وتفاهم معه." }) : null,
    h("div", { class: "btns" }, buttons));
}

async function setMenuStatus(m, patch, msg) {
  await act(async () => {
    Object.assign(m, await DB.update("menus", m.id, { ...patch, decided_at: new Date().toISOString() }));
    delete m.data;
    updateBadge(); ANIM = false; renderCurrent(); if (msg) toast(msg);
  });
}
async function approveTransfer(m) {
  const AM = window.AGMenu, cfg = window.AG_CONFIG || {};
  const loaded = await act(async () => {
    const [f] = await DB.select("menus", `select=data,theme,logo,title,lang,currency&id=eq.${m.id}`);
    const pf = m.parent_id ? (await DB.select("menus", `select=data&id=eq.${m.parent_id}`))[0] : null;
    return { f, pf };
  });
  if (!loaded || !loaded.f) return;
  const full = loaded.f, parentFull = loaded.pf;
  const parent = m.parent_id ? S.menus.find((x) => x.id === m.parent_id) : null;
  if (m.parent_id && (!parent || !parentFull)) { toast("القائمة الأصلية غير موجودة.", true); return; }
  /* نحسب السعر بأنفسنا ولا نثق بالمبلغ الذي أرسله المتصفح */
  const amount = Math.max(0, AM.price(full.data) - (parentFull ? AM.price(parentFull.data) : 0));
  const claimed = m.amount_due != null ? num(m.amount_due) : null;
  const warn = claimed != null && Math.abs(claimed - amount) > 0.01 ? `\n\nتنبيه: المبلغ الذي ظهر للزبون ${claimed} يختلف عن المحسوب ${amount}. سيُصدر على المحسوب.` : "";
  const msg = `هل وصلت حوالة «${m.title}» بمبلغ ${amount} ${cfg.MENU_CURRENCY || ""} إلى حسابك فعلًا؟ ` + (parent ? "ستُضاف الأصناف إلى قائمته المنشورة." : "ستُنشر القائمة للعامة.") + " وستُصدر له فاتورة بختمنا." + warn;
  if (!(await confirmBox(msg, "نعم، موافق"))) return;
  await act(async () => {
    const now = new Date().toISOString(), today = todayStr();
    const lines = parentFull
      ? [{ label: "إضافة أصناف إلى قائمة «" + parent.title + "»", amount }]
      : AM.priceLines(full.data);
    const inv = await DB.insert("invoices", { kind: "client", data: {
      issued_on: today,
      client: { name: m.customer_name, phone: m.phone },
      project: { title: m.title, currency: "LYD" },
      totals: { price: amount, paid: amount, remaining: 0, currency: "LYD" },
      stamp: "paid",
      menu: { kind: parent ? "addon" : "new", title: m.title, slug: parent ? parent.slug : m.slug, lines }
    } });
    S.invoices.unshift(inv);
    if (m.parent_id) await DB.update("menus", m.parent_id, { data: full.data, theme: full.theme, logo: full.logo, lang: full.lang, currency: full.currency });
    Object.assign(m, await DB.update("menus", m.id, { status: "paid", paid_at: now, decided_at: now, amount, pay_currency: "LYD", invoice_id: inv.id }));
    delete m.data;
    updateBadge(); ANIM = false; renderCurrent();
    toast(parent ? "تمت إضافة الأصناف وصدرت الفاتورة." : "تم التفعيل، القائمة منشورة وصدرت الفاتورة.");
  });
}
async function rejectTransfer(m) {
  if (await confirmBox(`رفض حوالة «${m.title}»؟ سيرى الزبون أنها لم تصل ويمكنه المحاولة مرة أخرى.`, "رفض", true))
    await setMenuStatus(m, { status: "rejected" }, "تم الرفض.");
}
async function deleteMenu(m) {
  if (!(await confirmBox(`حذف «${m.title}» وبيانات ${m.customer_name || "الزبون"} نهائيًا؟`, "حذف", true))) return;
  await act(async () => { await DB.remove("menus", m.id); S.menus = S.menus.filter((x) => x.id !== m.id); updateBadge(); ANIM = false; renderCurrent(); });
}
async function previewMenu(m) {
  await act(async () => {
    const [row] = await DB.select("menus", `select=title,lang,currency,data,theme,logo&id=eq.${m.id}`);
    const box = h("article", { class: "mk-card" });
    window.AGMenu.render(box, row);
    openModal("معاينة القائمة", box, true);
  });
}

/* ───────────────────────── 2) تحت التنفيذ ───────────────────────── */
function renderProjects(root) {
  root.append(head("الطلبيات التي تحت التنفيذ", btn("＋ مشروع جديد", "sm", () => openProject(null))));
  const by = (s) => S.projects.filter((p) => p.stage === s);
  root.append(h("div", { class: "chips stage-tabs" }, STAGES.map((t, i) =>
    h("button", { type: "button", class: "chip-btn", "aria-pressed": UI.stage === i + 1 ? "true" : "false", onclick: () => { UI.stage = i + 1; ANIM = false; renderCurrent(); } }, t, h("b", { text: by(i + 1).length })))));
  const board = h("div", { class: "board" });
  STAGES.forEach((t, i) => {
    const items = by(i + 1);
    const col = h("section", { class: "col" + (UI.stage === i + 1 ? " active" : "") },
      h("header", {}, h("span", { text: `${i + 1}. ${t}` }), h("span", { class: "count", text: items.length })),
      items.length ? items.map((p, k) => rv(projectCard(p), k + i)) : h("div", { class: "col-empty", text: "لا توجد مشاريع" }));
    board.append(col);
  });
  root.append(board);
}

function projectCard(p) {
  const paid = paidOf(p.id), rem = remOf(p);
  const pct = p.price ? Math.min(100, Math.round((paid / num(p.price)) * 100)) : 0;
  const bar = h("div", { class: "bar" + (p.price && rem === 0 ? " full" : "") }, h("i"));
  bar.firstChild.style.setProperty("--p", pct);
  const days = daysBetween(p.started_at, p.delivered_at || todayStr());
  const card = h("article", { class: "card pcard", tabindex: "0", onclick: () => openProject(p), onkeydown: (e) => { if (e.key === "Enter") openProject(p); } },
    h("h4", { text: p.title }),
    h("div", { class: "sub" }, h("span", { text: p.client_name }), h("span", { dir: "ltr", text: p.client_phone }), h("span", { text: `${days} يوم` })),
    p.price == null ? h("div", { class: "money" }, h("span", { class: "chip warn", text: "السعر غير محدد" })) :
      h("div", { class: "money" }, h("span", {}, "السعر: ", money(p.price, p.currency)), h("span", {}, rem === 0 ? h("span", { class: "chip good", text: "خالص" }) : ["المتبقي: ", money(rem, p.currency)])),
    p.price != null ? bar : null,
    h("div", { class: "nav" },
      p.stage > 1 ? btn("السابقة", "plain", (e) => { e.stopPropagation(); moveStage(p, p.stage - 1); }) : null,
      p.stage < 4 ? btn(`التالية: ${STAGES[p.stage]}`, "", (e) => { e.stopPropagation(); moveStage(p, p.stage + 1); }) : null));
  return card;
}

async function moveStage(p, to) {
  await act(async () => {
    Object.assign(p, await DB.update("projects", p.id, { stage: to, delivered_at: to === 4 ? (p.delivered_at || todayStr()) : null }));
    UI.stage = to; ANIM = false; renderCurrent();
    const rem = remOf(p);
    if (to === 4 && rem > 0) toast(`تنبيه: تم التسليم ومتبقٍ على الزبون ${moneyT(rem, p.currency)}`, true);
    else toast(`نُقل إلى: ${STAGES[to - 1]}`);
  });
}

function openProject(p, fromAccept) {
  const isNew = !p;
  const v = p || { title: "", client_name: "", client_phone: "", price: null, currency: "LYD", stage: 1, notes: "", started_at: todayStr(), delivered_at: null };
  const err = h("p", { class: "form-err", role: "alert" });
  const f = h("form", { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const title = clean(f.elements.title.value).slice(0, 160), client_name = clean(f.elements.client.value).slice(0, 80);
    const client_phone = clean(f.elements.phone.value).slice(0, 25), notes = String(f.elements.notes.value).trim().slice(0, 2000);
    const raw = digits(f.elements.price.value).replace(",", ".").trim();
    const price = raw === "" ? null : Number(raw);
    if (!title || !client_name) { err.textContent = "أدخل اسم المشروع واسم الزبون."; return; }
    if (price != null && (!Number.isFinite(price) || price < 0)) { err.textContent = "السعر غير صحيح."; return; }
    const row = { title, client_name, client_phone, price, notes, currency: f.elements.currency.value, started_at: f.elements.started.value || todayStr() };
    await act(async () => {
      if (isNew) S.projects.unshift(await DB.insert("projects", { ...row, stage: 1 }));
      else Object.assign(p, await DB.update("projects", p.id, row));
      closeModal(); ANIM = false; renderCurrent(); toast("تم الحفظ.");
    });
  } },
  fromAccept ? h("p", { class: "hint", text: "حدّد سعر المشروع الآن ليظهر المتبقي على الزبون." }) : null,
  field("اسم المشروع", h("input", { name: "title", required: true, maxlength: 160, value: v.title })),
  h("div", { class: "two" },
    field("اسم الزبون", h("input", { name: "client", required: true, maxlength: 80, value: v.client_name })),
    field("رقم الزبون", h("input", { name: "phone", maxlength: 25, inputmode: "tel", dir: "ltr", value: v.client_phone }))),
  h("div", { class: "two" },
    field("السعر المتفق عليه", h("input", { name: "price", inputmode: "decimal", dir: "ltr", value: v.price == null ? "" : v.price })),
    field("العملة", sel("currency", [["LYD", "دينار ليبي (د.ل)"], ["USD", "دولار ($)"]], v.currency))),
  field("تاريخ البدء", h("input", { name: "started", type: "date", value: v.started_at })),
  field("ملاحظات (طلب الزبون بالتفصيل)", h("textarea", { name: "notes", rows: 4, maxlength: 2000, text: v.notes })),
  err,
  h("div", { class: "form-actions" },
    !isNew ? btn("حذف", "ghost-danger sm", () => deleteProject(p)) : null,
    !isNew ? btn("＋ دفعة", "plain sm", () => openPayment(p.id)) : null,
    !isNew ? btn("فاتورة", "plain sm", () => openInvoiceForm(p.id)) : null,
    btn("إلغاء", "plain sm", closeModal),
    h("button", { class: "btn sm", type: "submit", text: "حفظ" })));
  openModal(isNew ? "مشروع جديد" : "تفاصيل المشروع", f);
}

async function deleteProject(p) {
  const n = paysOf(p.id).length;
  if (!(await confirmBox(`حذف مشروع «${p.title}» نهائيًا؟${n ? ` سيُحذف معه ${n} وصل قبض.` : ""}`, "حذف", true))) return;
  await act(async () => {
    await DB.remove("projects", p.id);
    S.projects = S.projects.filter((x) => x.id !== p.id);
    S.payments = S.payments.filter((x) => x.project_id !== p.id);
    closeModal(); ANIM = false; renderCurrent(); toast("تم الحذف.");
  });
}

/* ───────────────────────── 3) وصلات القبض ───────────────────────── */
function renderReceipts(root) {
  root.append(head("وصلات القبض", btn("＋ دفعة جديدة", "sm", () => openPayment())));
  const cur = [...new Set(S.projects.map((p) => p.currency))];
  if (!cur.length) cur.push("LYD");
  const kp = h("div", { class: "kpis" });
  cur.forEach((c, i) => {
    const ps = S.projects.filter((p) => p.currency === c);
    const got = ps.reduce((a, p) => a + paidOf(p.id), 0);
    const left = ps.reduce((a, p) => a + (remOf(p) || 0), 0);
    kp.append(rv(h("div", { class: "card kpi" }, h("small", { text: `إجمالي المقبوض (${CURS[c]})` }), h("strong", {}, money(got, c))), i * 2),
              rv(h("div", { class: "card kpi" }, h("small", { text: `المتبقي عند الزبائن (${CURS[c]})` }), h("strong", {}, money(left, c))), i * 2 + 1));
  });
  root.append(kp);
  const q = h("input", { class: "search", type: "search", placeholder: "بحث باسم الزبون أو المشروع…", value: UI.search, "aria-label": "بحث",
    oninput: (e) => { UI.search = e.target.value; clearTimeout(q.t); q.t = setTimeout(() => { ANIM = false; renderCurrent(); const n = $("#view-receipts .search"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); } });
  root.append(h("div", { class: "chips" }, q));
  const term = UI.search.trim().toLowerCase();
  const list = S.projects
    .filter((p) => p.price != null || paysOf(p.id).length)
    .filter((p) => !term || `${p.client_name} ${p.title}`.toLowerCase().includes(term))
    .sort((a, b) => ((remOf(b) || 0) > 0) - ((remOf(a) || 0) > 0));
  if (!list.length) { root.append(empty("لا توجد مشاريع بعد. حدّد سعر مشروع من «تحت التنفيذ» لتبدأ تسجيل الدفعات.")); return; }
  list.forEach((p, i) => root.append(rv(receiptCard(p), i)));
}

function receiptCard(p) {
  const pays = paysOf(p.id).sort((a, b) => (a.paid_at < b.paid_at ? -1 : a.paid_at > b.paid_at ? 1 : a.receipt_no - b.receipt_no));
  const paid = paidOf(p.id), rem = remOf(p);
  const pct = p.price ? Math.min(100, Math.round((paid / num(p.price)) * 100)) : 0;
  const bar = h("div", { class: "bar" + (p.price && rem === 0 ? " full" : "") }, h("i"));
  bar.firstChild.style.setProperty("--p", pct);
  const phases = PHASES.map((t, i) => {
    const sum = pays.filter((x) => x.phase === i + 1).reduce((a, x) => a + num(x.amount), 0);
    return h("div", { class: "phase" + (sum ? " done" : "") }, `${i + 1}. ${t}`, h("b", {}, sum ? money(sum, p.currency) : "لم يُدفع"));
  });
  const table = pays.length ? h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" },
    h("thead", {}, h("tr", {}, ["وصل", "المرحلة", "المبلغ", "الطريقة", "التاريخ", "ملاحظة", ""].map((t) => h("th", { text: t })))),
    h("tbody", {}, pays.map((x) => h("tr", {},
      h("td", { dir: "ltr", text: "R-" + String(x.receipt_no).padStart(4, "0") }),
      h("td", { text: PHASES[x.phase - 1] }),
      h("td", { class: "amt" }, money(x.amount, p.currency)),
      h("td", {}, h("span", { class: "chip " + (x.method === "cash" ? "good" : ""), text: METHODS[x.method] })),
      h("td", { text: fmtDate(x.paid_at) }),
      h("td", { text: x.note || "—" }),
      h("td", { class: "act" },
        h("button", { class: "link", type: "button", onclick: () => openReceiptSheet(x, p), text: "طباعة" }),
        h("button", { class: "link bad", type: "button", onclick: () => deletePayment(x), text: "حذف" }))))))) : h("p", { class: "muted", text: "لا توجد دفعات بعد." });
  return h("article", { class: "card rproj" },
    h("header", {},
      h("div", {}, h("h3", { text: p.title }), h("span", { class: "muted", text: `${p.client_name} · ${STAGES[p.stage - 1]}` })),
      btn("＋ دفعة", "sm", () => openPayment(p.id))),
    h("div", { class: "totals" },
      h("span", {}, "السعر: ", h("b", {}, p.price == null ? "غير محدد" : money(p.price, p.currency))),
      h("span", {}, "المدفوع: ", h("b", {}, money(paid, p.currency))),
      h("span", {}, "المتبقي: ", h("b", {}, rem == null ? "—" : rem === 0 ? "خالص ✓" : money(rem, p.currency)))),
    p.price != null ? bar : null,
    h("div", { class: "phases" }, phases),
    table);
}

function openPayment(projectId, phaseHint) {
  if (!S.projects.length) { toast("أضف مشروعًا أولًا.", true); return; }
  const pid = projectId || S.projects[0].id;
  const nextPhase = (id) => [1, 2, 3].find((n) => !paysOf(id).some((x) => x.phase === n)) || 3;
  const err = h("p", { class: "form-err", role: "alert" });
  const hint = h("small", { class: "hint" });
  const f = h("form", { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const project = projOf(f.elements.project.value);
    const amount = Number(digits(f.elements.amount.value).replace(",", ".").trim());
    if (!project || !Number.isFinite(amount) || amount <= 0) { err.textContent = "أدخل مبلغًا صحيحًا أكبر من صفر."; return; }
    const rem = remOf(project);
    if (rem != null && amount > rem + 0.001 && !(await confirmBox(`المبلغ ${moneyT(amount, project.currency)} أكبر من المتبقي ${moneyT(rem, project.currency)}. متابعة؟`, "متابعة"))) return;
    await act(async () => {
      const row = await DB.insert("payments", { project_id: project.id, phase: Number(f.elements.phase.value), amount, method: f.elements.method.value, paid_at: f.elements.date.value || todayStr(), note: clean(f.elements.note.value).slice(0, 300) });
      S.payments.unshift(row);
      closeModal(); ANIM = false; renderCurrent(); toast("تم تسجيل الدفعة.");
      openReceiptSheet(row, project);
    });
  } },
  field("المشروع / الزبون", sel("project", projOpts(), pid)),
  h("div", { class: "two" },
    field("مرحلة الدفع", sel("phase", PHASES.map((t, i) => [i + 1, `${i + 1}. ${t}`]), phaseHint || nextPhase(pid))),
    field("طريقة الدفع", sel("method", [["cash", "كاش"], ["transfer", "حوالة"]], "cash"))),
  h("div", { class: "two" },
    field("المبلغ", h("input", { name: "amount", inputmode: "decimal", dir: "ltr", required: true })),
    field("التاريخ", h("input", { name: "date", type: "date", value: todayStr() }))),
  hint,
  field("ملاحظة (اختياري)", h("input", { name: "note", maxlength: 300, placeholder: "مثال: رقم الحوالة أو اسم المصرف" })),
  err, h("div", { class: "form-actions" }, btn("إلغاء", "plain", closeModal), h("button", { class: "btn", type: "submit", text: "تسجيل الدفعة" })));
  const upd = () => {
    const p = projOf(f.elements.project.value);
    if (!p) return;
    const rem = remOf(p);
    hint.textContent = p.price == null ? "تنبيه: لم يُحدَّد سعر لهذا المشروع بعد." : `السعر ${moneyT(p.price, p.currency)} · المدفوع ${moneyT(paidOf(p.id), p.currency)} · المتبقي ${moneyT(rem, p.currency)}`;
  };
  f.elements.project.addEventListener("change", () => { f.elements.phase.value = nextPhase(f.elements.project.value); upd(); });
  upd();
  openModal("دفعة جديدة (وصل قبض)", f);
}

async function deletePayment(x) {
  if (!(await confirmBox("حذف هذا الوصل نهائيًا؟ سيتغيّر المتبقي على الزبون.", "حذف", true))) return;
  await act(async () => { await DB.remove("payments", x.id); S.payments = S.payments.filter((y) => y.id !== x.id); ANIM = false; renderCurrent(); toast("تم الحذف."); });
}

/* ───────────────────────── 4) الفواتير ───────────────────────── */
function renderInvoices(root) {
  root.append(head("الفواتير", btn("＋ فاتورة جديدة", "sm", () => openInvoiceForm())));
  if (!S.invoices.length) { root.append(empty("لم تُصدر أي فاتورة بعد.")); return; }
  const rows = S.invoices.map((inv) => {
    const d = inv.data || {};
    return h("tr", {},
      h("td", { dir: "ltr", class: "amt", text: inv.number }),
      h("td", {}, h("span", { class: "chip " + (inv.kind === "client" ? "" : "warn"), text: inv.kind === "client" ? "فاتورة زبون" : "داخلية (إدارة)" })),
      h("td", { text: d.client ? d.client.name : "—" }),
      h("td", { text: d.project ? d.project.title : "—" }),
      h("td", { class: "amt" }, d.totals ? money(d.totals.paid, d.totals.currency) : "—"),
      h("td", { text: fmtDate(localDay(inv.created_at)) }),
      h("td", { class: "act" },
        h("button", { class: "link", type: "button", onclick: () => openInvoice(inv), text: "عرض / طباعة" }),
        h("button", { class: "link bad", type: "button", onclick: () => deleteInvoice(inv), text: "حذف" })));
  });
  root.append(rv(h("div", { class: "card" }, h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" },
    h("thead", {}, h("tr", {}, ["الرقم", "النوع", "الزبون", "المشروع", "المدفوع", "التاريخ", ""].map((t) => h("th", { text: t })))),
    h("tbody", {}, rows)))), 0));
}

function buildSnapshot(p) {
  const pays = paysOf(p.id).sort((a, b) => (a.paid_at < b.paid_at ? -1 : a.paid_at > b.paid_at ? 1 : a.receipt_no - b.receipt_no));
  const paid = pays.reduce((a, x) => a + num(x.amount), 0);
  const price = p.price == null ? null : num(p.price);
  const remaining = price == null ? null : Math.max(0, price - paid);
  const stamp = paid > 0 && price != null && remaining <= 0 ? "paid" : paid > 0 ? "deposit" : "none";
  const end = p.delivered_at || todayStr();
  return {
    issued_on: todayStr(),
    client: { name: p.client_name, phone: p.client_phone },
    project: { title: p.title, currency: p.currency, started_at: p.started_at, delivered_at: p.delivered_at, stage: p.stage },
    payments: pays.map((x) => ({ receipt_no: x.receipt_no, phase: x.phase, amount: num(x.amount), method: x.method, paid_at: x.paid_at, note: x.note })),
    expenses: S.expenses.filter((x) => x.project_id === p.id).map((x) => ({ title: x.title, amount: num(x.amount), currency: x.currency, spent_at: x.spent_at })),
    totals: { price, paid, remaining, currency: p.currency },
    days: daysBetween(p.started_at, end),
    stamp
  };
}

function openInvoiceForm(projectId) {
  if (!S.projects.length) { toast("أضف مشروعًا أولًا.", true); return; }
  const f = h("form", { onsubmit: async (e) => {
    e.preventDefault();
    const p = projOf(f.elements.project.value);
    if (!p) return;
    await act(async () => {
      const inv = await DB.insert("invoices", { kind: f.elements.kind.value, project_id: p.id, data: buildSnapshot(p) });
      S.invoices.unshift(inv);
      closeModal(); ANIM = false; renderCurrent(); toast("صدرت الفاتورة " + inv.number);
      openInvoice(inv);
    });
  } },
  field("المشروع / الزبون", sel("project", projOpts(), projectId || S.projects[0].id)),
  field("نوع الفاتورة", sel("kind", [["client", "فاتورة الزبون (بالختم و QR)"], ["internal", "فاتورة داخلية خاصة بالإدارة (مفصّلة)"]], "client")),
  h("p", { class: "hint", text: "تُحفظ الفاتورة كما هي لحظة الإصدار، ولا تتغير إن عدّلت الدفعات لاحقًا." }),
  h("div", { class: "form-actions" }, btn("إلغاء", "plain", closeModal), h("button", { class: "btn", type: "submit", text: "إصدار الفاتورة" })));
  openModal("فاتورة جديدة", f);
}

async function deleteInvoice(inv) {
  if (!(await confirmBox(`حذف الفاتورة ${inv.number} نهائيًا؟`, "حذف", true))) return;
  await act(async () => { await DB.remove("invoices", inv.id); S.invoices = S.invoices.filter((x) => x.id !== inv.id); ANIM = false; renderCurrent(); toast("تم الحذف."); });
}

const siteUrl = () => {
  const c = (window.AG_CONFIG && window.AG_CONFIG.SITE_URL) || "";
  if (c) return c;
  return /^https?:$/.test(location.protocol) ? location.origin + "/" : "";
};
function qrImg() {
  const url = siteUrl();
  if (!url || typeof qrcode !== "function") return null;
  const q = qrcode(0, "M"); q.addData(url); q.make();
  return h("img", { src: q.createDataURL(6, 2), alt: "QR", width: 112, height: 112 });
}

function stampEl(kind, big, rot, dateStr) {
  const w = h("div", { class: `stamp ${big ? "lg " : ""}${rot || ""}` }, h("img", { src: `assets/stamp-${kind}.png?v=9`, alt: "" }));
  if (kind === "original") {
    const d = parseD(dateStr);
    const mon = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][d.getMonth()];
    w.append(h("div", { class: "sdate" },
      h("span", { class: "en", text: `DATE: ${pad(d.getDate())} / ${mon} / ${d.getFullYear()}` }),
      h("span", { class: "ar" }, "التاريخ: ", h("bdi", { dir: "ltr", text: `${pad(d.getDate())} / ${pad(d.getMonth() + 1)} / ${d.getFullYear()}` }))));
  }
  return w;
}

function sheetHead(title, no, date) {
  return h("div", { class: "sh-head" },
    h("div", { class: "sh-brand" }, h("img", { src: "assets/mark.png?v=9", alt: "" }),
      h("div", {}, h("b", { text: "AG Studio" }), h("span", { text: "Elgumati Studio" }),
        h("div", { dir: "ltr", text: "0925092782 · agelgumatistudio2026@gmail.com" }))),
    h("div", { class: "sh-meta" }, h("h2", { text: title }), no ? h("div", {}, "رقم: ", h("span", { class: "no", text: no })) : null, h("div", { text: "التاريخ: " + fmtDate(date) })));
}
const mny = (v, c) => moneyT(v, c);

function sheetClient(inv) {
  const d = inv.data, c = d.totals.currency;
  const rows = d.payments.length ? d.payments.map((x) => h("tr", {},
    h("td", { class: "n", dir: "ltr", text: "R-" + String(x.receipt_no).padStart(4, "0") }),
    h("td", { text: PHASES[x.phase - 1] }), h("td", { text: METHODS[x.method] }), h("td", { text: fmtDate(x.paid_at) }),
    h("td", { class: "n" }, h("bdi", { dir: "ltr", text: mny(x.amount, c) })))) : [h("tr", {}, h("td", { colspan: 5, text: "لا توجد دفعات مسجلة." }))];
  const rem = d.totals.remaining;
  const stamps = [];
  if (d.stamp === "deposit") stamps.push(stampEl("deposit", true, "r1"));
  if (d.stamp === "paid") stamps.push(stampEl("paid", false, "r1"), stampEl("original", true, "r2", d.issued_on));
  const q = qrImg();
  return h("div", { class: "sheet" },
    sheetHead("فاتورة", inv.number, d.issued_on),
    h("div", { class: "sh-cols" },
      h("div", { class: "sh-box" }, h("h4", { text: "بيانات الزبون" }), h("p", { text: d.client.name }), h("small", { dir: "ltr", text: d.client.phone || "" })),
      h("div", { class: "sh-box" }, h("h4", { text: "المشروع" }), h("p", { text: d.project.title }), h("small", { text: `مدة العمل: ${d.days} يوم` }))),
    h("table", { class: "sh-table" }, h("thead", {}, h("tr", {}, ["رقم الوصل", "المرحلة", "الطريقة", "التاريخ", "المبلغ"].map((t) => h("th", { text: t })))), h("tbody", {}, rows)),
    h("div", { class: "sh-sumrow" },
    h("div", { class: "sh-sum" },
      d.totals.price != null ? h("div", {}, h("span", { text: "قيمة المشروع" }), h("bdi", { dir: "ltr", text: mny(d.totals.price, c) })) : null,
      h("div", {}, h("span", { text: "إجمالي المدفوع" }), h("bdi", { dir: "ltr", text: mny(d.totals.paid, c) })),
      rem == null ? null : h("div", { class: rem > 0 ? "neg" : "ok" }, h("span", { text: rem > 0 ? "المتبقي" : "الحالة" }), rem > 0 ? h("bdi", { dir: "ltr", text: mny(rem, c) }) : h("span", { text: "خالص كامل" }))),
      h("div", { class: "sh-stamps" }, stamps)),
    h("div", { class: "sh-foot" },
      h("div", { class: "sh-qr" }, q,
        h("ul", {}, h("li", {}, h("b", { text: "موقعنا: " }), h("span", { text: siteUrl().replace(/^https?:\/\//, "").replace(/\/$/, "") || "—" })),
          h("li", {}, h("b", { text: "تيك توك: " }), h("span", { text: "@ag.studio72" })),
          h("li", {}, h("b", { text: "إنستغرام: " }), h("span", { text: "@ag_studio.2027" })),
          h("li", {}, h("b", { text: "هاتف / واتساب: " }), h("span", { text: "0925092782" }))))),
    h("div", { class: "sh-thanks", text: "شكرًا لثقتكم بـ AG Studio — نكون معكم إلى آخر نقطة." }));
}

function sheetInternal(inv) {
  const d = inv.data, c = d.totals.currency;
  const rows = d.payments.length ? d.payments.map((x) => h("tr", {},
    h("td", { class: "n", dir: "ltr", text: "R-" + String(x.receipt_no).padStart(4, "0") }),
    h("td", { text: PHASES[x.phase - 1] }), h("td", { text: METHODS[x.method] }), h("td", { text: fmtDate(x.paid_at) }),
    h("td", { text: x.note || "—" }), h("td", { class: "n" }, h("bdi", { dir: "ltr", text: mny(x.amount, c) })))) : [h("tr", {}, h("td", { colspan: 6, text: "لا توجد دفعات مسجلة." }))];
  const exp = d.expenses || [];
  const expSame = exp.filter((x) => x.currency === c).reduce((a, x) => a + x.amount, 0);
  const net = d.totals.paid - expSame;
  const rem = d.totals.remaining;
  const period = `${fmtDate(d.project.started_at)} ← ${d.project.delivered_at ? fmtDate(d.project.delivered_at) : "لم يُسلَّم بعد"}`;
  return h("div", { class: "sheet" },
    sheetHead("فاتورة داخلية", inv.number, d.issued_on),
    h("div", { class: "big-note", text: "نسخة خاصة بإدارة AG Studio — ليست للتسليم للزبون." }),
    h("div", { class: "sh-cols" },
      h("div", { class: "sh-box" }, h("h4", { text: "الزبون" }), h("p", { text: d.client.name }), h("small", { dir: "ltr", text: d.client.phone || "" })),
      h("div", { class: "sh-box" }, h("h4", { text: "المشروع" }), h("p", { text: d.project.title }), h("small", { text: `${STAGES[d.project.stage - 1]} · مدة العمل ${d.days} يوم (${period})` }))),
    h("table", { class: "sh-table" }, h("thead", {}, h("tr", {}, ["رقم الوصل", "المرحلة", "الطريقة", "التاريخ", "ملاحظة", "المبلغ"].map((t) => h("th", { text: t })))), h("tbody", {}, rows)),
    exp.length ? h("table", { class: "sh-table" }, h("thead", {}, h("tr", {}, ["مصروف على المشروع", "التاريخ", "المبلغ"].map((t) => h("th", { text: t })))),
      h("tbody", {}, exp.map((x) => h("tr", {}, h("td", { text: x.title }), h("td", { text: fmtDate(x.spent_at) }), h("td", { class: "n" }, h("bdi", { dir: "ltr", text: mny(x.amount, x.currency) })))))) : null,
    h("div", { class: "sh-sum" },
      d.totals.price != null ? h("div", {}, h("span", { text: "قيمة المشروع" }), h("bdi", { dir: "ltr", text: mny(d.totals.price, c) })) : null,
      h("div", {}, h("span", { text: "إجمالي المدفوع" }), h("bdi", { dir: "ltr", text: mny(d.totals.paid, c) })),
      rem == null ? null : h("div", { class: rem > 0 ? "neg" : "ok" }, h("span", { text: "المتبقي على الزبون" }), h("bdi", { dir: "ltr", text: rem > 0 ? mny(rem, c) : "خالص" })),
      h("div", {}, h("span", { text: "مصروفات المشروع" }), h("bdi", { dir: "ltr", text: mny(expSame, c) })),
      h("div", {}, h("span", { text: net >= 0 ? "صافي الربح (من المدفوع)" : "الخسارة" }), h("bdi", { dir: "ltr", text: mny(Math.abs(net), c) }))),
    h("div", { class: "sh-thanks", text: "AG Studio — Elgumati Studio" }));
}

function sheetReceipt(x, p) {
  const c = p.currency, paidTo = paysOf(p.id).filter((y) => y.paid_at < x.paid_at || (y.paid_at === x.paid_at && y.receipt_no <= x.receipt_no)).reduce((a, y) => a + num(y.amount), 0);
  const left = p.price == null ? null : Math.max(0, num(p.price) - paidTo);
  const no = "R-" + String(x.receipt_no).padStart(4, "0");
  return h("div", { class: "sheet" },
    sheetHead("وصل قبض", no, x.paid_at),
    h("div", { class: "sh-cols" },
      h("div", { class: "sh-box" }, h("h4", { text: "استلمنا من" }), h("p", { text: p.client_name }), h("small", { dir: "ltr", text: p.client_phone || "" })),
      h("div", { class: "sh-box" }, h("h4", { text: "عن مشروع" }), h("p", { text: p.title }), h("small", { text: PHASES[x.phase - 1] }))),
    h("div", { class: "sh-sum" },
      h("div", {}, h("span", { text: "طريقة الدفع" }), h("span", { text: METHODS[x.method] })),
      x.note ? h("div", {}, h("span", { text: "ملاحظة" }), h("span", { text: x.note })) : null,
      left == null ? null : h("div", { class: left > 0 ? "neg" : "ok" }, h("span", { text: "المتبقي بعد هذه الدفعة" }), h("bdi", { dir: "ltr", text: left > 0 ? mny(left, c) : "خالص" })),
      h("div", {}, h("span", { text: "المبلغ المستلم" }), h("bdi", { dir: "ltr", text: mny(x.amount, c) }))),
    h("div", { class: "sh-thanks", text: "شكرًا لثقتكم بـ AG Studio" }));
}

function showSheet(title, sheet) {
  const scroll = h("div", { class: "sheet-scroll" }, sheet);
  openModal(title, [scroll, h("div", { class: "form-actions sticky" }, btn("إغلاق", "plain", closeModal), btn("طباعة / حفظ PDF", "", () => printSheet(sheet)))], true);
  requestAnimationFrame(() => {
    const avail = scroll.clientWidth - 16;
    if (avail > 0 && avail < 794) sheet.style.setProperty("zoom", String(avail / 794));
  });
}
const openInvoice = (inv) => showSheet(`${inv.kind === "client" ? "فاتورة" : "فاتورة داخلية"} ${inv.number}`,
  inv.data && inv.data.menu ? window.AGInvoice.build(inv) : inv.kind === "client" ? sheetClient(inv) : sheetInternal(inv));
const openReceiptSheet = (x, p) => showSheet("وصل قبض R-" + String(x.receipt_no).padStart(4, "0"), sheetReceipt(x, p));

function printSheet(sheet) {
  const root = $("#print-root");
  const clone = sheet.cloneNode(true);
  clone.removeAttribute("style");
  root.replaceChildren(clone);
  const done = () => { document.body.classList.remove("printing"); root.replaceChildren(); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  document.body.classList.add("printing");
  const imgs = [...clone.querySelectorAll("img")];
  Promise.all(imgs.map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => setTimeout(() => window.print(), 60));
}

/* ───────────────────────── 5) الحسابات ───────────────────────── */
const monthOf = (s) => String(s).slice(0, 7);
function renderFinance(root) {
  root.append(head("الحسابات: الدخل والمصروفات والربح", btn("＋ مصروف", "sm", () => openExpense())));
  const months = [...new Set([...S.payments.map((x) => monthOf(x.paid_at)), ...S.expenses.map((x) => monthOf(x.spent_at))])].sort().reverse();
  if (UI.month !== "all" && !months.includes(UI.month)) UI.month = "all";
  const picker = sel("month", [["all", "كل الفترات"], ...months.map((m) => [m, m])], UI.month);
  picker.addEventListener("change", () => { UI.month = picker.value; ANIM = false; renderCurrent(); });
  root.append(h("div", { class: "chips" }, h("label", { class: "check" }, h("span", { text: "الفترة:" }), picker)));
  const ok = (d) => UI.month === "all" || monthOf(d) === UI.month;
  const pays = S.payments.filter((x) => ok(x.paid_at)), exps = S.expenses.filter((x) => ok(x.spent_at));
  const curs = ["LYD", "USD"].filter((c) => S.projects.some((p) => p.currency === c) || S.expenses.some((x) => x.currency === c));
  if (!curs.length) curs.push("LYD");
  const pcur = (x) => (projOf(x.project_id) || {}).currency || "LYD";
  const kp = h("div", { class: "kpis" });
  let i = 0;
  curs.forEach((c) => {
    const inc = pays.filter((x) => pcur(x) === c).reduce((a, x) => a + num(x.amount), 0);
    const out = exps.filter((x) => x.currency === c).reduce((a, x) => a + num(x.amount), 0);
    const net = inc - out;
    kp.append(
      rv(h("div", { class: "card kpi" }, h("small", { text: `دخل الشركة (${CURS[c]})` }), h("strong", {}, money(inc, c))), i++),
      rv(h("div", { class: "card kpi" }, h("small", { text: `ما دفعته الشركة (${CURS[c]})` }), h("strong", {}, money(out, c))), i++),
      rv(h("div", { class: "card kpi " + (net >= 0 ? "pos" : "neg") }, h("small", { text: net >= 0 ? `الربح (${CURS[c]})` : `الخسارة (${CURS[c]})` }), h("strong", {}, money(Math.abs(net), c))), i++));
  });
  root.append(kp);

  root.append(h("h3", { text: "مصروفات الشركة" }));
  if (!exps.length) root.append(empty("لا توجد مصروفات في هذه الفترة."));
  else root.append(rv(h("div", { class: "card" }, h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" },
    h("thead", {}, h("tr", {}, ["البيان", "التصنيف", "المشروع", "التاريخ", "المبلغ", ""].map((t) => h("th", { text: t })))),
    h("tbody", {}, exps.map((x) => h("tr", {},
      h("td", { text: x.title }), h("td", { text: CATS[x.category] || x.category }),
      h("td", { text: x.project_id && projOf(x.project_id) ? projOf(x.project_id).title : "—" }),
      h("td", { text: fmtDate(x.spent_at) }), h("td", { class: "amt" }, money(x.amount, x.currency)),
      h("td", { class: "act" }, h("button", { class: "link bad", type: "button", onclick: () => deleteExpense(x), text: "حذف" })))))))), i++));

  curs.forEach((c) => {
    const byM = {};
    S.payments.filter((x) => pcur(x) === c).forEach((x) => { (byM[monthOf(x.paid_at)] = byM[monthOf(x.paid_at)] || { i: 0, o: 0 }).i += num(x.amount); });
    S.expenses.filter((x) => x.currency === c).forEach((x) => { (byM[monthOf(x.spent_at)] = byM[monthOf(x.spent_at)] || { i: 0, o: 0 }).o += num(x.amount); });
    const ms = Object.keys(byM).sort().reverse().slice(0, 12);
    if (!ms.length) return;
    root.append(h("h3", { text: `الملخص الشهري (${CURS[c]})` }));
    root.append(rv(h("div", { class: "card" }, h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ["الشهر", "الدخل", "المصروفات", "الربح / الخسارة"].map((t) => h("th", { text: t })))),
      h("tbody", {}, ms.map((m) => { const v = byM[m], n = v.i - v.o; return h("tr", {},
        h("td", { dir: "ltr", text: m }), h("td", {}, money(v.i, c)), h("td", {}, money(v.o, c)),
        h("td", { class: "amt" }, h("span", { class: "chip " + (n >= 0 ? "good" : "bad") }, n >= 0 ? "ربح " : "خسارة ", money(Math.abs(n), c)))); }))))), i++));
  });
}

function openExpense() {
  const err = h("p", { class: "form-err", role: "alert" });
  const f = h("form", { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const title = clean(f.elements.title.value).slice(0, 160), amount = Number(digits(f.elements.amount.value).replace(",", ".").trim());
    if (!title || !Number.isFinite(amount) || amount <= 0) { err.textContent = "أدخل البيان ومبلغًا صحيحًا."; return; }
    await act(async () => {
      S.expenses.unshift(await DB.insert("expenses", { title, amount, currency: f.elements.currency.value, category: f.elements.category.value, spent_at: f.elements.date.value || todayStr(), project_id: f.elements.project.value || null }));
      closeModal(); ANIM = false; renderCurrent(); toast("أُضيف المصروف.");
    });
  } },
  field("البيان", h("input", { name: "title", required: true, maxlength: 160, placeholder: "مثال: تجديد دومين، اشتراك استضافة، إعلان…" })),
  h("div", { class: "two" },
    field("المبلغ", h("input", { name: "amount", inputmode: "decimal", dir: "ltr", required: true })),
    field("العملة", sel("currency", [["LYD", "دينار ليبي (د.ل)"], ["USD", "دولار ($)"]], "LYD"))),
  h("div", { class: "two" },
    field("التصنيف", sel("category", Object.entries(CATS), "other")),
    field("التاريخ", h("input", { name: "date", type: "date", value: todayStr() }))),
  field("مرتبط بمشروع (اختياري)", sel("project", [["", "— بلا مشروع —"], ...projOpts()], "")),
  err, h("div", { class: "form-actions" }, btn("إلغاء", "plain", closeModal), h("button", { class: "btn", type: "submit", text: "إضافة" })));
  openModal("مصروف جديد", f);
}
async function deleteExpense(x) {
  if (!(await confirmBox(`حذف مصروف «${x.title}»؟`, "حذف", true))) return;
  await act(async () => { await DB.remove("expenses", x.id); S.expenses = S.expenses.filter((y) => y.id !== x.id); ANIM = false; renderCurrent(); });
}

/* ───────────────────────── التنقل بين الأقسام ───────────────────────── */
/* مركز الموظفين (office.js / tasks.js / reports.js): يستقبل أدوات اللوحة عبر سياق صريح بدل الاعتماد على نطاق عام ضمني */
const redraw = () => { ANIM = false; updateBadge(); renderCurrent(); };
if (window.AGX) {
  AGX.ctx = { h, DB, S, UI, act, toast, acceptOrder, rejectOrder, openModal, closeModal, confirmBox, field, sel, btn, empty, head, rv, redraw, clean, localDay, fmtDate, fmtTime, waHref };
}
const VIEWS = { orders: renderOrders, transfers: renderTransfers, projects: renderProjects, receipts: renderReceipts, invoices: renderInvoices, finance: renderFinance };
if (window.AGX && AGX.renderOffice) Object.assign(VIEWS, { office: AGX.renderOffice, tasks: AGX.renderTasks, reports: AGX.renderReports });
if (window.AGX && AGX.renderAssistant) VIEWS.assistant = AGX.renderAssistant;
const sweep = $(".sweep");

function renderCurrent() {
  const root = $(`#view-${UI.view}`);
  const y = scrollY;
  root.replaceChildren();
  VIEWS[UI.view](root);
  if (!ANIM) scrollTo(0, y);
}
function route() {
  const [base, sub] = location.hash.slice(1).split("/");
  const name = VIEWS[base] ? base : "orders";
  UI.view = name; UI.sub = VIEWS[base] && sub ? sub : "";
  document.querySelectorAll(".view").forEach((v) => { const on = v.dataset.view === name; v.hidden = !on; v.classList.remove("enter"); if (on) { void v.offsetWidth; v.classList.add("enter"); } });
  document.querySelectorAll(".tabs a").forEach((t) => { if (t.dataset.view === name) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
  ANIM = true; renderCurrent(); ANIM = false;
  scrollTo(0, 0);
  sweep.classList.remove("go"); void sweep.offsetWidth; sweep.classList.add("go");
  const cur = $(".tabs a[aria-current]");
  if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest", inline: "center" });
}
addEventListener("hashchange", () => { if (!$("#app").hidden) route(); });

/* ───────────────────────── الدخول والخروج والأمان ───────────────────────── */
let pollT = null, idleT = null, lastActive = Date.now(), fails = 0, lockUntil = 0;

function showLogin(note) {
  $("#app").hidden = true; $("#login").hidden = false;
  $("#login-note").textContent = note || "";
  $("#login-pass").value = "";
  document.title = "AG Studio — لوحة الإدارة";
}
async function enterApp() {
  if (!(await DB.isAdmin())) { await DB.signOut(); throw Object.assign(new Error("notadmin"), { notadmin: true }); }
  await loadAll();
  $("#login").hidden = true; $("#app").hidden = false;
  updateBadge();
  lastActive = Date.now();
  clearInterval(pollT); clearInterval(idleT);
  pollT = setInterval(silentRefresh, 20000);
  idleT = setInterval(() => { if (Date.now() - lastActive > IDLE_MS) forceLogout("تم تسجيل الخروج لعدم النشاط."); }, 30000);
  if (!location.hash) history.replaceState(null, "", "#orders");
  route();
}
async function silentRefresh() {
  if ($("#app").hidden || dlg.open) return;
  try {
    const before = sig(), seen = new Set(S.orders.map((o) => o.id)), tfBefore = S.menus.filter((m) => m.status === "pending").length;
    await loadAll();
    if (sig() === before) return;
    updateBadge();
    /* إشعار الطلبات الجديدة (يعمل حتى والتبويب في الخلفية): الحالة والوقت والبيانات الأساسية + صوت وإشعار المتصفح */
    const fresh = S.orders.filter((o) => o.status === "new" && !seen.has(o.id));
    if (fresh.length) {
      const o = fresh[0];
      toast(`🔔 وصل طلب جديد (بانتظار المراجعة) — ${o.name} · ${o.service} · ${fmtTime(o.created_at)}${fresh.length > 1 ? ` · و${fresh.length - 1} طلبات أخرى` : ""}`, false, 9000);
      if (window.AGX && AGX.notifyNewOrders) AGX.notifyNewOrders(fresh);
    }
    if (S.menus.filter((m) => m.status === "pending").length > tfBefore) toast("وصلت حوالة تنتظر تأكيدك 🔔");
    if (!document.hidden && UI.view !== "assistant") { ANIM = false; renderCurrent(); }
  } catch (e) { if (e && e.status === 401) forceLogout("انتهت الجلسة، سجّل الدخول من جديد."); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#app").hidden && UI.view !== "assistant" && !dlg.open) { ANIM = false; renderCurrent(); } });
async function forceLogout(note) {
  clearInterval(pollT); clearInterval(idleT);
  closeModal();
  await DB.signOut();
  Object.assign(S, { orders: [], projects: [], payments: [], expenses: [], invoices: [], menus: [], employees: [], tasks: [], refs: [], office: { ready: false, error: "" } });
  document.querySelectorAll(".view").forEach((v) => v.replaceChildren());
  showLogin(note);
}
["pointerdown", "keydown", "scroll", "touchstart"].forEach((ev) => addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
/* نسخة احتياطية: تجلب كل الجداول من القاعدة وتنزّلها ملفًا واحدًا على جهازك */
const exportBtn = $("#export");
if (exportBtn) exportBtn.addEventListener("click", () => act(async () => {
  const T = ["orders", "projects", "payments", "expenses", "invoices", "menus"];
  if (S.office.ready) T.push("employees", "tasks", "task_updates", "task_items", "task_findings", "reference_files");
  const rows = await Promise.all(T.map((t) => DB.select(t, "select=*&order=created_at.asc&limit=100000")));
  const data = { app: "ag-studio", exported_at: new Date().toISOString() };
  T.forEach((t, i) => { data[t] = rows[i]; });
  const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), download: `ag-studio-backup-${todayStr()}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast(`تم تنزيل النسخة (${T.map((t, i) => rows[i].length).reduce((x, y) => x + y, 0)} سجل).`);
}));
$("#logout").addEventListener("click", () => forceLogout("تم تسجيل الخروج."));

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const note = $("#login-note"), b = $("#login-btn");
  if (Date.now() < lockUntil) { note.textContent = `محاولات كثيرة. انتظر ${Math.ceil((lockUntil - Date.now()) / 1000)} ثانية.`; return; }
  const name = clean($("#login-name").value).toLowerCase(), pass = $("#login-pass").value;
  if (!name || !pass) { note.textContent = "أدخل الاسم ورمز الدخول."; return; }
  const email = name.includes("@") ? name : `${name}@ag-admin.app`;
  b.disabled = true; note.textContent = "";
  try {
    await DB.signIn(email, pass, $("#login-remember").checked);
    fails = 0;
    await enterApp();
  } catch (err) {
    if (err.notadmin) note.textContent = "هذا الحساب لا يملك صلاحية الإدارة.";
    else if (err.status === 400 || err.status === 401 || err.status === 422) {
      fails++;
      note.textContent = "الاسم أو رمز الدخول غير صحيح.";
      if (fails >= 5) { lockUntil = Date.now() + Math.min(900, 30 * 2 ** (fails - 5)) * 1000; note.textContent += " تم إيقاف المحاولات مؤقتًا."; }
    } else note.textContent = errText(err);
    $("#login-pass").value = "";
  } finally { b.disabled = false; }
});

(async function boot() {
  const note = $("#login-note");
  if (!DB.configured) {
    showLogin("لم يتم ربط قاعدة البيانات بعد: املأ ملف config.js (راجع SETUP.md).");
    $("#login-btn").disabled = true;
    return;
  }
  DB.restore();
  if (DB.hasSession()) {
    try { await enterApp(); return; }
    catch (e) { await DB.signOut(); note.textContent = ""; }
  }
  showLogin();
})();
