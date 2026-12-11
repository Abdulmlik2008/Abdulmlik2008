"use strict";
/* عميل صغير جدًا لـ Supabase (تسجيل الدخول + REST) بلا أي مكتبة خارجية.
   يُستخدم في الموقع (إرسال طلب كزائر) وفي لوحة الإدارة (بعد تسجيل الدخول). */
(() => {
  const cfg = window.AG_CONFIG || {};
  const base = String(cfg.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = String(cfg.SUPABASE_ANON_KEY || "");
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base) && key.length > 20;

  const TABLES = new Set(["orders", "projects", "payments", "expenses", "invoices", "menus",
    "employees", "tasks", "task_updates", "task_items", "task_findings", "reference_files"]);
  const RPCS = new Set(["review_task"]);                     /* دوال RPC المسموح باستدعائها من لوحة الإدارة */
  const FILE_PATH = /^(refs|tasks)\/[0-9a-f-]{36}(\/[0-9a-f-]{36})?(\.[a-z0-9]{1,8})?$/;   /* مسارات حاوية staff-files */
  const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
  const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const SKEY = "ag-admin-session";
  let session = null;
  let refreshing = null;

  const authError = () => Object.assign(new Error("انتهت الجلسة، سجّل الدخول من جديد."), { status: 401 });

  /* ───── الجلسة: sessionStorage افتراضيًا، أو localStorage عند "تذكرني" ───── */
  function persist(remember) {
    try {
      const raw = JSON.stringify(session);
      if (remember === undefined) remember = !!localStorage.getItem(SKEY);
      sessionStorage.removeItem(SKEY); localStorage.removeItem(SKEY);
      (remember ? localStorage : sessionStorage).setItem(SKEY, raw);
    } catch (_) { /* التخزين غير متاح */ }
  }
  function restore() {
    try {
      const raw = sessionStorage.getItem(SKEY) || localStorage.getItem(SKEY);
      const s = raw && JSON.parse(raw);
      if (s && typeof s.access_token === "string" && typeof s.refresh_token === "string") session = s;
    } catch (_) { session = null; }
  }
  function clear() {
    session = null;
    try { sessionStorage.removeItem(SKEY); localStorage.removeItem(SKEY); } catch (_) { /* تجاهل */ }
  }
  function adopt(d, remember) {
    session = {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: Date.now() + (Number(d.expires_in) || 3600) * 1000 - 30000
    };
    persist(remember);
  }

  /* ───── طلب HTTP موحّد ───── */
  async function api(path, { method = "GET", body, token, prefer } = {}) {
    if (!configured) throw new Error("لم يتم إعداد قاعدة البيانات بعد.");
    let res;
    try {
      res = await fetch(base + path, {
        method,
        headers: {
          apikey: key,
          Authorization: "Bearer " + (token || key),
          "Content-Type": "application/json",
          ...(prefer ? { Prefer: prefer } : {})
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer"
      });
    } catch (_) {
      throw Object.assign(new Error("تعذّر الاتصال بالخادم. تحقق من الإنترنت."), { status: 0 });
    }
    const txt = await res.text();
    let data = null;
    if (txt) { try { data = JSON.parse(txt); } catch (_) { data = txt; } }
    if (!res.ok) {
      const msg = (data && (data.message || data.msg || data.error_description)) || "HTTP " + res.status;
      throw Object.assign(new Error(msg), { status: res.status, code: data && (data.code || data.error_code) });
    }
    return data;
  }

  async function refresh() {
    if (!session) throw authError();
    refreshing = refreshing || api("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", body: { refresh_token: session.refresh_token }
    }).then((d) => adopt(d)).catch((e) => {
      if (e.status === 400 || e.status === 401 || e.status === 403) clear();
      throw e.status === 0 ? e : authError();
    }).finally(() => { refreshing = null; });
    return refreshing;
  }
  async function token() {
    if (!session) throw authError();
    if (Date.now() > session.expires_at) await refresh();
    return session.access_token;
  }

  const checkTable = (t) => { if (!TABLES.has(t)) throw new Error("جدول غير معروف"); };
  const checkId = (id) => { if (!ID.test(String(id))) throw new Error("معرّف غير صالح"); };

  /* رفع صورة صنف (JPEG مضغوطة) إلى حاوية menu-images؛ يعيد المسار الذي يُخزَّن داخل القائمة */
  async function uploadMenuImage(menuUuid, blob) {
    if (!configured) throw new Error("not configured");
    if (!ID.test(menuUuid)) throw new Error("bad id");
    const rnd = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
    const path = menuUuid + "/" + rnd + ".jpg";
    const r = await fetch(base + "/storage/v1/object/menu-images/" + path, {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "image/jpeg", "x-upsert": "false" },
      body: blob
    });
    if (!r.ok) throw Object.assign(new Error("upload " + r.status), { status: r.status });
    return path;
  }

  /* حاوية staff-files خاصة: كل العمليات بجلسة المسؤول فقط (سياسات Storage تمنع غيره)، والتنزيل عبر رابط موقّع قصير العمر */
  async function staffFile(method, path, extra) {
    if (!configured) throw new Error("not configured");
    if (!FILE_PATH.test(String(path))) throw new Error("مسار ملف غير صالح");
    const r = await fetch(base + extra.prefix + path, {
      method, body: extra.body, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
      headers: { apikey: key, Authorization: "Bearer " + (await token()), ...(extra.headers || {}) }
    });
    if (!r.ok) {
      let msg = "";
      try { msg = (await r.json()).message || ""; } catch (_) { /* لا نص */ }
      throw Object.assign(new Error(msg || "ملفات: HTTP " + r.status), { status: r.status });
    }
    return r;
  }

  window.AGDB = {
    configured,
    /* دالة قاعدة بيانات بجلسة المسؤول (من قائمة RPCS فقط) */
    async rpc(fn, args) {
      if (!RPCS.has(fn)) throw new Error("دالة غير معروفة");
      return api("/rest/v1/rpc/" + fn, { method: "POST", body: args || {}, token: await token() });
    },
    async uploadStaffFile(path, blob, contentType) {
      await staffFile("POST", path, { prefix: "/storage/v1/object/staff-files/", body: blob, headers: { "Content-Type": contentType || "application/octet-stream", "x-upsert": "false" } });
      return path;
    },
    async signStaffFile(path, fileName) {
      const r = await staffFile("POST", path, { prefix: "/storage/v1/object/sign/staff-files/", body: JSON.stringify({ expiresIn: 120 }), headers: { "Content-Type": "application/json" } });
      const d = await r.json();
      if (!d || !d.signedURL) throw new Error("تعذّر إنشاء رابط التنزيل");
      return base + "/storage/v1" + d.signedURL + (fileName ? "&download=" + encodeURIComponent(fileName) : "");
    },
    async removeStaffFile(path) {
      await staffFile("DELETE", path, { prefix: "/storage/v1/object/staff-files/" });
    },
    hasSession: () => !!session,
    restore,
    async signIn(email, password, remember) {
      const d = await api("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
      adopt(d, !!remember);
    },
    async signOut() {
      const t = session && session.access_token;
      clear();
      if (t) { try { await api("/auth/v1/logout", { method: "POST", token: t }); } catch (_) { /* تم المسح محليًا */ } }
    },
    async isAdmin() {
      return (await api("/rest/v1/rpc/is_admin", { method: "POST", body: {}, token: await token() })) === true;
    },
    async select(table, query) {
      checkTable(table);
      return api(`/rest/v1/${table}?${query || "select=*"}`, { token: await token() });
    },
    async insert(table, row) {
      checkTable(table);
      const r = await api(`/rest/v1/${table}`, { method: "POST", body: row, token: await token(), prefer: "return=representation" });
      return r[0];
    },
    async update(table, id, patch) {
      checkTable(table); checkId(id);
      const r = await api(`/rest/v1/${table}?id=eq.${id}`, { method: "PATCH", body: patch, token: await token(), prefer: "return=representation" });
      if (!r || !r.length) throw new Error("لم يتم التعديل (لا صلاحية أو السجل غير موجود).");
      return r[0];
    },
    async remove(table, id) {
      checkTable(table); checkId(id);
      await api(`/rest/v1/${table}?id=eq.${id}`, { method: "DELETE", token: await token() });
    },
    /* للزائر: إضافة طلب فقط (مفتاح anon، بلا قراءة) */
    async placeOrder(row) {
      await api("/rest/v1/orders", { method: "POST", body: row, prefer: "return=minimal" });
    },
    /* للزائر: إنشاء مسودة قائمة (لا تظهر للعامة قبل موافقة المشرف على الحوالة) */
    async createMenuDraft(row) {
      await api("/rest/v1/menus", { method: "POST", body: row, prefer: "return=minimal" });
    },
    /* للزبون: ضغط «تم التحويل» (القائمة تصير pending وتصل المشرف). id = معرّف قائمته */
    async claimTransfer(id) {
      checkId(id);
      return api("/rest/v1/rpc/claim_transfer", { method: "POST", body: { p_id: id } });
    },
    /* للزبون: حالة قائمته (draft | pending | paid | rejected) وعدد محاولاته */
    async menuStatus(id) {
      checkId(id);
      return api("/rest/v1/rpc/menu_status", { method: "POST", body: { p_id: id } });
    },
    uploadMenuImage,
    /* للزبون: قوائمه المدفوعة حسب رقم هاتفه، وقائمة كاملة بمعرّفها، وفاتورته */
    async findMyMenus(phone) { return api("/rest/v1/rpc/find_my_menus", { method: "POST", body: { p_phone: String(phone).slice(0, 25) } }); },
    async getMyMenu(id) { checkId(id); return api("/rest/v1/rpc/get_my_menu", { method: "POST", body: { p_id: id } }); },
    async menuInvoice(id) { checkId(id); return api("/rest/v1/rpc/menu_invoice", { method: "POST", body: { p_id: id } }); },
    /* للعامة: قراءة قائمة مدفوعة بالرابط المختصر. يعيد null إن لم توجد */
    async getMenu(slug) {
      if (!SLUG.test(String(slug))) return null;
      const r = await api(`/rest/v1/menus?slug=eq.${slug}&select=slug,title,lang,currency,data,theme,logo&limit=1`);
      return (r && r[0]) || null;
    }
  };
})();
