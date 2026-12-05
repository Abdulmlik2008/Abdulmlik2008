"use strict";

// رقم واتساب بالصيغة الدولية (ليبيا +218) بدون + أو أصفار
const WA_NUMBER = "218925092782";
const waLink = (text) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

document.documentElement.classList.add("js");
document.getElementById("year").textContent = new Date().getFullYear();

// أزرار واتساب: كل عنصر فيه data-wa يفتح محادثة برسالة جاهزة
document.querySelectorAll("[data-wa]").forEach((el) => {
  el.href = waLink(el.dataset.wa);
  el.target = "_blank";
  el.rel = "noopener noreferrer";
});

/* ───────── تجهيز الحركة: العناوين كلمة كلمة، والعناصر تدخل بالتتابع ───────── */
const RISE = ".kicker, .lead, .section-sub, .cta-row, .about-copy p, .card, .methods li, .steps li";

function splitWords(el) {
  let i = 0;
  el.classList.add("head");
  [...el.childNodes].forEach((n) => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(" "); return; }
        const s = document.createElement("span");
        s.className = "w"; s.style.setProperty("--i", i++); s.textContent = part;
        frag.append(s);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1) {
      n.classList.add("w"); n.style.setProperty("--i", i++);
    }
  });
}

const views = document.querySelectorAll(".view");
views.forEach((v) => {
  v.querySelectorAll("h1, h2").forEach(splitWords);
  v.querySelectorAll(RISE).forEach((el) => {
    el.classList.add("reveal");
    const sibs = [...el.parentElement.children].filter((c) => c.matches(RISE));
    el.style.setProperty("--i", Math.max(0, sibs.indexOf(el)));
  });
});

/* ───────── عدّاد الأسعار ───────── */
function countUp(el) {
  const to = Number(el.dataset.to);
  if (calm || !to) { el.textContent = to; return; }
  const t0 = performance.now() + 500;
  el.textContent = "0";
  const step = (now) => {
    const p = Math.min(1, Math.max(0, (now - t0) / 1500));
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ───────── الظهور عند التمرير ───────── */
let io = null;
function observe(root) {
  const targets = root.querySelectorAll(".reveal, .head");
  if (!("IntersectionObserver" in window)) { targets.forEach((el) => el.classList.add("in")); return; }
  io = io || new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      e.target.querySelectorAll(".cnt").forEach(countUp);
      io.unobserve(e.target);
    });
  }, { threshold: 0.12 });
  targets.forEach((el) => { el.classList.remove("in"); io.observe(el); });
}

/* ───────── التنقل بين الأقسام الثلاثة (#about / #packages / #contact) ───────── */
const VIEWS = ["about", "packages", "contact"];
const tabs = document.querySelectorAll(".tabs a");
const main = document.getElementById("main");
const sweep = document.querySelector(".sweep");
let current = null;

function show(first) {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "about";
  if (name === current) return;
  current = name;
  views.forEach((v) => {
    const on = v.dataset.view === name;
    v.hidden = !on;
    v.classList.remove("enter");
    if (on) { void v.offsetWidth; v.classList.add("enter"); observe(v); }
  });
  tabs.forEach((t) => {
    if (t.dataset.view === name) t.setAttribute("aria-current", "page");
    else t.removeAttribute("aria-current");
  });
  if (!first) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  sweep.classList.remove("go"); void sweep.offsetWidth; sweep.classList.add("go");
  aim();
}
window.addEventListener("hashchange", () => show(false));

/* ───────── الخلفية المتحركة: نواة شبكية تدور حولها حلقات وغبار (منقولة من القالب) ───────── */
const cv = document.getElementById("fx");
const ctx = cv.getContext("2d");
let W = 0, H = 0, u = 1;
const core = { x: 0, y: 0, s: 1, a: 0 };
const tgt = { x: 0, y: 0, s: 1, a: 0 };
let kick = 0, ry = 0, rx = .5, mx = 0, my = 0;
const COL = ["#1f5a85", "#3f86b5"];
const PHI = 1.618;
const VS = [[0,1,PHI],[0,-1,PHI],[0,1,-PHI],[0,-1,-PHI],[1,PHI,0],[-1,PHI,0],[1,-PHI,0],[-1,-PHI,0],[PHI,0,1],[PHI,0,-1],[-PHI,0,1],[-PHI,0,-1]].map((v) => v.map((c) => c / 1.902));
const ES = [];
VS.forEach((a, p) => VS.forEach((b, q) => {
  if (q > p && Math.abs(Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]) - 1.0515) < .01) ES.push([p, q]);
}));
const RINGS = [[1.6, .32, .5, .9], [2.0, .46, -.35, -.6], [2.45, .24, 1.1, .4]];
let dust = [];

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  u = Math.max(.5, Math.min(W / 1920, H / 1080) * 1.2);
  const n = W < 820 ? 70 : 140;
  dust = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, z: .25 + Math.random() * .75, r: .6 + Math.random() * 1.8, v: (Math.random() - .5) * .22 }));
  aim();
  if (calm) { Object.assign(core, tgt); draw(0); }
}

