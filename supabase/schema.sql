-- ═══════════════════════════════════════════════════════════════
--  AG Studio — قاعدة بيانات لوحة الإدارة (Supabase / PostgreSQL)
--  الصقه كاملًا في: Supabase ▸ SQL Editor ▸ New query ▸ Run
--  آمن لإعادة التشغيل مرة ثانية (idempotent)، ولا يحذف بياناتك.
-- ═══════════════════════════════════════════════════════════════

-- ───────── 1) من هو الأدمن؟ جدول لا يقرؤه أحد عبر الـ API ─────────
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admin_users enable row level security;   -- بلا سياسات = مقفل بالكامل

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ───────── 2) الجداول ─────────
-- الطلبيات: تصل من الموقع (source = site) أو تُضاف يدويًا من واتساب (source = whatsapp)
create table if not exists public.orders (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  phone      text not null check (char_length(btrim(phone)) between 5 and 25),
  service    text not null check (char_length(btrim(service)) between 1 and 120),
  details    text not null default '' check (char_length(details) <= 1000),
  source     text not null default 'site' check (source in ('site', 'whatsapp')),
  status     text not null default 'new'  check (status in ('new', 'accepted', 'rejected'))
);

-- المشاريع (تحت التنفيذ): 1 قيد التفاهم، 2 قيد التنفيذ، 3 قيد التجربة، 4 تم التسليم
create table if not exists public.projects (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  order_id     uuid references public.orders (id) on delete set null,
  client_name  text not null check (char_length(btrim(client_name)) between 1 and 80),
  client_phone text not null default '' check (char_length(client_phone) <= 25),
  title        text not null check (char_length(btrim(title)) between 1 and 160),
  price        numeric(12, 2) check (price is null or price >= 0),
  currency     text not null default 'LYD' check (currency in ('LYD', 'USD')),
  stage        smallint not null default 1 check (stage between 1 and 4),
  notes        text not null default '' check (char_length(notes) <= 2000),
  started_at   date not null default current_date,
  delivered_at date
);

-- وصلات القبض: ثلاث مراحل دفع (1 عربون، 2 دفعة بدء العمل، 3 دفعة ما قبل التسليم)
create table if not exists public.payments (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  receipt_no bigint generated always as identity unique,
  project_id uuid not null references public.projects (id) on delete cascade,
  phase      smallint not null check (phase between 1 and 3),
  amount     numeric(12, 2) not null check (amount > 0),
  method     text not null check (method in ('cash', 'transfer')),
  paid_at    date not null default current_date,
  note       text not null default '' check (char_length(note) <= 300)
);

-- مصروفات الشركة (لحساب الربح والخسارة)
create table if not exists public.expenses (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title      text not null check (char_length(btrim(title)) between 1 and 160),
  amount     numeric(12, 2) not null check (amount > 0),
  currency   text not null default 'LYD' check (currency in ('LYD', 'USD')),
  category   text not null default 'other' check (char_length(category) <= 40),
  spent_at   date not null default current_date,
  project_id uuid references public.projects (id) on delete set null
);

-- الفواتير الصادرة (نسخة ثابتة من البيانات وقت الإصدار)
create sequence if not exists public.invoice_seq;
create table if not exists public.invoices (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  number     text not null unique
             default ('AG-' || to_char(now(), 'YY') || '-' || lpad(nextval('public.invoice_seq')::text, 4, '0')),
  kind       text not null check (kind in ('client', 'internal')),
  project_id uuid references public.projects (id) on delete set null,
  data       jsonb not null
);

create index if not exists orders_created_idx   on public.orders (created_at desc);
create index if not exists payments_project_idx on public.payments (project_id);
create index if not exists expenses_date_idx    on public.expenses (spent_at desc);

-- ───────── 3) حماية الطلبات العامة من الإغراق (Spam) ─────────
-- الزائر يقدر يضيف طلبًا فقط، وبحدّ أقصى: 8 كل دقيقة و60 كل ساعة.
create or replace function public.orders_throttle() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.source = 'site' then
    if (select count(*) from public.orders where source = 'site' and created_at > now() - interval '1 minute') >= 8
       or (select count(*) from public.orders where source = 'site' and created_at > now() - interval '1 hour') >= 60 then
      raise exception 'too_many_orders' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists orders_throttle on public.orders;
