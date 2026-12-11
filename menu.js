"use strict";
/* الصفحة العامة للقائمة: /m/<slug> */
(() => {
  const $ = (id) => document.getElementById(id);
  const slug = decodeURIComponent((location.pathname.match(/^\/m\/([^/?#]+)/) || [])[1] || "");
  const state = $("state"), view = $("menu");

  function show(msg) { state.textContent = msg; state.hidden = !msg; }

  async function init() {
    if (!window.AGDB || !window.AGDB.configured) return show("الخدمة غير مفعّلة بعد.");
    if (!slug) return show("رابط غير صحيح.");
    try {
      const m = await window.AGDB.getMenu(slug);
      if (!m) return show("هذه القائمة غير موجودة أو لم يكتمل دفعها بعد.");
      show("");
      document.title = AGMenu.str(m.title, 80) + " — قائمة";
      AGMenu.render(view, m);
      view.hidden = false;
    } catch (_) {
      show("تعذّر تحميل القائمة. حاول مرة أخرى.");
    }
  }
  init();
})();
