"use strict";

// رقم واتساب بالصيغة الدولية (ليبيا +218) بدون + أو أصفار
const WA_NUMBER = "218925092782";
const waLink = (text) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;

document.documentElement.classList.add("js");
document.getElementById("year").textContent = new Date().getFullYear();

// أزرار واتساب: كل عنصر فيه data-wa يفتح محادثة برسالة جاهزة
document.querySelectorAll("[data-wa]").forEach((el) => {
  el.href = waLink(el.dataset.wa);
  el.target = "_blank";
  el.rel = "noopener noreferrer";
});

// التنقل بين الأقسام الثلاثة عبر الرابط (#about / #packages / #contact)
const VIEWS = ["about", "packages", "contact"];
const views = document.querySelectorAll(".view");
const tabs = document.querySelectorAll(".tabs a");
const main = document.getElementById("main");

function show(first) {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "about";
  views.forEach((v) => { v.hidden = v.dataset.view !== name; });
  tabs.forEach((t) => {
    if (t.dataset.view === name) t.setAttribute("aria-current", "page");
    else t.removeAttribute("aria-current");
  });
  document.querySelectorAll(`#view-${name} .reveal`).forEach((el) => el.classList.add("in"));
  if (!first) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  observe();
}

// ظهور العناصر عند التمرير
let io = null;
function observe() {
  if (!("IntersectionObserver" in window)) {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in"));
    return;
  }
  io = io || new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll(".view:not([hidden]) .reveal:not(.in)").forEach((el) => io.observe(el));
}

window.addEventListener("hashchange", () => show(false));
show(true);

// نموذج التواصل: يُرسل عبر واتساب، مع تنظيف المدخلات ومنع الإرسال الفارغ
const form = document.getElementById("contact-form");
const note = document.getElementById("form-note");
const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f]+/g, " ").trim();

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = clean(form.elements.name.value).slice(0, 80);
  const service = clean(form.elements.service.value);
  const message = clean(form.elements.message.value).slice(0, 1000);

  ["name", "message"].forEach((k) => form.elements[k].removeAttribute("aria-invalid"));
  if (!name || !message) {
    if (!name) form.elements.name.setAttribute("aria-invalid", "true");
    if (!message) form.elements.message.setAttribute("aria-invalid", "true");
    note.textContent = "فضلًا أدخل اسمك ورسالتك.";
    note.classList.add("error");
    return;
  }
  note.classList.remove("error");
  note.textContent = "جارٍ فتح واتساب…";
  window.open(waLink(`مرحبًا AG Studio، أنا ${name}.\nالخدمة: ${service}\n${message}`), "_blank", "noopener,noreferrer");
});