create trigger orders_throttle before insert on public.orders
  for each row execute function public.orders_throttle();

-- ───────── 4) الصلاحيات: إغلاق كل شيء ثم فتح الضروري فقط ─────────
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

grant select, insert, update, delete on public.orders, public.projects, public.payments,
                                        public.expenses, public.invoices to authenticated;
grant usage on sequence public.invoice_seq to authenticated;
grant insert on public.orders to anon;                       -- الزائر: إضافة طلب فقط، بلا قراءة

-- ───────── 5) سياسات الأمان على مستوى الصف (RLS) ─────────
alter table public.orders   enable row level security;
alter table public.projects enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.invoices enable row level security;

drop policy if exists "admin full access" on public.orders;
drop policy if exists "visitor can place order" on public.orders;
create policy "admin full access" on public.orders for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "visitor can place order" on public.orders for insert to anon
  with check (source = 'site' and status = 'new');

drop policy if exists "admin full access" on public.projects;
create policy "admin full access" on public.projects for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin full access" on public.payments;
create policy "admin full access" on public.payments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin full access" on public.expenses;
create policy "admin full access" on public.expenses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin full access" on public.invoices;
create policy "admin full access" on public.invoices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ───────── 7) منشئ القوائم الذاتي (Self-serve menus) ─────────
-- الزبون ينشئ مسودة (draft) كزائر بلا حساب، ولا تصير "paid" وتظهر للعامة إلا بعدما
-- يوافق المشرف على الحوالة من لوحة الإدارة (سياسة admin full access).
create table if not exists public.menus (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  slug       text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  title      text not null check (char_length(btrim(title)) between 1 and 80),
  contact    text not null default '' check (char_length(contact) <= 120),
  lang       text not null default 'ar' check (lang in ('ar', 'en')),
  currency   text not null default 'LYD' check (char_length(btrim(currency)) between 1 and 6),
  data       jsonb not null check (jsonb_typeof(data) = 'array' and pg_column_size(data) <= 40000),
  status     text not null default 'draft' check (status in ('draft', 'paid')),
  paid_at    timestamptz,
  order_ref  text not null default '' check (char_length(order_ref) <= 80),
  amount     numeric(12, 2),
  pay_currency text not null default '' check (char_length(pay_currency) <= 6)
);
create index if not exists menus_status_idx on public.menus (status, created_at desc);

