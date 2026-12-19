-- Transactional business functions. Every stock change goes through apply_stock_delta,
-- so shop/godown buckets can never go negative and every change leaves a movement row.
-- Business errors use SQLSTATE 'RZ001' so the API can show them to the operator.

create or replace function public.next_invoice_no() returns text
language plpgsql as $$
declare n int; v_year int := extract(year from public.app_today())::int; v_prefix text;
begin
  insert into public.invoice_counters(year, last_number) values (v_year, 1)
  on conflict (year) do update set last_number = invoice_counters.last_number + 1
  returning last_number into n;
  select invoice_prefix into v_prefix from public.shop_settings where id = 1;
  return coalesce(v_prefix, 'RM') || '-' || v_year || '-' || lpad(n::text, 4, '0');
end $$;

-- Core primitive: change one stock bucket (shop or a godown) by a signed amount.
create or replace function public.apply_stock_delta(
  p_inv uuid, p_loc text, p_godown uuid, p_delta int, p_type text, p_vendor uuid,
  p_ref_type text, p_ref_id uuid, p_note text, p_user uuid
) returns int language plpgsql as $$
declare v_after int; v_product uuid; v_partner uuid; v_godown uuid := p_godown; v_code text; v_avail int;
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'Quantity must not be zero' using errcode = 'RZ001';
  end if;
  -- row lock serialises concurrent changes on the same stock line
  select pi.product_id, pi.partner_id, pr.item_code into v_product, v_partner, v_code
    from public.partner_inventory pi join public.products pr on pr.id = pi.product_id
    where pi.id = p_inv for update of pi;
  if not found then raise exception 'Inventory record not found' using errcode = 'RZ001'; end if;

  if p_loc = 'shop' then
    v_godown := null;
    update public.partner_inventory set quantity = quantity + p_delta
      where id = p_inv and quantity + p_delta >= 0 returning quantity into v_after;
    if v_after is null then select quantity into v_avail from public.partner_inventory where id = p_inv; end if;
  elsif p_loc = 'godown' then
    if v_godown is null then
      select id into v_godown from public.godowns where is_active order by created_at limit 1;
    end if;
    if v_godown is null then raise exception 'No godown configured' using errcode = 'RZ001'; end if;
    if p_delta > 0 then
      insert into public.godown_inventory(partner_inventory_id, godown_id, quantity)
        values (p_inv, v_godown, p_delta)
      on conflict (partner_inventory_id, godown_id)
        do update set quantity = godown_inventory.quantity + p_delta
      returning quantity into v_after;
    else
      update public.godown_inventory set quantity = quantity + p_delta
        where partner_inventory_id = p_inv and godown_id = v_godown and quantity + p_delta >= 0
        returning quantity into v_after;
      if v_after is null then
        select coalesce(max(quantity), 0) into v_avail from public.godown_inventory
          where partner_inventory_id = p_inv and godown_id = v_godown;
      end if;
    end if;
  else
    raise exception 'Invalid stock location "%"', p_loc using errcode = 'RZ001';
  end if;

  if v_after is null then
    raise exception 'Insufficient % stock for item %: % available, % requested',
      p_loc, v_code, coalesce(v_avail, 0), abs(p_delta) using errcode = 'RZ001';
  end if;

  insert into public.stock_movements(partner_inventory_id, product_id, partner_id, location_type, godown_id,
      movement_type, quantity, balance_after, reference_type, reference_id, vendor_id, note, created_by)
  values (p_inv, v_product, v_partner, p_loc, v_godown, p_type, p_delta, v_after,
      p_ref_type, p_ref_id, p_vendor, p_note, p_user);
  return v_after;
end $$;

-- Manual stock-in / stock-out / adjustment (optionally tagged with a vendor and a new cost).
create or replace function public.adjust_stock(p jsonb) returns jsonb
language plpgsql as $$
declare
  v_inv uuid := (p->>'partner_inventory_id')::uuid;
  v_loc text := lower(coalesce(p->>'location', 'shop'));
  v_godown uuid := nullif(p->>'godown_id','')::uuid;
  v_delta int := (p->>'delta')::int;
  v_type text := coalesce(p->>'movement_type', 'adjustment');
  v_vendor uuid := nullif(p->>'vendor_id','')::uuid;
  v_cost numeric := nullif(p->>'cost','')::numeric;
  v_user uuid := nullif(p->>'user_id','')::uuid;
  v_after int;
