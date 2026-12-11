"use strict";
/* ورقة فاتورة القائمة (للزبون في /create وللمشرف في لوحة الإدارة). نصوص فقط عبر textContent. */
(() => {
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const pad = (n) => String(n).padStart(2, "0");
  const money = (v, c) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + (c === "LYD" || !c ? "د.ل" : c);
  const fmt = (iso) => { const d = new Date(iso); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear(); };

  function stamp(kind, big, rot, iso) {
    const w = el("div", "stamp" + (big ? " lg" : "") + (rot ? " " + rot : ""));
    const i = el("img"); i.src = "/assets/stamp-" + kind + ".png?v=9"; i.alt = "";
    w.append(i);
    if (kind === "original") {
      const d = new Date(iso);
      const mon = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][d.getMonth()];
      const sd = el("div", "sdate");
      sd.append(el("span", "en", "DATE: " + pad(d.getDate()) + " / " + mon + " / " + d.getFullYear()),
        el("span", "ar", "التاريخ: " + pad(d.getDate()) + " / " + pad(d.getMonth() + 1) + " / " + d.getFullYear()));
      w.append(sd);
    }
    return w;
  }

  /* inv = { number, created_at, data } */
  function build(inv) {
    const d = inv.data || {}, m = d.menu || {}, c = (d.totals && d.totals.currency) || "LYD";
    const sheet = el("div", "sheet");
    const head = el("div", "sh-head");
    const brand = el("div", "sh-brand");
    const logo = el("img"); logo.src = "/assets/mark.png?v=9"; logo.alt = "";
    const bt = el("div"); bt.append(el("b", null, "AG Studio"), el("span", null, "Elgumati Studio"), el("div", null, "0925092782 · agelgumatistudio2026@gmail.com"));
    brand.append(logo, bt);
    const meta = el("div", "sh-meta");
    const no = el("div"); no.append("رقم: ", el("span", "no", inv.number || ""));
    meta.append(el("h2", null, "فاتورة"), no, el("div", null, "التاريخ: " + fmt(d.issued_on || inv.created_at)));
    head.append(brand, meta);

    const cols = el("div", "sh-cols");
    const b1 = el("div", "sh-box"); b1.append(el("h4", null, "بيانات الزبون"), el("p", null, (d.client && d.client.name) || ""), Object.assign(el("small", null, (d.client && d.client.phone) || ""), { dir: "ltr" }));
    const b2 = el("div", "sh-box"); b2.append(el("h4", null, m.kind === "addon" ? "إضافة أصناف إلى القائمة" : "قائمة جديدة"), el("p", null, m.title || ""), Object.assign(el("small", null, m.slug ? "/m/" + m.slug : ""), { dir: "ltr" }));
    cols.append(b1, b2);

    const table = el("table", "sh-table");
    const th = el("tr"); th.append(el("th", null, "البند"), el("th", null, "المبلغ"));
    const thead = el("thead"); thead.append(th);
    const tb = el("tbody");
    for (const l of m.lines || []) {
      const tr = el("tr"); tr.append(el("td", null, l.label), el("td", "n", money(l.amount, c)));
      tb.append(tr);
    }
    table.append(thead, tb);

    const row = el("div", "sh-sumrow");
    const sum = el("div", "sh-sum");
    const t1 = el("div"); t1.append(el("span", null, "الإجمالي"), el("bdi", null, money(d.totals.paid, c)));
    const t2 = el("div", "ok"); t2.append(el("span", null, "الحالة"), el("span", null, "خالص كامل"));
    sum.append(t1, t2);
    const stamps = el("div", "sh-stamps");
    stamps.append(stamp("paid", false, "r1"), stamp("original", true, "r2", d.issued_on || inv.created_at));
    row.append(sum, stamps);

    const foot = el("div", "sh-foot");
    const ul = el("ul");
    for (const [k, v] of [["موقعنا: ", location.host], ["تيك توك: ", "@ag.studio72"], ["إنستغرام: ", "@ag_studio.2027"], ["هاتف / واتساب: ", "0925092782"]]) {
      const li = el("li"); li.append(el("b", null, k), el("span", null, v)); ul.append(li);
    }
    const q = el("div", "sh-qr"); q.append(ul); foot.append(q);

    sheet.append(head, cols, table, row, foot, el("div", "sh-thanks", "شكرًا لثقتكم بـ AG Studio — نكون معكم إلى آخر نقطة."));
    return sheet;
  }
  window.AGInvoice = { build };
})();
