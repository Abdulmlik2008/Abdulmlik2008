// Set this to your real email address.
const CONTACT_EMAIL = "you@example.com";

document.getElementById("year").textContent = new Date().getFullYear();

const form = document.getElementById("contact-form");
const note = document.getElementById("form-note");

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const missing = ["name", "email", "message"].filter((k) => !String(data.get(k)).trim());

  for (const field of form.elements) field.removeAttribute?.("aria-invalid");
  if (missing.length || !form.elements.email.checkValidity()) {
    missing.forEach((k) => form.elements[k].setAttribute("aria-invalid", "true"));
    if (!form.elements.email.checkValidity()) form.elements.email.setAttribute("aria-invalid", "true");
    note.textContent = "Please fill in your name, a valid email and a message.";
    note.classList.add("error");
    return;
  }

  note.classList.remove("error");
  const subject = `Enquiry: ${data.get("service")}`;
  const body = `${data.get("message")}\n\n— ${data.get("name")} (${data.get("email")})`;
  note.textContent = "Opening your email app…";
  window.location.href =
    `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
});