begin
  if v_type not in ('stock_in','stock_out','adjustment','import') then
    raise exception 'Invalid movement type' using errcode = 'RZ001'; end if;
  if v_type = 'stock_in' and v_delta <= 0 then raise exception 'Stock-in quantity must be positive' using errcode = 'RZ001'; end if;
  if v_type = 'stock_out' and v_delta >= 0 then raise exception 'Stock-out quantity must be negative' using errcode = 'RZ001'; end if;
  if v_vendor is not null and not exists (select 1 from public.vendors where id = v_vendor) then
    raise exception 'Vendor not found' using errcode = 'RZ001'; end if;
  v_after := public.apply_stock_delta(v_inv, v_loc, v_godown, v_delta, v_type, v_vendor,
              'manual', null, p->>'note', v_user);
  if v_type = 'stock_in' then
    update public.partner_inventory set cost = coalesce(v_cost, cost), vendor_id = coalesce(v_vendor, vendor_id)
      where id = v_inv;
  end if;
  insert into public.audit_logs(user_id, action, entity, entity_id, details)
    values (v_user, 'stock.' || v_type, 'partner_inventory', v_inv::text,
            jsonb_build_object('location', v_loc, 'delta', v_delta, 'balance_after', v_after, 'note', p->>'note'));
  return jsonb_build_object('balance_after', v_after);
end $$;

-- Explicit transfer between SHOP and a GODOWN (the only way the two buckets interact).
create or replace function public.transfer_stock(p jsonb) returns jsonb
language plpgsql as $$
declare
  v_inv uuid := (p->>'partner_inventory_id')::uuid;
  v_dir text := p->>'direction';
  v_godown uuid := nullif(p->>'godown_id','')::uuid;
  v_qty int := (p->>'quantity')::int;
  v_user uuid := nullif(p->>'user_id','')::uuid;
  v_note text := coalesce(p->>'note', 'Stock transfer');
  v_ref uuid := gen_random_uuid();
  v_shop int; v_god int;
begin
  if v_qty is null or v_qty <= 0 then raise exception 'Transfer quantity must be positive' using errcode = 'RZ001'; end if;
  if v_godown is null then select id into v_godown from public.godowns where is_active order by created_at limit 1; end if;
  if v_dir = 'shop_to_godown' then
    v_shop := public.apply_stock_delta(v_inv, 'shop', null, -v_qty, 'transfer_out', null, 'transfer', v_ref, v_note, v_user);
    v_god  := public.apply_stock_delta(v_inv, 'godown', v_godown, v_qty, 'transfer_in', null, 'transfer', v_ref, v_note, v_user);
  elsif v_dir = 'godown_to_shop' then
    v_god  := public.apply_stock_delta(v_inv, 'godown', v_godown, -v_qty, 'transfer_out', null, 'transfer', v_ref, v_note, v_user);
    v_shop := public.apply_stock_delta(v_inv, 'shop', null, v_qty, 'transfer_in', null, 'transfer', v_ref, v_note, v_user);
  else
    raise exception 'Invalid transfer direction' using errcode = 'RZ001';
  end if;
  if nullif(p->>'godown_location','') is not null then
    update public.godown_inventory set location = p->>'godown_location'
      where partner_inventory_id = v_inv and godown_id = v_godown;
  end if;
  insert into public.audit_logs(user_id, action, entity, entity_id, details)
    values (v_user, 'stock.transfer', 'partner_inventory', v_inv::text,
            jsonb_build_object('direction', v_dir, 'quantity', v_qty, 'shop_after', v_shop, 'godown_after', v_god));
  return jsonb_build_object('shop_qty', v_shop, 'godown_qty', v_god);
end $$;

-- Create invoice + items + payment + stock deduction in ONE transaction.
create or replace function public.create_sale(p jsonb) returns jsonb
language plpgsql as $$
declare
  v_key text := nullif(btrim(p->>'idempotency_key'), '');
  v_user uuid := nullif(p->>'user_id','')::uuid;
  v_customer uuid := nullif(p->>'customer_id','')::uuid;
  v_walkin boolean;
  v_date date := coalesce(nullif(p->>'sale_date','')::date, public.app_today());
  v_method text := coalesce(nullif(btrim(p->>'payment_method'), ''), 'Cash');
  v_discount numeric := coalesce(nullif(p->>'discount','')::numeric, 0);
  v_paid numeric := coalesce(nullif(p->>'amount_paid','')::numeric, 0);
  v_sale_id uuid; v_invoice text; v_subtotal numeric := 0; v_total numeric; v_status text;
  it record; inv record; v_line numeric; v_godown uuid; v_diff numeric;