// مكان النواة يتغير مع كل قسم، ونصفها خارج الإطار حتى لا تغطي النص
function aim() {
  if (!W) return;
  const small = W < 820;
  const spots = {
    about:    small ? { x: .5, y: .27, s: .85, a: 1 } : { x: .27, y: .5, s: 1.1, a: 1 },
    packages: { x: -.02, y: 1.05, s: 1.5, a: .4 },
    contact:  { x: 1.02, y: -.03, s: 1.5, a: .4 },
  };
  const t = spots[current] || spots.about;
  Object.assign(tgt, { x: t.x * W, y: t.y * H, s: t.s, a: t.a });
  kick = 1;
}

const rgba = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;

function wire(R, cx, cy, ay, ax, alpha, dots) {
  const P = VS.map((v) => {
    let x = v[0] * Math.cos(ay) + v[2] * Math.sin(ay), z = -v[0] * Math.sin(ay) + v[2] * Math.cos(ay);
    const y = v[1] * Math.cos(ax) - z * Math.sin(ax); z = v[1] * Math.sin(ax) + z * Math.cos(ax);
    const f = 3.2 / (3.2 - z);
    return [cx + x * R * f, cy + y * R * f, z];
  });
  ES.forEach(([p, q]) => {
    ctx.strokeStyle = rgba(COL[0], alpha * (.3 + .35 * ((P[p][2] + P[q][2]) / 2 + 1)));
    ctx.beginPath(); ctx.moveTo(P[p][0], P[p][1]); ctx.lineTo(P[q][0], P[q][1]); ctx.stroke();
  });
  if (dots) P.forEach((p) => {
    const a = alpha * (.45 + .4 * (p[2] + 1) / 2);
    ctx.fillStyle = rgba(COL[0], a * .22); ctx.beginPath(); ctx.arc(p[0], p[1], 11 * u, 0, 7); ctx.fill();
    ctx.fillStyle = rgba(COL[0], a); ctx.beginPath(); ctx.arc(p[0], p[1], 3.2 * u, 0, 7); ctx.fill();
  });
}

function draw(now) {
  const t = now / 1000;
  ["x", "y", "s", "a"].forEach((k) => { core[k] += (tgt[k] - core[k]) * .04; });
  kick *= .96; ry += .0035 + kick * .05; rx += .0012 + kick * .018;
  ctx.clearRect(0, 0, W, H);
  dust.forEach((d) => {
    d.x += d.v * d.z; if (d.x < -20) d.x = W + 20; if (d.x > W + 20) d.x = -20;
    const y = d.y + Math.sin(t * .3 + d.x * .01) * 8 * d.z;
    ctx.fillStyle = rgba(COL[d.r > 1.9 ? 1 : 0], .2 * d.z);
    ctx.beginPath(); ctx.arc(d.x + mx * 36 * d.z, y + my * 22 * d.z, d.r * d.z * Math.max(u, .8), 0, 7); ctx.fill();
  });
  const A = core.a * .75, R = 150 * u * core.s;
  const cx = core.x + mx * 22, cy = core.y + my * 14 + Math.sin(t * .8) * 10;
  if (A > .01) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 3.4);
    g.addColorStop(0, rgba(COL[1], .30 * A)); g.addColorStop(.3, rgba(COL[1], .11 * A)); g.addColorStop(1, rgba(COL[1], 0));
    ctx.fillStyle = g; ctx.fillRect(cx - R * 3.4, cy - R * 3.4, R * 6.8, R * 6.8);
    ctx.lineWidth = 1.6;
    RINGS.forEach(([r, sq, rot, sp], n) => {
      const a = rot + t * .05 * (n % 2 ? -1 : 1), ang = t * sp + n * 2;
      ctx.strokeStyle = rgba(COL[n === 1 ? 1 : 0], .42 * A);
      ctx.beginPath(); ctx.ellipse(cx, cy, R * r, R * r * sq, a, 0, 7); ctx.stroke();
      const ex = Math.cos(ang) * R * r, ey = Math.sin(ang) * R * r * sq;
      const bx = cx + ex * Math.cos(a) - ey * Math.sin(a), by = cy + ex * Math.sin(a) + ey * Math.cos(a);
      ctx.fillStyle = rgba(COL[0], .3 * A); ctx.beginPath(); ctx.arc(bx, by, 13 * u, 0, 7); ctx.fill();
      ctx.fillStyle = rgba(COL[0], .95 * A); ctx.beginPath(); ctx.arc(bx, by, 4.5 * u, 0, 7); ctx.fill();
    });
    ctx.lineWidth = 1.5; wire(R, cx, cy, ry, rx, A, true);
    ctx.lineWidth = 2.2; wire(R * .5, cx, cy, -ry * 1.6, rx * 1.3 + 1, A * 1.25, false);
    const h = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * .5);
    h.addColorStop(0, rgba(COL[1], .5 * A)); h.addColorStop(1, rgba(COL[1], 0));
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(cx, cy, R * .5, 0, 7); ctx.fill();
  }
  if (!calm) requestAnimationFrame(draw);
}

if (!calm) {
  addEventListener("pointermove", (e) => {
    mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5;
    document.documentElement.style.setProperty("--mx", mx.toFixed(3));
    document.documentElement.style.setProperty("--my", my.toFixed(3));
  });
}
addEventListener("resize", resize);

show(true);
resize();
if (!calm) { Object.assign(core, tgt); requestAnimationFrame(draw); }

/* ───────── نموذج التواصل: يُرسل عبر واتساب، مع تنظيف المدخلات ───────── */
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