-- حماية من إغراق المسودات: 10 كل دقيقة و100 كل ساعة
create or replace function public.menus_throttle() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.menus where created_at > now() - interval '1 minute') >= 10
     or (select count(*) from public.menus where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'too_many_menus' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists menus_throttle on public.menus;
create trigger menus_throttle before insert on public.menus
  for each row execute function public.menus_throttle();

-- الدفع بالتحويل المصرفي: draft (مسودة) ← pending (ضغط «تم التحويل») ← paid (وافق المشرف) أو rejected (رفض المشرف).
-- بيانات الزبون (الاسم، الهاتف، اسم المحل) تُحفظ دائمًا ولا تُحذف تلقائيًا، لأن المشرف يحتاجها.
alter table public.menus add column if not exists customer_name text not null default '' check (char_length(customer_name) <= 80);
alter table public.menus add column if not exists phone text not null default '' check (char_length(phone) <= 25);
alter table public.menus add column if not exists claims integer not null default 0;
alter table public.menus add column if not exists claimed_at timestamptz;
alter table public.menus add column if not exists decided_at timestamptz;
alter table public.menus drop constraint if exists menus_status_check;
alter table public.menus add constraint menus_status_check check (status in ('draft', 'pending', 'paid', 'rejected'));
drop function if exists public.purge_stale_menu_drafts();

-- ضغطة «تم التحويل»: من draft أو rejected إلى pending، بحدّ أدنى 10 ثوانٍ بين الضغطات.
-- تُستدعى بمعرّف القائمة (UUID عشوائي يعرفه صاحبها فقط) ولا تعمل على قائمة مدفوعة.
create or replace function public.claim_transfer(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.menus;
begin
  select * into r from public.menus where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if r.status = 'paid' then return jsonb_build_object('ok', true, 'status', 'paid', 'claims', r.claims); end if;
  if r.status = 'pending' then return jsonb_build_object('ok', true, 'status', 'pending', 'claims', r.claims); end if;
  if r.claimed_at is not null and r.claimed_at > now() - interval '10 seconds' then
    return jsonb_build_object('ok', false, 'error', 'too_fast');
  end if;
  update public.menus set status = 'pending', claims = claims + 1, claimed_at = now() where id = p_id
    returning * into r;
  return jsonb_build_object('ok', true, 'status', r.status, 'claims', r.claims);
end $$;

-- حالة القائمة للزبون (يرى الحالة وعدد المحاولات فقط)
create or replace function public.menu_status(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status', status, 'claims', claims, 'slug', slug) from public.menus where id = p_id),
                  jsonb_build_object('status', 'none'));
$$;
revoke all on function public.claim_transfer(uuid), public.menu_status(uuid) from public;
grant execute on function public.claim_transfer(uuid), public.menu_status(uuid) to anon, authenticated;

grant select, insert, update, delete on public.menus to authenticated;
-- الزائر: يضيف مسودة فقط (أعمدة محددة، لا يستطيع كتابة status أو الدفع) ويقرأ القوائم المدفوعة فقط (أعمدة عامة)
grant insert (id, slug, title, contact, lang, currency, data, customer_name, phone) on public.menus to anon;
grant select (slug, title, lang, currency, data, created_at) on public.menus to anon;

alter table public.menus enable row level security;
drop policy if exists "admin full access" on public.menus;
drop policy if exists "visitor can create draft" on public.menus;
drop policy if exists "public can read paid" on public.menus;
create policy "admin full access" on public.menus for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "visitor can create draft" on public.menus for insert to anon
  with check (status = 'draft' and paid_at is null and amount is null and claims = 0 and char_length(btrim(phone)) >= 5);
create policy "public can read paid" on public.menus for select to anon
  using (status = 'paid');

-- ═══════════════════════════════════════════════════════════════
--  8) آخر خطوة (بعد إنشاء حساب الأدمن من Authentication ▸ Users):
--  غيّر البريد أدناه إلى بريد الأدمن ثم شغّل السطر وحده:
--
--  insert into public.admin_users (user_id)
--  select id from auth.users where email = 'اسمك@ag-admin.app'
--  on conflict do nothing;
-- ═══════════════════════════════════════════════════════════════

-- 8) صور أصناف القوائم (حاوية عامة للقراءة، رفع الزائر مقيّد بالمسار والحجم والنوع)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images','menu-images', true, 150000, array['image/jpeg'])
on conflict (id) do update set public=true, file_size_limit=150000, allowed_mime_types=array['image/jpeg'];

drop policy if exists "visitor can upload menu image" on storage.objects;
create policy "visitor can upload menu image" on storage.objects for insert to anon
  with check (bucket_id = 'menu-images' and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9]{8,24}\.jpg$');

-- حدّ رفع الصور: 12 صورة لكل قائمة و200 صورة في الساعة للموقع كله (يمنع إغراق التخزين)
create or replace function public.menu_image_quota_ok(p_name text)
returns boolean language sql security definer set search_path = public, storage stable as $$
  select
    (select count(*) from storage.objects where bucket_id = 'menu-images' and name like split_part(p_name, '/', 1) || '/%') < 12
    and (select count(*) from storage.objects where bucket_id = 'menu-images' and created_at > now() - interval '1 hour') < 200;
$$;
revoke all on function public.menu_image_quota_ok(text) from public;
grant execute on function public.menu_image_quota_ok(text) to anon;

drop policy if exists "visitor can upload menu image" on storage.objects;
create policy "visitor can upload menu image" on storage.objects for insert to anon
  with check (bucket_id = 'menu-images'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9]{8,24}\.jpg$'
    and public.menu_image_quota_ok(name));