begin
  if v_key is not null then
    select id, invoice_no into v_sale_id, v_invoice from public.sales where idempotency_key = v_key;
    if found then return jsonb_build_object('id', v_sale_id, 'invoice_no', v_invoice, 'duplicate', true); end if;
  end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'An invoice needs at least one item' using errcode = 'RZ001'; end if;
  if v_customer is null then select id into v_customer from public.customers where is_walk_in; end if;
  select is_walk_in into v_walkin from public.customers where id = v_customer and is_active;
  if not found then raise exception 'Customer not found' using errcode = 'RZ001'; end if;
  if v_discount < 0 or v_paid < 0 then raise exception 'Discount and payment cannot be negative' using errcode = 'RZ001'; end if;

  begin
    v_invoice := public.next_invoice_no();
    insert into public.sales(invoice_no, customer_id, sale_date, payment_method, notes, idempotency_key, created_by)
      values (v_invoice, v_customer, v_date, v_method, nullif(p->>'notes',''), v_key, v_user)
      returning id into v_sale_id;
  exception when unique_violation then
    -- a concurrent request with the same idempotency key won the race
    select id, invoice_no into v_sale_id, v_invoice from public.sales where idempotency_key = v_key;
    if found then return jsonb_build_object('id', v_sale_id, 'invoice_no', v_invoice, 'duplicate', true); end if;
    raise;
  end;

  -- Items are processed in a fixed order so concurrent invoices cannot deadlock.
  for it in
    select x.partner_inventory_id as inv_id, lower(coalesce(x.location, 'shop')) as loc, x.godown_id as gid,
           x.quantity as qty, x.unit_price as price, coalesce(x.discount, 0) as disc
    from jsonb_to_recordset(p->'items') as x(partner_inventory_id uuid, location text, godown_id uuid,
                                              quantity int, unit_price numeric, discount numeric)
    order by 1, 2, 3
  loop
    if it.qty is null or it.qty <= 0 then raise exception 'Item quantity must be positive' using errcode = 'RZ001'; end if;
    if it.price is null or it.price < 0 then raise exception 'Invalid unit price' using errcode = 'RZ001'; end if;
    v_line := it.qty * it.price - it.disc;
    if it.disc < 0 or v_line < 0 then raise exception 'Invalid item discount' using errcode = 'RZ001'; end if;

    select pi.product_id, pi.partner_id, pi.cost, pi.is_active as pi_active, pr.is_active as pr_active,
           pr.item_code, pr.description, pr.brand, pr.type, pr.gen_number
      into inv from public.partner_inventory pi join public.products pr on pr.id = pi.product_id
      where pi.id = it.inv_id;
    if not found then raise exception 'Inventory record not found' using errcode = 'RZ001'; end if;
    if not (inv.pi_active and inv.pr_active) then
      raise exception 'Item % is inactive and cannot be sold', inv.item_code using errcode = 'RZ001'; end if;

    v_godown := null;
    if it.loc = 'godown' then
      v_godown := coalesce(it.gid, (select id from public.godowns where is_active order by created_at limit 1));
    end if;
    perform public.apply_stock_delta(it.inv_id, it.loc, v_godown, -it.qty, 'sale', null, 'sale', v_sale_id,
                                     'Invoice ' || v_invoice, v_user);
    insert into public.sale_items(sale_id, partner_inventory_id, product_id, partner_id, stock_location, godown_id,
        item_code, description, brand, type, gen_number, quantity, unit_price, unit_cost, discount, line_total)
      values (v_sale_id, it.inv_id, inv.product_id, inv.partner_id, it.loc, v_godown,
        inv.item_code, inv.description, inv.brand, inv.type, inv.gen_number, it.qty, it.price, inv.cost, it.disc, v_line);
    v_subtotal := v_subtotal + v_line;
  end loop;

  if v_discount > v_subtotal then raise exception 'Discount cannot exceed the subtotal' using errcode = 'RZ001'; end if;
  v_total := v_subtotal - v_discount;
  if v_paid > v_total then raise exception 'Amount paid cannot exceed the invoice total' using errcode = 'RZ001'; end if;
  if v_walkin and v_paid < v_total then
    raise exception 'Walk-in sales must be paid in full; select or add a customer for credit sales' using errcode = 'RZ001'; end if;
  v_status := case when v_paid >= v_total then 'paid' when v_paid > 0 then 'partial' else 'unpaid' end;

  -- spread the invoice-level discount over items so partner-wise profit stays accurate
  if v_discount > 0 and v_subtotal > 0 then
    update public.sale_items set allocated_discount = round(v_discount * line_total / v_subtotal, 2) where sale_id = v_sale_id;
    select v_discount - coalesce(sum(allocated_discount), 0) into v_diff from public.sale_items where sale_id = v_sale_id;
    if v_diff <> 0 then
      update public.sale_items set allocated_discount = allocated_discount + v_diff
        where id = (select id from public.sale_items where sale_id = v_sale_id order by line_total desc, id limit 1);
    end if;
  end if;
  update public.sale_items set net_amount = line_total - allocated_discount where sale_id = v_sale_id;

  update public.sales set subtotal = v_subtotal, discount = v_discount, total = v_total,
      amount_paid = v_paid, balance = v_total - v_paid, payment_status = v_status
    where id = v_sale_id;
  if v_paid > 0 then
    insert into public.payments(sale_id, amount, method, note, created_by)
      values (v_sale_id, v_paid, v_method, 'Payment at invoice creation', v_user);
  end if;
  insert into public.audit_logs(user_id, action, entity, entity_id, details)
    values (v_user, 'sale.create', 'sales', v_sale_id::text,
            jsonb_build_object('invoice_no', v_invoice, 'total', v_total, 'paid', v_paid));
  return jsonb_build_object('id', v_sale_id, 'invoice_no', v_invoice, 'duplicate', false);
