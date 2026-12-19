-- Idempotent reference data (safe to run more than once).
insert into public.partners(name) values ('Salman'), ('Zawwar'), ('Irfan') on conflict do nothing;
insert into public.godowns(name) values ('Main Godown') on conflict do nothing;
insert into public.customers(name, is_walk_in) select 'Walk-in Customer', true
  where not exists (select 1 from public.customers where is_walk_in);
insert into public.shop_settings(id, shop_name) values (1, 'Raza Motors') on conflict do nothing;
insert into public.expense_categories(name) values ('Rent'), ('Electricity'), ('Salaries'), ('Transport'),
  ('Refreshments'), ('Maintenance'), ('Other') on conflict do nothing;