-- ═════════ 9) لون القائمة والشعار والتسعير وإضافة الأصناف والفاتورة ═════════
alter table public.menus add column if not exists theme text not null default '' check (theme = '' or theme ~ '^#[0-9a-f]{6}$');
alter table public.menus add column if not exists logo text not null default ''
  check (logo = '' or logo ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9]{8,24}\.jpg$');
alter table public.menus add column if not exists parent_id uuid references public.menus (id) on delete set null;
alter table public.menus add column if not exists amount_due numeric(12, 2) check (amount_due is null or (amount_due >= 0 and amount_due <= 100000));
alter table public.menus add column if not exists invoice_id uuid references public.invoices (id) on delete set null;
alter table public.menus drop constraint if exists menus_data_check;
alter table public.menus add constraint menus_data_check check (jsonb_typeof(data) = 'array' and pg_column_size(data) <= 150000);

-- أرقام الهاتف: نقارن بالأرقام فقط
create or replace function public.digits(t text) returns text language sql immutable as $$ select regexp_replace(coalesce(t, ''), '\D', '', 'g') $$;

-- طلب «إضافة أصناف» لا يقبله النظام إلا إذا طابق هاتف الطلب هاتف صاحب القائمة المدفوعة
create or replace function public.parent_phone_ok(p_parent uuid, p_phone text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.menus where id = p_parent and status = 'paid' and parent_id is null
                 and public.digits(phone) = public.digits(p_phone) and char_length(public.digits(phone)) >= 7);
$$;

-- سجل بحث الزبون برقم الهاتف (لتحديد المعدل)
create table if not exists public.menu_lookup_log (at timestamptz not null default now());
alter table public.menu_lookup_log enable row level security;

-- قوائم الزبون المدفوعة حسب رقم هاتفه: يعيد المعرّف والاسم والرابط فقط
create or replace function public.find_my_menus(p_phone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d text := public.digits(p_phone); r jsonb;
begin
  if char_length(d) < 9 then return '[]'::jsonb; end if;
  if (select count(*) from public.menu_lookup_log where at > now() - interval '1 minute') >= 20 then
    raise exception 'too_many_lookups' using errcode = 'P0001';
  end if;
  insert into public.menu_lookup_log default values;
  delete from public.menu_lookup_log where at < now() - interval '1 day';
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'slug', slug) order by created_at), '[]'::jsonb) into r
    from public.menus where status = 'paid' and parent_id is null and public.digits(phone) = d;
  return r;
end $$;

-- قائمة الزبون كاملة بمعرّفها (لتحميلها في المحرر عند «إضافة أصناف»)
create or replace function public.get_my_menu(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('id', id, 'slug', slug, 'title', title, 'lang', lang, 'currency', currency,
           'data', data, 'theme', theme, 'logo', logo, 'phone', phone, 'customer_name', customer_name)
         from public.menus where id = p_id and status = 'paid' and parent_id is null), jsonb_build_object('status', 'none'));
$$;

-- فاتورة الزبون بعد الموافقة (بمعرّف قائمته فقط)
create or replace function public.menu_invoice(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('number', i.number, 'created_at', i.created_at, 'data', i.data)
         from public.menus m join public.invoices i on i.id = m.invoice_id where m.id = p_id and m.status = 'paid'),
         jsonb_build_object('status', 'none'));
$$;

-- حالة القائمة تشمل الآن النوع والمبلغ
create or replace function public.menu_status(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('status', status, 'claims', claims, 'slug', slug, 'parent_id', parent_id, 'amount_due', amount_due)
                   from public.menus where id = p_id), jsonb_build_object('status', 'none'));
$$;

revoke all on function public.find_my_menus(text), public.get_my_menu(uuid), public.menu_invoice(uuid), public.parent_phone_ok(uuid, text) from public;
grant execute on function public.find_my_menus(text), public.get_my_menu(uuid), public.menu_invoice(uuid), public.parent_phone_ok(uuid, text) to anon, authenticated;

