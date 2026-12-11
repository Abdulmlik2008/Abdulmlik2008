"use strict";
/* عرض القائمة (يُستخدم في المعاينة وفي الصفحة العامة).
   كل النصوص تدخل عبر textContent فقط — محتوى الزبائن لا يُفسَّر كـ HTML أبدًا. */
(() => {
  const LIMITS = { cats: 12, items: 40, title: 80, cat: 60, name: 80, price: 12, desc: 160 };

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const str = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

  /* تنظيف الشكل: يقبل أي JSON ويُخرج مصفوفة فئات سليمة بحدود ثابتة */
  function clean(data) {
    const cats = Array.isArray(data) ? data.slice(0, LIMITS.cats) : [];
    return cats.map((c) => ({
      name: str(c && c.name, LIMITS.cat),
      items: (Array.isArray(c && c.items) ? c.items : []).slice(0, LIMITS.items).map((i) => ({
        name: str(i && i.name, LIMITS.name),
        price: str(i && i.price, LIMITS.price),
        desc: str(i && i.desc, LIMITS.desc)
      })).filter((i) => i.name)
    })).filter((c) => c.items.length);
  }

  function slugify(text) {
    const s = String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/g, "");
    if (s.length >= 3) return s;
    const r = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => (b % 36).toString(36)).join("");
    return "menu-" + r;
  }

  function render(root, m) {
    const en = m.lang === "en";
    const cats = clean(m.data);
    root.replaceChildren();
    root.dir = en ? "ltr" : "rtl";
    root.lang = en ? "en" : "ar";
    root.append(el("h2", "mk-title", str(m.title, LIMITS.title) || (en ? "Your menu" : "قائمتك")));
    if (!cats.length) {
      root.append(el("p", "mk-empty", en ? "Add your first item to see the menu here." : "أضف أول صنف لتظهر قائمتك هنا."));
      return;
    }
    const cur = str(m.currency, 6);
    for (const c of cats) {
      const sec = el("section", "mk-cat");
      if (c.name) sec.append(el("h3", "mk-cat-h", c.name));
      const ul = el("ul", "mk-items");
      for (const i of c.items) {
        const li = el("li", "mk-item");
        const row = el("div", "mk-row");
        row.append(el("span", "mk-name", i.name), el("span", "mk-dots"));
        if (i.price) row.append(el("span", "mk-price", i.price + (cur ? " " + cur : "")));
        li.append(row);
        if (i.desc) li.append(el("p", "mk-desc", i.desc));
        ul.append(li);
      }
      sec.append(ul);
      root.append(sec);
    }
  }

  window.AGMenu = { LIMITS, clean, slugify, render, str };
})();
