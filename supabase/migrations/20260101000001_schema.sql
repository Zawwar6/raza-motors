-- Raza Motors Management System — core schema
-- Inventory model: products (identity) -> partner_inventory (per-partner stock line)
--                  -> godown_inventory (per-godown stock bucket for that line).
create extension if not exists pg_trgm with schema extensions;

create or replace function public.app_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Karachi')::date $$;

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'operator' check (role in ('admin','operator')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)),
          case when exists (select 1 from public.profiles) then 'operator' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- partners / vendors / godowns
create table public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index partners_name_uq on public.partners (lower(btrim(name)));

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text, phone text, email text, address text, notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index vendors_name_uq on public.vendors (lower(btrim(name)));

create table public.godowns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index godowns_name_uq on public.godowns (lower(btrim(name)));

-- ---------------------------------------------------------------- products & inventory
-- A product is identified by Item Code + Brand + Type + Genuine Type/Number.
-- The SAME item code may therefore exist many times. Partner is part of the
-- inventory record identity (partner_inventory), exactly as the business defined it.
-- ID/OD/WT/TH are text so original Excel values are preserved untouched.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  item_code text not null,
  description text,
  brand text,
  gen_number text,
  type text,
  size_id text, size_od text, size_wt text, size_th text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index products_identity_uq on public.products (
  lower(btrim(item_code)), lower(btrim(coalesce(brand,''))),
  lower(btrim(coalesce(type,''))), lower(btrim(coalesce(gen_number,''))));
create index products_item_code_trgm on public.products using gin (item_code extensions.gin_trgm_ops);
create index products_gen_norm_trgm on public.products using gin
  ((regexp_replace(lower(coalesce(gen_number,'')),'[^a-z0-9]','','g')) extensions.gin_trgm_ops);
create index products_desc_trgm on public.products using gin (description extensions.gin_trgm_ops);

create table public.partner_inventory (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  partner_id uuid not null references public.partners(id) on delete restrict,
  part2 text,
  rate numeric(14,2) not null default 0 check (rate >= 0),
  cost numeric(14,2) not null default 0 check (cost >= 0),
  quantity integer not null default 0 check (quantity >= 0),   -- SHOP stock bucket
  shop_location text,
  vendor_id uuid references public.vendors(id) on delete set null,
  min_stock integer not null default 10 check (min_stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, partner_id)
);
create index pi_partner_idx on public.partner_inventory (partner_id);
create index pi_vendor_idx on public.partner_inventory (vendor_id);
create index pi_part2_trgm on public.partner_inventory using gin
  ((regexp_replace(lower(coalesce(part2,'')),'[^a-z0-9]','','g')) extensions.gin_trgm_ops);
create index pi_part2_raw_trgm on public.partner_inventory using gin (part2 extensions.gin_trgm_ops);

create table public.godown_inventory (
  id uuid primary key default gen_random_uuid(),
  partner_inventory_id uuid not null references public.partner_inventory(id) on delete restrict,
  godown_id uuid not null references public.godowns(id) on delete restrict,
  quantity integer not null default 0 check (quantity >= 0),   -- GODOWN stock bucket
  location text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (partner_inventory_id, godown_id)
);

-- ---------------------------------------------------------------- customers
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text, email text, address text, notes text,
  is_walk_in boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index customers_one_walkin on public.customers (is_walk_in) where is_walk_in;
create index customers_name_trgm on public.customers using gin (name extensions.gin_trgm_ops);
create index customers_phone_idx on public.customers (phone);

-- ---------------------------------------------------------------- sales
create table public.invoice_counters (year int primary key, last_number int not null);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  customer_id uuid not null references public.customers(id) on delete restrict,
  sale_date date not null default public.app_today(),
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0 check (discount >= 0),
  total numeric(14,2) not null default 0,
  amount_paid numeric(14,2) not null default 0,
  balance numeric(14,2) not null default 0,
  payment_method text,
  payment_status text not null default 'unpaid' check (payment_status in ('paid','partial','unpaid')),
  status text not null default 'completed' check (status in ('completed','cancelled')),
  notes text,
  idempotency_key text unique,
  cancelled_at timestamptz, cancelled_by uuid, cancel_reason text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sales_date_idx on public.sales (sale_date);
create index sales_customer_idx on public.sales (customer_id);