grant insert (id, slug, title, contact, lang, currency, data, customer_name, phone, theme, logo, parent_id, amount_due) on public.menus to anon;
grant select (slug, title, lang, currency, data, created_at, theme, logo) on public.menus to anon;

drop policy if exists "visitor can create draft" on public.menus;
create policy "visitor can create draft" on public.menus for insert to anon
  with check (status = 'draft' and paid_at is null and amount is null and claims = 0 and char_length(btrim(phone)) >= 5
              and invoice_id is null and (parent_id is null or public.parent_phone_ok(parent_id, phone)));
drop policy if exists "public can read paid" on public.menus;
create policy "public can read paid" on public.menus for select to anon using (status = 'paid' and parent_id is null);

-- حدّ الصور لكل قائمة: 40 (قائمة كبيرة + شعار)، و300 في الساعة للموقع كله
create or replace function public.menu_image_quota_ok(p_name text)
returns boolean language sql security definer set search_path = public, storage stable as $$
  select
    (select count(*) from storage.objects where bucket_id = 'menu-images' and name like split_part(p_name, '/', 1) || '/%') < 40
    and (select count(*) from storage.objects where bucket_id = 'menu-images' and created_at > now() - interval '1 hour') < 300;
$$;

-- ═════════════════════════════════════════════════════════════════════
--  10) مركز الموظفين والمهام (المكتب الافتراضي)
--  إضافات فقط: لا يغيّر الجداول القائمة. كل الجداول للمسؤول فقط (RLS) ولا شيء للزائر.
--  ملاحظة: يفترض أن الأقسام 1–9 أعلاه نُفّذت (يعتمد على orders وprojects وis_admin).
-- ═════════════════════════════════════════════════════════════════════

-- الأدوار/الموظفون: صف واحد لكل دور. الاسم فارغ حتى تضيفه من الواجهة (لا أسماء حقيقية هنا).
create table if not exists public.employees (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  role_key   text not null unique check (role_key in ('owner', 'web', 'cyber', 'ops', 'price_lists', 'hr', 'students')),
  title      text not null check (char_length(btrim(title)) between 1 and 80),
  name       text not null default '' check (char_length(name) <= 120),
  summary    text not null default '' check (char_length(summary) <= 600),
  duties     text not null default '' check (char_length(duties) <= 3000),
  policy     text not null default '' check (char_length(policy) <= 2000)
);

-- المهام
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  title       text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  order_id    uuid references public.orders (id) on delete set null,
  project_id  uuid references public.projects (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null,
  due_date    date,
  priority    text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  -- «متأخرة» ليست حالة مخزّنة: تُحسب من due_date (انظر الواجهة)
  status      text not null default 'new' check (status in ('new', 'in_progress', 'waiting_info', 'in_review', 'completed')),
  waiting_for text not null default '' check (char_length(waiting_for) <= 1000),
  review_note text not null default '' check (char_length(review_note) <= 2000),
  reply_draft text not null default '' check (char_length(reply_draft) <= 2000),   -- مسودة رد للزبون: لا تُرسل تلقائيًا أبدًا
  completed_at timestamptz,
  -- تفويض مالك النظام (يُفرض على مهام الأمن السيبراني)
  auth_confirmed_at timestamptz,
  auth_scope  text not null default '' check (char_length(auth_scope) <= 500),
  auth_note   text not null default '' check (char_length(auth_note) <= 1000),
  created_by  uuid default auth.uid()
);
create index if not exists tasks_status_due_idx on public.tasks (status, due_date);
create index if not exists tasks_order_idx      on public.tasks (order_id);
create index if not exists tasks_employee_idx   on public.tasks (employee_id);

-- سجل التحديثات (للإضافة فقط: لا تعديل ولا حذف إلا بحذف المهمة نفسها)
create table if not exists public.task_updates (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  task_id         uuid not null references public.tasks (id) on delete cascade,
  actor           uuid default auth.uid(),
  for_employee_id uuid references public.employees (id) on delete set null,  -- «نيابةً عن» (الموظفون بلا حسابات)
  kind            text not null check (kind in ('created', 'status', 'assignee', 'priority', 'due', 'title', 'authorization', 'note', 'review', 'link', 'file')),
  from_value      text not null default '' check (char_length(from_value) <= 300),
  to_value        text not null default '' check (char_length(to_value) <= 300),
  note            text not null default '' check (char_length(note) <= 2000)
);
create index if not exists task_updates_task_idx on public.task_updates (task_id, created_at);

