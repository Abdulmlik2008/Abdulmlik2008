"use strict";
/* المساعد «جارفس» — تبويب في لوحة الإدارة.
   - العقل: Ollama يعمل على جهازك (http://localhost:11434). لا مفاتيح ولا خادم وسيط.
   - الصوت: التعرف على الكلام العربي وقراءة الرد بصوت إنجليزي عبر واجهات المتصفح (Web Speech API).
   - الصلاحيات: يجيب ويقترح فقط؛ لا يُنفَّذ أي إجراء إلا بعد ضغطك على «تأكيد التنفيذ».
   ملاحظة أمان: لا innerHTML؛ كل نص يدخل الصفحة عبر textContent (دالة h). */
(() => {
  const X = (window.AGX = window.AGX || {});
  const C = () => X.ctx;

  /* ───────────── الإعدادات (تُحفظ في هذا المتصفح فقط، وليس فيها أسرار) ───────────── */
  const SKEY = "ag-assistant-settings";
  const DEF = { speak: true, voice: "", rate: 1, pitch: 1, volume: 1, sttLang: "ar-LY", autoSend: true, url: "http://localhost:11434", model: "qwen2.5:3b", notify: true };
  const STT_LANGS = [["ar-LY", "العربية — ليبيا"], ["ar-EG", "العربية — مصر"], ["ar-SA", "العربية — السعودية"], ["ar-AE", "العربية — الإمارات"], ["ar-JO", "العربية — الأردن"]];
  const load = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(SKEY) || "{}") }; } catch (_) { return { ...DEF }; } };
  const cfg = load();
  const save = () => { try { localStorage.setItem(SKEY, JSON.stringify(cfg)); } catch (_) { /* التخزين غير متاح */ } };
  const okUrl = (u) => { try { const x = new URL(u); return x.protocol === "http:" && (x.hostname === "localhost" || x.hostname === "127.0.0.1"); } catch (_) { return false; } };
  const base = () => (okUrl(cfg.url) ? cfg.url : DEF.url).replace(/\/+$/, "");

  const VIEWS = ["orders", "office", "tasks", "reports", "transfers", "projects", "receipts", "invoices", "finance", "assistant"];
  const VIEW_AR = { orders: "الطلبيات", office: "المكتب", tasks: "المهام", reports: "التقارير", transfers: "التحويلات", projects: "تحت التنفيذ", receipts: "وصلات القبض", invoices: "الفواتير", finance: "الحسابات", assistant: "المساعد" };
  const VIEW_EN = { orders: "orders", office: "the office", tasks: "tasks", reports: "reports", transfers: "transfers", projects: "projects in progress", receipts: "receipts", invoices: "invoices", finance: "accounts", assistant: "the assistant" };
  const PRIOS = ["low", "medium", "high", "urgent"];

  /* ───────────── حالة الجلسة (تبقى عند إعادة رسم الصفحة) ───────────── */
  const ST = { msgs: [], hist: [], busy: false, refs: {}, status: { state: "unknown", text: "لم يُفحص الاتصال بعد.", models: [] }, abort: null, rec: null, listening: false, voices: [] };

  /* ───────────── أدوات نص عربي ───────────── */
  const norm = (s) => String(s || "")
    .replace(/[ً-ٰٟـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).toLowerCase().replace(/\s+/g, " ").trim();
  const cut = (s, n) => String(s == null ? "" : s).slice(0, n);

  /* ───────────── الصوت: القراءة (TTS) ───────────── */
  const synth = window.speechSynthesis || null;
  const refreshVoices = () => { if (synth) ST.voices = synth.getVoices().filter((v) => /^en/i.test(v.lang)); };
  if (synth) { refreshVoices(); synth.addEventListener && synth.addEventListener("voiceschanged", refreshVoices); }
  const pickVoice = () => {
    if (!ST.voices.length) return null;
    const exact = ST.voices.find((v) => v.name === cfg.voice);
    if (exact) return exact;
    const pref = [/Ryan/i, /Guy/i, /Daniel/i, /George/i, /UK English Male/i, /David/i, /Male/i];
    for (const re of pref) { const v = ST.voices.find((x) => re.test(x.name)); if (v) return v; }
    return ST.voices[0];
  };
  function speak(text) {
    if (!synth || !text || !cfg.speak) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(cut(text, 600));
    const v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-US";
    u.rate = Number(cfg.rate) || 1; u.pitch = Number(cfg.pitch) || 1; u.volume = Math.min(1, Math.max(0, Number(cfg.volume)));
    synth.speak(u);
  }
  const stopSpeaking = () => { if (synth) synth.cancel(); };

  /* ───────────── الصوت: الاستماع (STT) ───────────── */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const SR_ERR = {
    "not-allowed": "الميكروفون محجوب. اسمح للموقع باستخدام الميكروفون من أيقونة القفل بجانب الرابط.",
    "service-not-allowed": "المتصفح لا يسمح بخدمة التعرف على الصوت هنا.",
    "audio-capture": "لم أجد ميكروفوناً. وصّل ميكروفوناً أو اخترته من إعدادات النظام.",
    "no-speech": "لم أسمع شيئاً. اضغط على الميكروفون وتكلّم بعدها مباشرة.",
    "network": "التعرف على الكلام يحتاج إنترنت (الخدمة تتبع المتصفح). تحقق من الاتصال وأعد المحاولة، أو اكتب الأمر.",
    "language-not-supported": "هذه اللهجة غير مدعومة في متصفحك. غيّر «لغة الاستماع» من الإعدادات.",
    "bad-grammar": "تعذّر فهم الكلام. أعد المحاولة."
  };
  function stopListening() { if (ST.rec) { try { ST.rec.stop(); } catch (_) { /* تجاهل */ } } }
  function startListening() {
    const { toast } = C();
    if (!SR) { sys("المتصفح لا يدعم التعرف على الصوت. استعمل Google Chrome أو Microsoft Edge، أو اكتب الأمر."); return; }
    if (ST.listening) { stopListening(); return; }
    stopSpeaking();
    const rec = new SR();
    rec.lang = cfg.sttLang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let finalText = "", conf = 0, failed = false;
    rec.onstart = () => { ST.listening = true; paintMic(); setInput("", "أتكلم الآن… (استمع)"); };
    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) { finalText += r[0].transcript; conf = r[0].confidence || conf; } else interim += r[0].transcript;
      }
      setInput(finalText + interim, null);
    };
    rec.onerror = (ev) => { failed = true; if (ev.error !== "aborted") sys(SR_ERR[ev.error] || "تعذّر الاستماع (" + ev.error + ").", true); };
    rec.onend = () => {
      ST.listening = false; ST.rec = null; paintMic(); setInput(null, "");
      const text = cut(C().clean(finalText), 500);
      if (!text) { if (!failed) toast("لم أسمع شيئاً."); return; }
      if (cfg.autoSend && (conf === 0 || conf >= 0.7)) send(text);
      else { setInput(text, null); sys(conf && conf < 0.7 ? "لست متأكداً أنني سمعت جيداً. راجع النص وعدّله إن لزم ثم اضغط إرسال." : "راجع النص ثم اضغط إرسال."); }
    };
    ST.rec = rec;
    try { rec.start(); } catch (_) { ST.rec = null; sys("تعذّر بدء الميكروفون. أعد المحاولة."); }
  }

  /* ───────────── أوامر التنقل المحلية (بلا نموذج، فورية ومضمونة) ───────────── */
  const NAV = [["orders", /طلب/], ["tasks", /مهام|مهمه/], ["projects", /مشاريع|مشروع|تحت التنفيذ/], ["transfers", /تحويل|حوال/], ["invoices", /فواتير|فاتوره/],
    ["finance", /حسابات|ماليه/], ["reports", /تقارير|تقرير/], ["office", /مكتب/], ["receipts", /وصل|قبض/]];
  const NAV_VERB = /^(افتح|فتح|روح|ودني|وديني|اذهب|انتقل|خذني)(\s|$)/;
  function localNav(text) {
    const t = norm(text);
    if (t.split(" ").length > 6 || !NAV_VERB.test(t)) return null;
    const hit = NAV.find(([, re]) => re.test(t));
    return hit ? hit[0] : null;
  }

  /* ───────────── بناء سياق البيانات للنموذج (روابط قصيرة بدل المعرّفات الطويلة) ───────────── */
  const STAGE = { 1: "negotiation", 2: "in progress", 3: "testing", 4: "delivered" };
  function buildData() {
    const { S } = C();
    const refs = {}, L = [];
    const day = X.today ? X.today() : new Date().toISOString().slice(0, 10);
    const cnt = (s) => S.orders.filter((o) => o.status === s).length;
    L.push(`Today: ${day}`);
    L.push(`Orders: ${cnt("new")} new (waiting review), ${cnt("accepted")} accepted, ${cnt("rejected")} rejected.`);
    const ords = S.orders.slice().sort((a, b) => (a.status === "new" ? 0 : 1) - (b.status === "new" ? 0 : 1) || String(b.created_at).localeCompare(String(a.created_at))).slice(0, 12);
    ords.forEach((o, i) => { const k = "O" + (i + 1); refs[k] = o.id; L.push(`${k} | ${o.status} | ${String(o.created_at).slice(0, 16).replace("T", " ")} | service: ${cut(o.service, 60)} | client: ${cut(o.name, 40)} | note: ${cut(o.details, 80)}`); });
    const prj = S.projects.filter((p) => Number(p.stage) < 4).slice(0, 12);
    L.push(`Active projects: ${S.projects.filter((p) => Number(p.stage) < 4).length}.`);
    prj.forEach((p, i) => { const k = "P" + (i + 1); refs[k] = p.id; L.push(`${k} | stage: ${STAGE[p.stage] || p.stage} | ${cut(p.title, 60)} | client: ${cut(p.client_name, 40)} | price: ${p.price == null ? "not set" : p.price}`); });
    if (S.office && S.office.ready) {
      const open = S.tasks.filter((t) => t.status !== "completed");
      L.push(`Open tasks: ${open.length}. Roles: ${S.employees.map((e) => e.role_key).join(", ")}.`);
      open.slice(0, 15).forEach((t, i) => { const k = "T" + (i + 1); refs[k] = t.id; L.push(`${k} | ${t.status} | ${t.priority} | due: ${t.due_date || "none"} | ${cut(t.title, 70)}`); });
    } else L.push("Tasks module is not enabled yet.");
    ST.refs = refs;
    return L.join("\n");
  }
  const SYSTEM = (data) => `You are JARVIS, the voice assistant of AG STUDIO, a small agency (websites, smart menus, price lists, branding, student projects). The owner speaks Arabic (Libyan dialect) and the speech recognition may contain mistakes.
Reply with ONE JSON object only, exactly: {"en": string, "ar": string, "clarify": boolean, "action": object|null}
- "en": short natural spoken English, at most 2 sentences. It is read aloud.
- "ar": the same answer in clear Arabic (you may add one short helpful detail).
- If the request is unclear, or the text looks garbled or mis-heard, set "clarify": true, ask ONE short question in both "en" and "ar", and set "action": null.
- Use ONLY the facts in DATA. Never invent orders, clients, prices, dates or names. If something is missing, say you do not have it.
- Optional "action", only when the owner clearly asks for it:
  {"type":"create_task","title":string,"description":string,"order":"O1"?,"role":"web|cyber|ops|price_lists|hr|students|owner"?,"priority":"low|medium|high|urgent"?,"due":"YYYY-MM-DD"?}
  {"type":"accept_order","order":"O1"} or {"type":"reject_order","order":"O1"}
  {"type":"open_view","view":"orders|tasks|projects|transfers|invoices|finance|reports|office|receipts"}
- Never say an action is already done: the owner must confirm it with a button. Never delete anything. Never message customers.
DATA:
${data}`;

  /* ───────────── الاتصال بـ Ollama ───────────── */
  const origin = () => location.origin;
  function help(kind) {
    const o = origin();
    if (kind === "unreachable") return `تعذّر الوصول إلى Ollama على ${base()}. تأكد أنه يعمل (أيقونته بجانب الساعة) وأنك تفتح اللوحة من نفس الجهاز. إن كان يعمل فالسبب غالباً أنه لا يسمح بهذا الموقع: اضبط المتغير OLLAMA_ORIGINS على ${o} ثم أعد تشغيل Ollama (الخطوات في SETUP.md). وإن ظهر طلب إذن «الشبكة المحلية» في المتصفح فاضغط «سماح».`;
    if (kind === "forbidden") return `Ollama رفض الطلب لأن هذا الموقع غير مسموح. اضبط OLLAMA_ORIGINS على ${o} ثم أعد تشغيل Ollama.`;
    if (kind === "model") return `النموذج «${cfg.model}» غير مثبّت. ثبّته بالأمر: ollama pull ${cfg.model}`;
    if (kind === "timeout") return "تأخر النموذج كثيراً (أكثر من 90 ثانية). جرّب سؤالاً أقصر أو نموذجاً أصغر.";
    return "حدث خطأ من Ollama. أعد المحاولة.";
  }
  const oerr = (kind) => Object.assign(new Error(kind), { ollama: kind });
  async function oget(path, signal) {
    let res;
    try { res = await fetch(base() + path, { signal }); } catch (e) { if (e && e.name === "AbortError") throw e; throw oerr("unreachable"); }
    if (res.status === 403) throw oerr("forbidden");
    if (!res.ok) throw oerr("other");
    return res.json();
  }
  async function checkOllama() {
    ST.status = { state: "checking", text: "أفحص الاتصال بـ Ollama…", models: ST.status.models };
    paintStatus();
    try {
      const d = await oget("/api/tags");
      const models = (d.models || []).map((m) => m.name).filter(Boolean);
      if (!models.length) ST.status = { state: "bad", text: "Ollama يعمل لكن لا توجد نماذج مثبّتة. ثبّت نموذجاً: ollama pull " + cfg.model, models };
      else if (!models.includes(cfg.model)) ST.status = { state: "warn", text: `متصل، لكن النموذج «${cfg.model}» غير مثبّت. اختر نموذجاً من القائمة.`, models };
      else ST.status = { state: "ok", text: `متصل بـ Ollama · النموذج ${cfg.model}`, models };
    } catch (e) { ST.status = { state: "bad", text: help(e.ollama || "other"), models: [] }; }
    paintStatus();
  }
  async function chat(messages, signal) {
    let res;
    try {
      res = await fetch(base() + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, signal,
        body: JSON.stringify({ model: cfg.model, messages, stream: false, format: "json", keep_alive: "10m", options: { temperature: 0.2, num_ctx: 4096 } }) });
    } catch (e) { if (e && e.name === "AbortError") throw e; throw oerr("unreachable"); }
    if (res.status === 403) throw oerr("forbidden");
    if (res.status === 404) throw oerr("model");
    if (!res.ok) throw oerr("other");
    const d = await res.json();
    return (d && d.message && d.message.content) || "";
  }

  /* ───────────── تفسير رد النموذج والتحقق منه ───────────── */
  function parseReply(raw) {
    let o = null;
    try { o = JSON.parse(raw); } catch (_) {
      const m = String(raw).match(/\{[\s\S]*\}/);
      if (m) { try { o = JSON.parse(m[0]); } catch (__) { o = null; } }
    }
    if (!o || typeof o !== "object") return { en: "", ar: cut(C().clean(raw), 800) || "لم أفهم رد النموذج.", clarify: false, action: null };
    const en = cut(C().clean(o.en), 400), ar = cut(C().clean(o.ar), 800);
    return { en, ar: ar || en, clarify: o.clarify === true, action: o.clarify === true ? null : normAction(o.action) };
  }
  function normAction(a) {
    if (!a || typeof a !== "object") return null;
    const { S } = C(), refId = (k) => (typeof k === "string" && ST.refs[k.trim().toUpperCase()]) || null;
    const order = () => { const id = refId(a.order); return id ? S.orders.find((o) => o.id === id) || null : null; };
    if (a.type === "open_view") return VIEWS.includes(a.view) ? { type: "open_view", view: a.view } : null;
    if (a.type === "accept_order" || a.type === "reject_order") { const o = order(); return o && o.status === "new" ? { type: a.type, orderId: o.id } : null; }
    if (a.type === "create_task") {
      const title = cut(C().clean(a.title), 160);
      if (!title) return null;
      const o = order();
      const role = X.ROLE_KEYS && X.ROLE_KEYS.includes(a.role) ? a.role : (o && X.suggestRole ? X.suggestRole(o.service) : "");
      const due = typeof a.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(a.due) && !Number.isNaN(Date.parse(a.due)) ? a.due : null;
      return { type: "create_task", title, description: cut(C().clean(a.description), 4000), orderId: o ? o.id : null, role: role || "", priority: PRIOS.includes(a.priority) ? a.priority : "medium", due };
    }
    return null;
  }
  function describe(a) {
    const { S } = C(), o = a.orderId ? S.orders.find((x) => x.id === a.orderId) : null;
    if (a.type === "open_view") return `فتح قسم «${VIEW_AR[a.view]}»`;
    if (a.type === "accept_order") return `قبول طلب ${o ? o.name + " — " + o.service : ""} (ينشئ مشروعاً جديداً تحت التنفيذ)`;
    if (a.type === "reject_order") return `رفض طلب ${o ? o.name + " — " + o.service : ""}`;
    const e = a.role ? S.employees.find((x) => x.role_key === a.role) : null;
    return `إنشاء مهمة: «${a.title}»${o ? " — مرتبطة بطلب " + o.name : ""}${e ? " — القسم: " + e.title : ""} — أولوية ${X.PRIORITY ? X.PRIORITY[a.priority] : a.priority}${a.due ? " — الموعد " + a.due : ""}`;
  }
  async function execute(a) {
    const { S, DB, redraw, toast, act } = C();
    if (a.type === "open_view") { location.hash = "#" + a.view; return true; }
    const o = a.orderId ? S.orders.find((x) => x.id === a.orderId) : null;
    if (a.type === "accept_order" || a.type === "reject_order") {
      if (!o || o.status !== "new") { toast("هذا الطلب لم يعد بحالة «جديد».", true); return false; }
      if (a.type === "accept_order") { location.hash = "#orders"; C().acceptOrder(o); } else C().rejectOrder(o);
      return true;
    }
    if (!S.office || !S.office.ready) { toast("ميزة المهام غير مفعّلة بعد: شغّل القسم 10 من schema.sql (راجع SETUP.md).", true); return false; }
    const emp = a.role ? S.employees.find((e) => e.role_key === a.role) : null;
    const r = await act(async () => DB.insert("tasks", { title: a.title, description: a.description, order_id: a.orderId, employee_id: emp ? emp.id : null, due_date: a.due, priority: a.priority, status: "new" }));
    if (!r) return false;
    S.tasks.unshift(r); redraw(); toast("أُنشئت المهمة.");
    return true;
  }

  /* ───────────── الإرسال ───────────── */
  function sys(text, bad) { ST.msgs.push({ role: "sys", text, bad: !!bad }); paintLog(); }
  async function send(raw) {
    const text = cut(C().clean(raw), 500);
    if (!text || ST.busy) return;
    stopSpeaking();
    ST.msgs.push({ role: "user", text }); setInput("", null);
    const v = localNav(text);
    if (v) {
      const m = { role: "ai", en: `Opening ${VIEW_EN[v]}.`, ar: `جارٍ فتح قسم «${VIEW_AR[v]}».`, clarify: false, action: null };
      ST.msgs.push(m); paintLog(); speak(m.en); location.hash = "#" + v; return;
    }
    ST.busy = true; paintBusy(); paintLog();
    ST.abort = new AbortController();
    const timer = setTimeout(() => ST.abort.abort("timeout"), 90000);
    try {
      const messages = [{ role: "system", content: SYSTEM(buildData()) }, ...ST.hist.slice(-8), { role: "user", content: text }];
      const reply = parseReply(await chat(messages, ST.abort.signal));
      ST.hist.push({ role: "user", content: text }, { role: "assistant", content: JSON.stringify({ en: reply.en, ar: reply.ar, clarify: reply.clarify, action: null }) });
      const m = { role: "ai", ...reply, state: reply.action ? "pending" : "" };
      ST.msgs.push(m); paintLog();
      if (reply.en) speak(reply.en);
    } catch (e) {
      if (e && e.name === "AbortError") { if (ST.abort && ST.abort.signal.reason === "timeout") sys(help("timeout"), true); else sys("أُوقف الطلب."); }
      else sys(help(e && e.ollama ? e.ollama : "other"), true);
      if (e && e.ollama === "unreachable") checkOllama();
    } finally { clearTimeout(timer); ST.busy = false; ST.abort = null; paintBusy(); paintLog(); }
  }

  /* ───────────── الواجهة ───────────── */
  let logEl = null, statusEl = null, micEl = null, sendEl = null, inEl = null, hintEl = null;
  function ensureInput() {
    if (inEl) return;
    const { h } = C();
    inEl = h("input", { type: "text", class: "as-input", maxlength: 500, placeholder: "اكتب أمرك أو اضغط الميكروفون…", autocomplete: "off", "aria-label": "اكتب أمراً للمساعد",
      onkeydown: (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); send(inEl.value); } } });
  }
  function setInput(value, placeholder) {
    if (!inEl) return;
    if (value !== null) inEl.value = value;
    if (placeholder !== null) inEl.placeholder = placeholder || "اكتب أمرك أو اضغط الميكروفون…";
  }
  function paintMic() { if (micEl) { micEl.setAttribute("aria-pressed", ST.listening ? "true" : "false"); micEl.textContent = ST.listening ? "⏹ إيقاف الاستماع" : "🎤 تكلّم"; } }
  function paintBusy() { if (sendEl) { sendEl.disabled = ST.busy; sendEl.textContent = ST.busy ? "…يفكّر" : "إرسال"; } }
  function paintStatus() {
    if (!statusEl) return;
    const { h } = C(), s = ST.status;
    statusEl.replaceChildren(h("span", { class: "chip " + (s.state === "ok" ? "good" : s.state === "checking" || s.state === "unknown" ? "" : s.state === "warn" ? "warn" : "bad"), text: s.state === "ok" ? "متصل" : s.state === "checking" ? "يفحص" : s.state === "warn" ? "تنبيه" : s.state === "bad" ? "غير متصل" : "—" }), " ", h("span", { class: "muted", text: s.text }));
  }
  function actionEl(m) {
    const { h, btn } = C();
    const a = m.action;
    const box = h("div", { class: "as-act" }, h("p", { text: describe(a) }));
    if (m.state === "pending") {
      box.append(h("div", { class: "form-actions" },
        btn("تجاهل", "plain sm", () => { m.state = "ignored"; paintLog(); }),
        btn("تأكيد التنفيذ", "sm ok", async () => { m.state = "running"; paintLog(); m.state = (await execute(a)) ? "done" : "pending"; paintLog(); })));
    } else box.append(h("span", { class: "chip " + (m.state === "done" ? "good" : ""), text: m.state === "done" ? "تم" : m.state === "running" ? "جارٍ التنفيذ…" : "تم تجاهله" }));
    return box;
  }
  function msgEl(m) {
    const { h } = C();
    if (m.role === "user") return h("div", { class: "asm user" }, h("div", { class: "asb", text: m.text }));
    if (m.role === "sys") return h("div", { class: "asm sys" }, h("div", { class: "asb" + (m.bad ? " bad" : ""), text: m.text }));
    return h("div", { class: "asm ai" }, h("div", { class: "asb" },
      m.en ? h("p", { class: "as-en", dir: "ltr", lang: "en" }, m.en, " ", h("button", { type: "button", class: "as-play", "aria-label": "أعد قراءة الرد بالإنجليزية", onclick: () => { const was = cfg.speak; cfg.speak = true; speak(m.en); cfg.speak = was; }, text: "🔊" })) : null,
      h("p", { class: "as-ar", text: m.ar }),
      m.clarify ? h("span", { class: "chip warn", text: "أحتاج توضيحاً" }) : null,
      m.action ? actionEl(m) : null));
  }
  function paintLog() {
    if (!logEl || !logEl.isConnected) return;
    const { h } = C();
    const nodes = ST.msgs.length ? ST.msgs.map(msgEl) : [h("p", { class: "muted as-hello", text: "أنا جارفس. اسألني عن الطلبات والمشاريع والمهام، أو قل مثلاً: «كم طلب جديد عندي؟» أو «افتح المهام». أرد عليك بصوت إنجليزي وأكتب لك الترجمة بالعربية." })];
    if (ST.busy) nodes.push(h("div", { class: "asm ai" }, h("div", { class: "asb muted", text: "جارفس يفكّر…" })));
    logEl.replaceChildren(...nodes);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function settingsEl() {
    const { h, field, btn, toast } = C();
    const num = (name, min, max, step, val, onch) => h("input", { type: "range", name, min, max, step, value: val, oninput: (e) => onch(Number(e.target.value)) });
    const voiceSel = h("select", { name: "voice", onchange: (e) => { cfg.voice = e.target.value; save(); } },
      h("option", { value: "", text: "تلقائي (أنسب صوت إنجليزي)" }),
      ST.voices.map((v) => h("option", { value: v.name, selected: v.name === cfg.voice ? true : null, text: `${v.name} (${v.lang})` })));
    const modelSel = h("select", { name: "model", onchange: (e) => { cfg.model = e.target.value; save(); checkOllama(); } },
      [...new Set([cfg.model, ...ST.status.models])].map((m) => h("option", { value: m, selected: m === cfg.model ? true : null, text: m })));
    const sttSel = h("select", { name: "stt", onchange: (e) => { cfg.sttLang = e.target.value; save(); } },
      STT_LANGS.map(([v, t]) => h("option", { value: v, selected: v === cfg.sttLang ? true : null, text: t })));
    const urlIn = h("input", { type: "text", name: "url", dir: "ltr", value: cfg.url, maxlength: 60, onchange: (e) => { const v = e.target.value.trim(); if (!okUrl(v)) { toast("العنوان يجب أن يكون http://localhost أو http://127.0.0.1 فقط.", true); e.target.value = cfg.url; return; } cfg.url = v; save(); checkOllama(); } });
    const chk = (key, label, after) => h("label", { class: "check" }, h("input", { type: "checkbox", checked: cfg[key] ? true : null, onchange: (e) => { cfg[key] = e.target.checked; save(); if (after) after(e.target.checked); } }), " ", h("span", { text: label }));
    return h("details", { class: "card as-set" }, h("summary", { text: "إعدادات الصوت والاتصال" }),
      h("div", { class: "as-grid" },
        chk("speak", "قراءة الرد بصوت إنجليزي", (on) => { if (!on) stopSpeaking(); }),
        chk("autoSend", "إرسال ما أقوله تلقائياً (وإلا أراجعه أولاً)"),
        chk("notify", "صوت وإشعار عند وصول طلب جديد", (on) => { if (on) X.enableNotify && X.enableNotify(); }),
        field("صوت القراءة (إنجليزي)", voiceSel, ST.voices.length ? "" : "لا توجد أصوات إنجليزية في هذا المتصفح/الجهاز."),
        field("السرعة", num("rate", 0.6, 1.6, 0.1, cfg.rate, (v) => { cfg.rate = v; save(); })),
        field("النبرة", num("pitch", 0.5, 1.5, 0.1, cfg.pitch, (v) => { cfg.pitch = v; save(); })),
        field("مستوى الصوت", num("volume", 0, 1, 0.1, cfg.volume, (v) => { cfg.volume = v; save(); })),
        field("لغة الاستماع (اللهجة)", sttSel, "جرّب ليبيا ثم مصر إن لم يُفهم كلامك جيداً."),
        field("نموذج Ollama", modelSel),
        field("عنوان Ollama", urlIn, "محلي فقط (localhost). لا تُرسل بياناتك لأي خادم خارجي."),
        h("div", { class: "form-actions" }, btn("جرّب الصوت", "plain sm", () => { const was = cfg.speak; cfg.speak = true; speak("Hello. I am Jarvis, your assistant at A G Studio."); cfg.speak = was; }), btn("افحص الاتصال", "plain sm", checkOllama), btn("السماح بإشعارات المتصفح", "plain sm", () => { X.enableNotify(); toast("إن ظهر طلب إذن في المتصفح فاضغط «سماح».", false, 6000); }))),
      h("p", { class: "muted as-priv", text: "الخصوصية: أسئلتك وبيانات الطلبات تذهب إلى Ollama على جهازك فقط. التعرف على الكلام يتم عبر خدمة المتصفح (في Chrome/Edge قد يُرسَل الصوت إلى خوادم Google/Microsoft)، وقراءة الرد تتم محلياً على جهازك." }));
  }

  X.renderAssistant = (root) => {
    const { h, btn, head } = C();
    ensureInput();
    refreshVoices();
    logEl = h("div", { class: "as-log", role: "log", "aria-live": "polite" });
    statusEl = h("p", { class: "as-status" });
    micEl = h("button", { type: "button", class: "btn plain", onclick: startListening, "aria-pressed": "false", text: "🎤 تكلّم" });
    sendEl = h("button", { type: "button", class: "btn", onclick: () => send(inEl.value), text: "إرسال" });
    hintEl = h("p", { class: "muted as-hint", text: SR ? "" : "متصفحك لا يدعم الاستماع الصوتي (استعمل Chrome أو Edge). الكتابة تعمل بشكل طبيعي." });
    root.append(
      head("المساعد — جارفس", btn("إيقاف الصوت", "plain sm", stopSpeaking), btn("مسح المحادثة", "plain sm", () => { ST.msgs = []; ST.hist = []; paintLog(); })),
      statusEl, settingsEl(),
      h("div", { class: "card as-box" }, logEl, h("div", { class: "as-bar" }, inEl, micEl, sendEl), hintEl));
    paintStatus(); paintMic(); paintBusy(); paintLog();
    if (ST.status.state === "unknown") checkOllama();
  };

  /* ───────────── إشعار الطلبات الجديدة (صوت + إشعار المتصفح) ───────────── */
  let actx = null;
  function beep() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      [[880, 0], [1175, 0.16]].forEach(([f, t]) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(actx.destination);
        const at = actx.currentTime + t;
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.25, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
        o.start(at); o.stop(at + 0.25);
      });
    } catch (_) { /* لا صوت */ }
  }
  X.enableNotify = () => { if ("Notification" in window && Notification.permission === "default") { try { Notification.requestPermission(); } catch (_) { /* تجاهل */ } } };
  /* تُستدعى من admin.js عند وصول طلبات جديدة: orders = الطلبات الجديدة فقط */
  X.notifyNewOrders = (orders) => {
    if (!cfg.notify || !orders.length) return;
    beep();
    if ("Notification" in window && Notification.permission === "granted") {
      const o = orders[0];
      try { new Notification(orders.length > 1 ? `وصل ${orders.length} طلبات جديدة` : "وصل طلب جديد", { body: `${o.name} — ${o.service}`, tag: "ag-new-order", icon: "assets/mark.png" }); } catch (_) { /* تجاهل */ }
    }
  };
})();
