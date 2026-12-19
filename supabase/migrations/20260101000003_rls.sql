-- Row Level Security. The Express API connects with the database owner role and enforces
-- authorisation itself; RLS is a second line of defence that blocks direct access through
-- Supabase's public API (anon key / PostgREST) unless the caller is an active signed-in user.
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active)
$$;

do $$ declare t text; begin
  foreach t in array array['profiles','partners','vendors','godowns','products','partner_inventory',
    'godown_inventory','customers','invoice_counters','sales','sale_items','payments','stock_movements',
    'expense_categories','expenses','shop_settings','excel_imports','excel_import_errors','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    if t = 'profiles' then
      execute 'create policy profiles_self on public.profiles for select to authenticated using (id = auth.uid() or public.is_active_user())';
    elsif t in ('audit_logs','invoice_counters') then
      execute format('create policy %1$s_read on public.%1$I for select to authenticated using (public.is_active_user())', t);
    else
      execute format('create policy %1$s_all on public.%1$I for all to authenticated using (public.is_active_user()) with check (public.is_active_user())', t);
    end if;
  end loop; end $$;

-- Stock/billing functions are only callable by the backend (database owner), never via the public API.
revoke all on function public.apply_stock_delta(uuid,text,uuid,int,text,uuid,text,uuid,text,uuid) from public, anon, authenticated;
revoke all on function public.adjust_stock(jsonb) from public, anon, authenticated;
revoke all on function public.transfer_stock(jsonb) from public, anon, authenticated;
revoke all on function public.create_sale(jsonb) from public, anon, authenticated;
revoke all on function public.cancel_sale(uuid,text,uuid) from public, anon, authenticated;
revoke all on function public.add_payment(uuid,numeric,text,text,text,uuid) from public, anon, authenticated;
revoke all on function public.next_invoice_no() from public, anon, authenticated;