-- روابط وملفات وتسليمات نهائية ومعالم المهمة
create table if not exists public.task_items (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  task_id      uuid not null references public.tasks (id) on delete cascade,
  kind         text not null check (kind in ('link', 'file', 'deliverable', 'milestone')),
  title        text not null check (char_length(btrim(title)) between 1 and 160),
  url          text not null default '' check (url = '' or (url ~* '^https?://[^[:space:]]+$' and char_length(url) <= 500)),
  storage_path text not null default '' check (storage_path = '' or storage_path ~ '^tasks/[0-9a-f-]{36}/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$'),
  file_name    text not null default '' check (char_length(file_name) <= 200),
  mime         text not null default '' check (char_length(mime) <= 100),
  size_bytes   bigint check (size_bytes is null or size_bytes >= 0),
  due_date     date,
  done         boolean not null default false,
  note         text not null default '' check (char_length(note) <= 1000)
);
create index if not exists task_items_task_idx on public.task_items (task_id);

-- نتائج الفحص الأمني وتتبّع المعالجة
create table if not exists public.task_findings (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  task_id        uuid not null references public.tasks (id) on delete cascade,
  title          text not null check (char_length(btrim(title)) between 1 and 160),
  severity       text not null default 'medium' check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  description    text not null default '' check (char_length(description) <= 2000),
  recommendation text not null default '' check (char_length(recommendation) <= 2000),
  remediation    text not null default 'open' check (remediation in ('open', 'in_progress', 'fixed', 'accepted'))
);
create index if not exists task_findings_task_idx on public.task_findings (task_id);

-- ملفات مرجعية للأقسام (قوالب، أمثلة، سياسات). تُعرض فقط في الأقسام المذكورة في role_keys.
create table if not exists public.reference_files (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  title         text not null check (char_length(btrim(title)) between 1 and 160),
  description   text not null default '' check (char_length(description) <= 600),
  kind          text not null default 'other' check (kind in ('template', 'example', 'policy', 'other')),
  role_keys     text[] not null default '{}'
                check (role_keys <@ array['owner', 'web', 'cyber', 'ops', 'price_lists', 'hr', 'students']::text[]),
  customer_data boolean not null default false,   -- يحوي بيانات/أعمال زبون: يُعرض بشارة خصوصية
  storage_path  text not null check (storage_path ~ '^refs/[0-9a-f-]{36}(\.[a-z0-9]{1,8})?$'),
  file_name     text not null default '' check (char_length(file_name) <= 200),
  mime          text not null default '' check (char_length(mime) <= 100),
  size_bytes    bigint check (size_bytes is null or size_bytes >= 0)
);

-- ───────── الأدوار السبعة (إعدادات لا بيانات أشخاص؛ لا تُستبدل عند إعادة التشغيل) ─────────
insert into public.employees (role_key, title, summary, duties, policy) values
('owner', 'المالك / المدير',
 'يشرف على العمل والنتائج.',
 E'يوزّع الطلبات والمهام الواردة على الموظفين.\nيراجع النتائج النهائية ويعتمدها أو يطلب تعديلها.\nيطّلع على كل الموظفين والطلبات والمهام والتقارير.', ''),
('web', 'تطوير وإدارة المواقع',
 'يبني المواقع ويجهّزها ويشغّلها بحسب المعلومات والبيانات المقدَّمة.',
 E'يبني الموقع ويجهّزه ويشغّله بحسب المعلومات والبيانات المقدَّمة.\nيستعين بالقوالب والمشاريع السابقة كمرجع لسير العمل.\nيحدّث حالة المهمة ويحدد المعلومات أو الملفات الناقصة لإنهاء العمل.', ''),
