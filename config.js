/* إعدادات الاتصال بقاعدة البيانات.
   المفتاح anon عام بطبيعته (يظهر في المتصفح) والحماية الفعلية من RLS داخل القاعدة.
   لا تضع هنا مفتاح service_role أبدًا. */
window.AG_CONFIG = {
  SUPABASE_URL: "https://qamzupklcwwnkyqdkgnn.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFhbXp1cGtsY3d3bmt5cWRrZ25uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2ODQ0MjAsImV4cCI6MjExMjI2MDQyMH0.F-VmA2nxeVFOkzAll0yBGmKR9CAre_nTyibaO9cGaPo",
  SITE_URL: "",
  /* رابط صفحة الدفع من مزوّد الدفع (مثل https://store.lemonsqueezy.com/buy/xxxx). فارغ = الدفع غير مفعّل بعد. */
  CHECKOUT_URL: "",
  MENU_PRICE_LABEL: ""   /* مثال: "10$" — يُعرض للزبون فقط */
};
