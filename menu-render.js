"use strict";
/* عرض القائمة (يُستخدم في المعاينة وفي الصفحة العامة).
   كل النصوص تدخل عبر textContent فقط — محتوى الزبائن لا يُفسَّر كـ HTML أبدًا. */
(() => {
  const LIMITS = { cats: 30, items: 60, title: 80, cat: 60, name: 80, price: 12, desc: 160 };

  /* مسار صورة الصنف داخل حاوية menu-images فقط: <uuid>/<اسم>.jpg — أي قيمة أخرى تُهمل */
  const IMG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-z0-9]{8,24}\.jpg$/;
  const THEME = /^#[0-9a-f]{6}$/;
  const imgUrl = (p) => String((window.AG_CONFIG || {}).SUPABASE_URL || "").replace(/\/+$/, "") + "/storage/v1/object/public/menu-images/" + p;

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
        desc: str(i && i.desc, LIMITS.desc),
        img: IMG.test(i && i.img) ? i.img : ""
      })).filter((i) => i.name)
    })).filter((c) => c.items.length);
  }

  /* السعر: الأساس + أصناف زائدة في كل فئة (كل 5 = 5 د.ل) + فئات زائدة (10 د.ل للفئة). يعيد بنود الحساب */
  function priceLines(data) {
    const c = window.AG_CONFIG || {};
    const base = Number(c.MENU_PRICE) || 100, bc = c.MENU_BASE_CATS || 10, bi = c.MENU_BASE_ITEMS || 10;
    const blk = c.MENU_EXTRA_ITEMS_BLOCK || 5, ifee = c.MENU_EXTRA_ITEMS_FEE || 5, cfee = c.MENU_EXTRA_CAT_FEE || 10;
    const lines = [{ label: "نشر القائمة (حتى " + bc + " فئات × " + bi + " أصناف)", amount: base }];
    clean(data).forEach((cat, i) => {
      const nm = cat.name || String(i + 1);
      if (i >= bc) lines.push({ label: "فئة إضافية: " + nm, amount: cfee });
      const extra = Math.max(0, cat.items.length - bi);
      if (extra) lines.push({ label: "أصناف إضافية في «" + nm + "» (" + extra + ")", amount: Math.ceil(extra / blk) * ifee });
    });
    return lines;
  }
  const price = (data) => priceLines(data).reduce((a, l) => a + l.amount, 0);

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
    const theme = THEME.test(m.theme) ? m.theme : "";
    root.style.setProperty("--mk-accent", theme || "#1f5a85");
    const head = el("div", "mk-head");
    if (IMG.test(m.logo)) {
      const lg = el("img", "mk-logo");
      lg.src = imgUrl(m.logo); lg.alt = ""; lg.width = 64; lg.height = 64;
      head.append(lg);
    }
    head.append(el("h2", "mk-title", str(m.title, LIMITS.title) || (en ? "Your menu" : "قائمتك")));
    root.append(head);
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
        if (i.img) {
          const im = el("img", "mk-img");
          im.src = imgUrl(i.img); im.alt = i.name; im.loading = "lazy"; im.width = 72; im.height = 72;
          li.classList.add("has-img"); li.append(im);
        }
        const body = el("div", "mk-body");
        const row = el("div", "mk-row");
        row.append(el("span", "mk-name", i.name), el("span", "mk-dots"));
        if (i.price) row.append(el("span", "mk-price", i.price + (cur ? " " + cur : "")));
        body.append(row);
        if (i.desc) body.append(el("p", "mk-desc", i.desc));
        li.append(body);
        ul.append(li);
      }
      sec.append(ul);
      root.append(sec);
    }
  }

  window.AGMenu = { IMG, THEME, price, priceLines, LIMITS, clean, slugify, render, str };
})();