('cyber', 'الأمن السيبراني',
 'يقيّم المواقع والأنظمة المصرَّح للشركة باختبارها.',
 E'يقيّم المواقع والأنظمة المصرَّح للشركة باختبارها فقط.\nيوثّق النتائج والمخاطر والتوصيات.\nيتابع المعالجة حتى الإغلاق.',
 'لا يُنفَّذ أي تقييم أو اختبار أمني إلا بتفويض صريح من مالك النظام. سجّل نطاق التفويض وتاريخه في المهمة قبل البدء؛ ولن يسمح النظام ببدء مهمة أمنية بدونه.'),
('ops', 'العمليات والإدارة',
 'ينظّم العمل اليومي والعمليات الروتينية.',
 E'ينظّم العمل اليومي والعمليات الروتينية.\nيدير جداول Excel والبيانات التشغيلية والمواعيد.\nينسّق بين أعضاء الفريق.', ''),
('price_lists', 'قوائم الأسعار',
 'ينشئ قوائم الأسعار وينظّمها ويحدّثها.',
 E'ينشئ قوائم الأسعار وينظّمها ويحدّثها.\nيستعين بالقالب والأمثلة السابقة كمرجع.\nيعرض تاريخ آخر تحديث ويدعم المراجعة والاعتماد.', ''),
('hr', 'الموارد البشرية',
 'يتابع أداء الفريق وتقدّم المهام من البيانات المسجّلة في النظام.',
 E'يتابع أداء الفريق وتقدّم المهام اعتمادًا على البيانات المسجّلة في النظام فقط.\nيُعدّ تقارير يومية وأسبوعية عن المنجز والمتأخر والمعوّقات.', ''),
('students', 'مشاريع الطلاب',
 'ينظّم طلبات مشاريع الطلاب ومراحلها وجداولها وتسليماتها.',
 E'ينظّم طلبات مشاريع الطلاب ومراحلها وجداولها وتسليماتها.\nيلتزم بمتطلبات النزاهة الأكاديمية وسياسات الشركة.',
 'النزاهة الأكاديمية: نقدّم تنظيمًا وإرشادًا ودعمًا تعليميًا ولا نسلّم عملًا يُقدَّم على أنه من إنجاز الطالب بما يخالف لوائح جامعته. راجع سياسات الشركة قبل قبول أي مشروع.')
on conflict (role_key) do nothing;

-- ───────── تحديث التواريخ + فرض بوابة التفويض الأمني قبل الحفظ ─────────
create or replace function public.tasks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare rk text;
begin
  new.updated_at := now();
  if new.status = 'completed' then
    new.completed_at := coalesce(new.completed_at, now());
  else
    new.completed_at := null;
  end if;
  -- مهام الأمن السيبراني: لا تبدأ ولا تُراجَع ولا تكتمل بلا تفويض مسجَّل من مالك النظام
  if new.employee_id is not null and new.status in ('in_progress', 'in_review', 'completed') then
    select role_key into rk from public.employees where id = new.employee_id;
    if rk = 'cyber' and (new.auth_confirmed_at is null or char_length(btrim(new.auth_scope)) = 0) then
      raise exception 'authorization_required' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists tasks_before on public.tasks;
create trigger tasks_before before insert or update on public.tasks
  for each row execute function public.tasks_before();

-- ───────── سجل التحديثات التلقائي: من غيّر ماذا ومتى (بهوية المستخدم من الجلسة) ─────────
create or replace function public.tasks_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare a text; b text;
begin
  if tg_op = 'INSERT' then
    insert into public.task_updates (task_id, kind, to_value) values (new.id, 'created', left(new.title, 300));
    return new;
  end if;
  if new.status is distinct from old.status then
    insert into public.task_updates (task_id, kind, from_value, to_value) values (new.id, 'status', old.status, new.status);
  end if;
  if new.employee_id is distinct from old.employee_id then
    select title into a from public.employees where id = old.employee_id;
    select title into b from public.employees where id = new.employee_id;
    insert into public.task_updates (task_id, kind, from_value, to_value) values (new.id, 'assignee', coalesce(a, ''), coalesce(b, ''));
  end if;
  if new.priority is distinct from old.priority then
    insert into public.task_updates (task_id, kind, from_value, to_value) values (new.id, 'priority', old.priority, new.priority);
  end if;
  if new.due_date is distinct from old.due_date then
    insert into public.task_updates (task_id, kind, from_value, to_value) values (new.id, 'due', coalesce(old.due_date::text, ''), coalesce(new.due_date::text, ''));
  end if;
  if new.title is distinct from old.title then
    insert into public.task_updates (task_id, kind, from_value, to_value) values (new.id, 'title', left(old.title, 300), left(new.title, 300));
  end if;
  if new.auth_confirmed_at is distinct from old.auth_confirmed_at or new.auth_scope is distinct from old.auth_scope then
    insert into public.task_updates (task_id, kind, to_value, note) values (new.id, 'authorization', case when new.auth_confirmed_at is null then 'revoked' else 'confirmed' end, left(new.auth_scope, 300));
  end if;
  return new;
