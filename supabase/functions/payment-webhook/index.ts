// تأكيد الدفع تلقائيًا: يستقبل Webhook من مزوّد الدفع (مهيّأ لـ Lemon Squeezy)،
// يتحقق من التوقيع HMAC-SHA256، ثم يحوّل القائمة من draft إلى paid.
// النشر:  supabase functions deploy payment-webhook --no-verify-jwt
// الأسرار (كلها مطلوبة): supabase secrets set WEBHOOK_SECRET=... MIN_AMOUNT_CENTS=500 EXPECTED_VARIANT_ID=123
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const enc = new TextEncoder();

async function hmacHex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const reply = (status: number, msg: string) => new Response(msg, { status });

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "method not allowed");
  const secret = Deno.env.get("WEBHOOK_SECRET");
  if (!secret) return reply(500, "not configured");

  const raw = await req.text();
  const given = (req.headers.get("x-signature") ?? "").toLowerCase();
  if (!safeEqual(given, await hmacHex(secret, raw))) return reply(401, "bad signature");

  let evt: any;
  try { evt = JSON.parse(raw); } catch { return reply(400, "bad json"); }

  // نعالج فقط الطلب المدفوع. أي حدث آخر نرد عليه 200 كي لا يعيد المزوّد المحاولة.
  if (evt?.meta?.event_name !== "order_created") return reply(200, "ignored");
  const attrs = evt?.data?.attributes ?? {};
  if (attrs.status !== "paid") return reply(200, "not paid");

  const menuId = String(evt?.meta?.custom_data?.menu_id ?? "");
  if (!UUID.test(menuId)) return reply(200, "no menu_id");

  // fail closed: without both secrets we never confirm a payment
  const variant = Deno.env.get("EXPECTED_VARIANT_ID");
  const minCents = Number(Deno.env.get("MIN_AMOUNT_CENTS"));
  if (!variant || !Number.isFinite(minCents) || minCents <= 0) return reply(500, "not configured");
  if (String(attrs.first_order_item?.variant_id ?? "") !== variant) return reply(200, "other product");
  if (!(Number(attrs.total) >= minCents)) return reply(200, "amount too low");

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { error } = await sb.from("menus").update({
    status: "paid",
    paid_at: new Date().toISOString(),
    order_ref: String(evt?.data?.id ?? "").slice(0, 80),
    amount: Number(attrs.total ?? 0) / 100,
    pay_currency: String(attrs.currency ?? "").slice(0, 6),
  }).eq("id", menuId).eq("status", "draft");

  // خطأ قاعدة بيانات → 500 ليعيد المزوّد المحاولة. التكرار آمن لأن التحديث مشروط بـ draft.
  if (error) return reply(500, "db error");
  return reply(200, "ok");
});
