// ضع بريدك الإلكتروني الحقيقي هنا.
const CONTACT_EMAIL = "you@example.com";

document.documentElement.classList.add("js");
document.getElementById("year").textContent = new Date().getFullYear();

// ظهور العناصر عند التمرير
const items = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  items.forEach((el) => io.observe(el));
} else {
  items.forEach((el) => el.classList.add("in"));
}

const form = document.getElementById("contact-form");
const note = document.getElementById("form-note");

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const missing = ["name", "email", "message"].filter((k) => !String(data.get(k)).trim());
  const emailOk = form.elements.email.checkValidity();

  ["name", "email", "message"].forEach((k) => form.elements[k].removeAttribute("aria-invalid"));
  if (missing.length || !emailOk) {
    missing.forEach((k) => form.elements[k].setAttribute("aria-invalid", "true"));
    if (!emailOk) form.elements.email.setAttribute("aria-invalid", "true");
    note.textContent = "فضلًا أدخل اسمك وبريدًا صحيحًا ورسالتك.";
    note.classList.add("error");
    return;
  }

  note.classList.remove("error");
  const subject = `استفسار: ${data.get("service")}`;
  const body = `${data.get("message")}\n\n— ${data.get("name")} (${data.get("email")})`;
  note.textContent = "جارٍ فتح تطبيق البريد…";
  window.location.href =
    `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
});