end $$;
drop trigger if exists tasks_audit on public.tasks;
create trigger tasks_audit after insert or update on public.tasks
  for each row execute function public.tasks_audit();

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists employees_touch on public.employees;
create trigger employees_touch before update on public.employees for each row execute function public.touch_updated_at();
drop trigger if exists task_findings_touch on public.task_findings;
create trigger task_findings_touch before update on public.task_findings for each row execute function public.touch_updated_at();

-- ───────── مراجعة المالك: اعتماد أو طلب تعديل (ذرّية، للمسؤول فقط، من حالة «قيد المراجعة» فقط) ─────────
create or replace function public.review_task(p_id uuid, p_decision text, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tasks; n text := left(coalesce(btrim(p_note), ''), 2000);
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_decision not in ('approve', 'revise') then raise exception 'bad_decision' using errcode = 'P0001'; end if;
  select * into t from public.tasks where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if t.status <> 'in_review' then raise exception 'not_in_review' using errcode = 'P0001'; end if;
  if p_decision = 'revise' and n = '' then raise exception 'note_required' using errcode = 'P0001'; end if;
  update public.tasks
     set status = case when p_decision = 'approve' then 'completed' else 'in_progress' end, review_note = n
   where id = p_id returning * into t;
  insert into public.task_updates (task_id, kind, to_value, note) values (p_id, 'review', p_decision, n);
  return jsonb_build_object('ok', true, 'status', t.status);
end $$;
revoke all on function public.review_task(uuid, text, text) from public;
grant execute on function public.review_task(uuid, text, text) to authenticated;
revoke all on function public.tasks_before(), public.tasks_audit(), public.touch_updated_at() from public;

-- ───────── الصلاحيات وRLS: للمسؤول فقط، ولا شيء للزائر (anon) ─────────
grant select, update on public.employees to authenticated;
grant select, insert, update, delete on public.tasks, public.task_items, public.task_findings, public.reference_files to authenticated;
grant select, insert on public.task_updates to authenticated;

alter table public.employees       enable row level security;
alter table public.tasks           enable row level security;
alter table public.task_updates    enable row level security;
alter table public.task_items      enable row level security;
alter table public.task_findings   enable row level security;
alter table public.reference_files enable row level security;

drop policy if exists "admin full access" on public.employees;
create policy "admin full access" on public.employees for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full access" on public.tasks;
create policy "admin full access" on public.tasks for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full access" on public.task_updates;
create policy "admin full access" on public.task_updates for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full access" on public.task_items;
create policy "admin full access" on public.task_items for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full access" on public.task_findings;
create policy "admin full access" on public.task_findings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full access" on public.reference_files;
create policy "admin full access" on public.reference_files for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ───────── حاوية الملفات الخاصة (مراجع الأقسام وملفات المهام): بلا قراءة عامة، المسؤول فقط ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-files', 'staff-files', false, 20971520, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/html', 'text/plain', 'text/csv',
  'application/zip', 'application/json', 'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public = false, file_size_limit = 20971520, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "admin staff files" on storage.objects;
create policy "admin staff files" on storage.objects for all to authenticated
  using (bucket_id = 'staff-files' and public.is_admin())
  with check (bucket_id = 'staff-files' and public.is_admin());