-- Items snapshot description/prices/cost so history never changes when products do.
-- partner_id is INTERNAL ONLY and is never exposed on the customer invoice.
create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  partner_inventory_id uuid not null references public.partner_inventory(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  partner_id uuid not null references public.partners(id) on delete restrict,
  stock_location text not null check (stock_location in ('shop','godown')),
  godown_id uuid references public.godowns(id) on delete restrict,
  item_code text not null, description text, brand text, type text, gen_number text,
  quantity integer not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0 check (discount >= 0),
  line_total numeric(14,2) not null,
  allocated_discount numeric(14,2) not null default 0,
  net_amount numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create index sale_items_sale_idx on public.sale_items (sale_id);
create index sale_items_pi_idx on public.sale_items (partner_inventory_id);
create index sale_items_partner_idx on public.sale_items (partner_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  method text not null,
  reference text, note text,
  paid_at timestamptz not null default now(),
  voided_at timestamptz, void_reason text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index payments_sale_idx on public.payments (sale_id);
create index payments_paid_idx on public.payments (paid_at);

-- ---------------------------------------------------------------- stock movements (audit trail of every stock change)
create table public.stock_movements (
  id bigint generated always as identity primary key,
  partner_inventory_id uuid not null references public.partner_inventory(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  partner_id uuid not null references public.partners(id) on delete restrict,
  location_type text not null check (location_type in ('shop','godown')),
  godown_id uuid references public.godowns(id) on delete restrict,
  movement_type text not null check (movement_type in
    ('stock_in','stock_out','adjustment','sale','sale_reversal','transfer_in','transfer_out','import')),
  quantity integer not null check (quantity <> 0),            -- signed change
  balance_after integer not null,
  reference_type text, reference_id uuid,
  vendor_id uuid references public.vendors(id) on delete set null,
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index sm_pi_idx on public.stock_movements (partner_inventory_id);
create index sm_created_idx on public.stock_movements (created_at desc);
create index sm_ref_idx on public.stock_movements (reference_id);

-- ---------------------------------------------------------------- expenses
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index expense_categories_name_uq on public.expense_categories (lower(btrim(name)));

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category_id uuid references public.expense_categories(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  expense_date date not null default public.app_today(),
  payment_method text,
  description text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_date_idx on public.expenses (expense_date);

-- ---------------------------------------------------------------- settings
create table public.shop_settings (
  id int primary key default 1 check (id = 1),
  shop_name text not null default 'Raza Motors',
  address text, phone text, email text,
  invoice_footer text default 'Thank you for your business.',
  invoice_prefix text not null default 'RM',
  currency text not null default 'PKR',
  payment_methods jsonb not null default '["Cash","Bank Transfer","Easypaisa","JazzCash","Cheque"]',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- excel imports & audit
create table public.excel_imports (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  duplicate_strategy text not null,
  total_rows integer not null default 0,
  success_rows integer not null default 0,
  failed_rows integer not null default 0,
  skipped_rows integer not null default 0,
  mapping jsonb,
  original_rows jsonb,          -- untouched copy of every uploaded row
  imported_by uuid, imported_by_name text,
  created_at timestamptz not null default now()
);
create table public.excel_import_errors (
  id bigint generated always as identity primary key,
  import_id uuid not null references public.excel_imports(id) on delete cascade,
  row_number integer, message text not null, row_data jsonb,
  created_at timestamptz not null default now()
);
create index eie_import_idx on public.excel_import_errors (import_id);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid, action text not null, entity text, entity_id text, details jsonb,
  created_at timestamptz not null default now()
);
create index audit_created_idx on public.audit_logs (created_at desc);

-- ---------------------------------------------------------------- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['profiles','partners','vendors','godowns','products','partner_inventory',
    'godown_inventory','customers','sales','expenses','shop_settings'] loop
    execute format('create trigger trg_%1$s_updated before update on public.%1$s
      for each row execute function public.set_updated_at()', t);
  end loop; end $$;

-- ---------------------------------------------------------------- search view
-- One row per (product, partner) stock line. All search / listing screens read this view.
create view public.v_inventory with (security_invoker = true) as
select
  pi.id as inventory_id, pr.id as product_id, pa.id as partner_id, pa.name as partner_name,
  pr.item_code, pr.description, pr.brand, pr.gen_number, pr.type,
  pr.size_id, pr.size_od, pr.size_wt, pr.size_th,
  pi.part2, pi.rate, pi.cost, pi.quantity as shop_qty, pi.shop_location,
  coalesce(g.qty, 0)::int as godown_qty, g.locations as godown_location,
  (pi.quantity + coalesce(g.qty, 0))::int as total_qty,
  ((pi.quantity + coalesce(g.qty, 0)) * pi.cost)::numeric(16,2) as stock_value_cost,
  ((pi.quantity + coalesce(g.qty, 0)) * pi.rate)::numeric(16,2) as stock_value_rate,
  pi.vendor_id, v.name as vendor_name, pi.min_stock,
  (pi.is_active and pr.is_active) as is_active,
  pi.created_at, pi.updated_at
from public.partner_inventory pi
join public.products pr on pr.id = pi.product_id
join public.partners pa on pa.id = pi.partner_id
left join public.vendors v on v.id = pi.vendor_id
left join lateral (
  select sum(gi.quantity) as qty, string_agg(distinct nullif(gi.location,''), ', ') as locations
  from public.godown_inventory gi where gi.partner_inventory_id = pi.id
) g on true;