end $$;

-- Cancel an invoice: restore every item to the exact partner + bucket it came from.
create or replace function public.cancel_sale(p_sale_id uuid, p_reason text, p_user uuid) returns jsonb
language plpgsql as $$
declare s record; it record;
begin
  select id, invoice_no, status into s from public.sales where id = p_sale_id for update;
  if not found then raise exception 'Invoice not found' using errcode = 'RZ001'; end if;
  if s.status = 'cancelled' then raise exception 'Invoice % is already cancelled', s.invoice_no using errcode = 'RZ001'; end if;
  for it in select partner_inventory_id as inv_id, stock_location as loc, godown_id as gid, quantity as qty
            from public.sale_items where sale_id = p_sale_id order by partner_inventory_id, stock_location, godown_id
  loop
    perform public.apply_stock_delta(it.inv_id, it.loc, it.gid, it.qty, 'sale_reversal', null, 'sale', p_sale_id,
                                     'Cancelled invoice ' || s.invoice_no, p_user);
  end loop;
  update public.payments set voided_at = now(), void_reason = 'Invoice cancelled'
    where sale_id = p_sale_id and voided_at is null;
  update public.sales set status = 'cancelled', cancelled_at = now(), cancelled_by = p_user,
      cancel_reason = nullif(btrim(coalesce(p_reason, '')), '') where id = p_sale_id;
  insert into public.audit_logs(user_id, action, entity, entity_id, details)
    values (p_user, 'sale.cancel', 'sales', p_sale_id::text, jsonb_build_object('invoice_no', s.invoice_no, 'reason', p_reason));
  return jsonb_build_object('id', p_sale_id, 'invoice_no', s.invoice_no);
end $$;

-- Record a later payment against an outstanding invoice.
create or replace function public.add_payment(p_sale_id uuid, p_amount numeric, p_method text,
                                              p_reference text, p_note text, p_user uuid) returns jsonb
language plpgsql as $$
declare s record; v_paid numeric; v_balance numeric;
begin
  select id, invoice_no, status, total, amount_paid into s from public.sales where id = p_sale_id for update;
  if not found then raise exception 'Invoice not found' using errcode = 'RZ001'; end if;
  if s.status <> 'completed' then raise exception 'Payments cannot be added to a cancelled invoice' using errcode = 'RZ001'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Payment must be greater than zero' using errcode = 'RZ001'; end if;
  if s.amount_paid + p_amount > s.total then
    raise exception 'Payment exceeds the outstanding balance of %', s.total - s.amount_paid using errcode = 'RZ001'; end if;
  insert into public.payments(sale_id, amount, method, reference, note, created_by)
    values (p_sale_id, p_amount, coalesce(nullif(btrim(p_method), ''), 'Cash'), p_reference, p_note, p_user);
  v_paid := s.amount_paid + p_amount; v_balance := s.total - v_paid;
  update public.sales set amount_paid = v_paid, balance = v_balance,
      payment_status = case when v_balance = 0 then 'paid' else 'partial' end where id = p_sale_id;
  insert into public.audit_logs(user_id, action, entity, entity_id, details)
    values (p_user, 'payment.add', 'sales', p_sale_id::text, jsonb_build_object('amount', p_amount, 'invoice_no', s.invoice_no));
  return jsonb_build_object('amount_paid', v_paid, 'balance', v_balance);
end $$;
