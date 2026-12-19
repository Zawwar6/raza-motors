begin;

do $$
begin
  if to_regclass('public.sales') is null
     or to_regprocedure('public.app_today()') is null
     or to_regprocedure('public.next_invoice_no()') is null
     or to_regprocedure('public.is_active_user()') is null then
    raise exception 'Apply the existing Raza Motors base migrations before this retailer-invoice migration';
  end if;
end $$;

alter table public.sales
  add column if not exists invoice_type text not null default 'seller';

update public.sales
set invoice_type = 'seller'
where invoice_type is null;

alter table public.sales
  alter column invoice_type set default 'seller',
  alter column invoice_type set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'sales_invoice_type_check'
      and conrelid = 'public.sales'::regclass
  ) then
    alter table public.sales
      add constraint sales_invoice_type_check check (invoice_type = 'seller');
  end if;
end $$;

create table if not exists public.retailer_invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique,
  invoice_type text not null default 'retailer' check (invoice_type = 'retailer'),
  sale_date date not null default public.app_today(),
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  balance numeric(14,2) not null default 0 check (balance >= 0),
  payment_status text not null default 'unpaid' check (payment_status in ('paid','partial','unpaid')),
  status text not null default 'completed' check (status in ('completed','cancelled')),
  idempotency_key text unique,
  created_by uuid,
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancel_reason text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.retailer_invoices
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid,
  add column if not exists cancel_reason text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists retailer_invoices_date_idx
  on public.retailer_invoices (sale_date);

create table if not exists public.retailer_invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.retailer_invoices(id) on delete cascade,
  description text not null check (length(btrim(description)) > 0),
  amount numeric(14,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);

create index if not exists retailer_invoice_items_invoice_idx
  on public.retailer_invoice_items (invoice_id);

drop trigger if exists trg_retailer_invoices_updated on public.retailer_invoices;
create trigger trg_retailer_invoices_updated
  before update on public.retailer_invoices
  for each row execute function public.set_updated_at();

alter table public.retailer_invoices enable row level security;
alter table public.retailer_invoice_items enable row level security;

drop policy if exists retailer_invoices_all on public.retailer_invoices;
create policy retailer_invoices_all on public.retailer_invoices
  for all to authenticated
  using (public.is_active_user())
  with check (public.is_active_user());

drop policy if exists retailer_invoice_items_all on public.retailer_invoice_items;
create policy retailer_invoice_items_all on public.retailer_invoice_items
  for all to authenticated
  using (public.is_active_user())
  with check (public.is_active_user());

commit;
