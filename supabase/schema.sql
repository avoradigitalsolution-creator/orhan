-- =====================================================================
--  Orhan Fragrance Moment — store + ERP database (Supabase / Postgres)
--  Run this whole file once in Supabase → SQL Editor → New query → Run.
--  Safe to re-run: functions/policies are replaced, tables kept.
-- =====================================================================


-- ---------- sequences ----------
create sequence if not exists public.inv_seq start 1;
create sequence if not exists public.ord_seq start 10231;

-- ---------- tables ----------
create table if not exists public.staff (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null,
  email      text,
  role       text not null default 'staff' check (role in ('admin','staff')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id         text primary key,
  name       text not null,
  ord        text,
  cat        text,
  family     text,
  price      integer not null check (price >= 0),
  cost       integer not null default 0 check (cost >= 0),
  stock      integer not null default 0 check (stock >= 0),
  reorder    integer not null default 15 check (reorder >= 0),
  active     boolean not null default true,
  sku        text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id             text primary key default ('OFM-' || nextval('public.ord_seq')),
  date           timestamptz not null default now(),
  customer       jsonb not null,
  items          jsonb not null,
  discount       integer not null default 0,
  shipping       integer not null default 0,
  total          integer not null,
  payment        text not null,                       -- COD | UPI | Card | Netbanking | Online
  payment_status text not null default 'pending'      -- pending | paid | cod | failed | refund_due
                 check (payment_status in ('pending','paid','cod','failed','refund_due')),
  status         text not null                        -- Pending payment | New | Packed | Shipped | Delivered | Cancelled
                 check (status in ('Pending payment','New','Packed','Shipped','Delivered','Cancelled')),
  history        jsonb not null default '[]'::jsonb,
  invoice        text,
  cf             jsonb                                -- Cashfree payment details
);
create index if not exists orders_date_idx on public.orders(date desc);

create table if not exists public.invoices (
  no         text primary key default ('INV-' || lpad(nextval('public.inv_seq')::text, 5, '0')),
  date       timestamptz not null default now(),
  channel    text not null check (channel in ('Counter','Online')),
  customer   jsonb not null,
  items      jsonb not null,
  discount   integer not null default 0,
  total      integer not null,
  payment    text not null,
  order_id   text references public.orders(id),
  void       boolean not null default false,
  created_by uuid
);
create index if not exists invoices_date_idx on public.invoices(date desc);

create table if not exists public.expenses (
  id          uuid primary key default gen_random_uuid(),
  date        timestamptz not null,
  category    text not null,
  description text not null,
  amount      integer not null check (amount > 0),
  mode        text not null,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now()
);

create table if not exists public.messages (
  id      bigint generated always as identity primary key,
  date    timestamptz not null default now(),
  name    text not null check (char_length(name) between 1 and 120),
  email   text not null check (char_length(email) between 3 and 200),
  topic   text check (char_length(topic) <= 80),
  message text not null check (char_length(message) between 1 and 5000),
  handled boolean not null default false
);

-- ---------- role helpers ----------
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from staff where user_id = auth.uid() and active) $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from staff where user_id = auth.uid() and active and role = 'admin') $$;

-- ---------- table access for the API (rows are still filtered by the policies below) ----------
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select, insert, update, delete on public.staff    to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select                         on public.orders   to authenticated;
grant select                         on public.invoices to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;
grant select, insert, update         on public.messages to authenticated;
grant insert                         on public.messages to anon;

-- ---------- row level security ----------
alter table public.staff    enable row level security;
alter table public.products enable row level security;
alter table public.orders   enable row level security;
alter table public.invoices enable row level security;
alter table public.expenses enable row level security;
alter table public.messages enable row level security;

drop policy if exists staff_read  on public.staff;
drop policy if exists staff_admin on public.staff;
create policy staff_read  on public.staff for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy staff_admin on public.staff for all    to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists products_read  on public.products;
drop policy if exists products_admin on public.products;
create policy products_read  on public.products for select to authenticated using (public.is_staff());
create policy products_admin on public.products for all    to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated using (public.is_staff());

drop policy if exists invoices_read on public.invoices;
create policy invoices_read on public.invoices for select to authenticated using (public.is_staff());

drop policy if exists expenses_admin on public.expenses;
create policy expenses_admin on public.expenses for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists messages_insert on public.messages;
drop policy if exists messages_read   on public.messages;
drop policy if exists messages_update on public.messages;
create policy messages_insert on public.messages for insert to anon, authenticated with check (handled = false);
create policy messages_read   on public.messages for select to authenticated using (public.is_staff());
create policy messages_update on public.messages for update to authenticated using (public.is_staff()) with check (public.is_staff());

-- Public storefront: active products without cost price.
drop view if exists public.storefront_products;
create view public.storefront_products as
  select id, name, ord, cat, family, price, stock, active from public.products where active;
grant select on public.storefront_products to anon, authenticated;

-- ---------- internal: reserve stock for a list of items ----------
-- p_items: [{"id":"raaz","qty":2}, ...]  → returns priced lines, decrements stock.
create or replace function public._take_stock(p_items jsonb, p_only_active boolean)
returns table (lines jsonb, total integer)
language plpgsql security definer set search_path = public as $$
declare r record; p products; v_lines jsonb := '[]'::jsonb; v_total int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'The bag is empty';
  end if;
  if jsonb_array_length(p_items) > 30 then raise exception 'Too many items'; end if;
  for r in
    select e->>'id' as id, sum((e->>'qty')::int) as qty
    from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    if r.qty is null or r.qty < 1 or r.qty > 50 then raise exception 'Invalid quantity'; end if;
    select * into p from products where id = r.id for update;
    if not found or (p_only_active and not p.active) then
      raise exception 'A product in the bag is no longer available';
    end if;
    if p.stock < r.qty then
      raise exception 'Only % % left in stock', p.stock, p.name;
    end if;
    update products set stock = stock - r.qty where id = p.id;
    v_lines := v_lines || jsonb_build_object('id', p.id, 'name', p.name, 'qty', r.qty, 'price', p.price);
    v_total := v_total + r.qty * p.price;
  end loop;
  return query select v_lines, v_total;
end $$;

create or replace function public._return_stock(p_items jsonb)
returns void language sql security definer set search_path = public as $$
  update products p set stock = p.stock + x.qty
  from (select e->>'id' as id, sum((e->>'qty')::int) as qty from jsonb_array_elements(p_items) e group by 1) x
  where p.id = x.id;
$$;

create or replace function public._hist(p_status text) returns jsonb
language sql stable as $$ select jsonb_build_array(jsonb_build_object('status', p_status, 'date', now())) $$;

-- ---------- website checkout (called by the Netlify function with the service key) ----------
create or replace function public.place_order(p_customer jsonb, p_items jsonb, p_payment text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t record; v_id text; v_inv text; v_status text; v_cust jsonb;
begin
  if p_payment not in ('COD','Online') then raise exception 'Unknown payment method'; end if;
  v_cust := jsonb_build_object(
    'name',    left(trim(p_customer->>'name'), 120),
    'phone',   left(trim(p_customer->>'phone'), 15),
    'email',   left(trim(p_customer->>'email'), 200),
    'address', left(trim(p_customer->>'address'), 300),
    'city',    left(trim(p_customer->>'city'), 80),
    'state',   left(trim(p_customer->>'state'), 80),
    'pin',     left(trim(p_customer->>'pin'), 10));
  select * into t from _take_stock(p_items, true);
  v_status := case when p_payment = 'COD' then 'New' else 'Pending payment' end;
  insert into orders (customer, items, total, payment, payment_status, status, history)
  values (v_cust, t.lines, t.total, p_payment, case when p_payment = 'COD' then 'cod' else 'pending' end, v_status, _hist(v_status))
  returning id into v_id;
  if p_payment = 'COD' then
    insert into invoices (channel, customer, items, total, payment, order_id)
    values ('Online', jsonb_build_object('name', v_cust->>'name', 'phone', v_cust->>'phone'), t.lines, t.total, 'COD', v_id)
    returning no into v_inv;
    update orders set invoice = v_inv where id = v_id;
  end if;
  return jsonb_build_object('id', v_id, 'total', t.total, 'items', t.lines, 'status', v_status, 'customer', v_cust);
end $$;

-- Online payment confirmed (Cashfree). Idempotent.
create or replace function public.confirm_payment(p_id text, p_method text, p_cf jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders; v_inv text; ok boolean := true; r record;
begin
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.payment_status = 'paid' or o.payment_status = 'refund_due' then
    return jsonb_build_object('id', o.id, 'status', o.status, 'payment_status', o.payment_status);
  end if;
  if o.status = 'Cancelled' then
    -- paid after the reservation lapsed: take the stock again if it is still there
    for r in select e->>'id' as id, sum((e->>'qty')::int) as qty from jsonb_array_elements(o.items) e group by 1 loop
      if (select stock from products where id = r.id for update) < r.qty then ok := false; end if;
    end loop;
    if not ok then
      update orders set payment_status = 'refund_due', payment = coalesce(p_method, 'Online'), cf = p_cf,
        history = history || jsonb_build_object('status', 'Paid after cancellation — refund due', 'date', now())
      where id = p_id;
      return jsonb_build_object('id', o.id, 'status', 'Cancelled', 'payment_status', 'refund_due');
    end if;
    perform _take_stock(o.items, false);
  end if;
  insert into invoices (channel, customer, items, total, payment, order_id)
  values ('Online', jsonb_build_object('name', o.customer->>'name', 'phone', o.customer->>'phone'), o.items, o.total, coalesce(p_method, 'Online'), o.id)
  returning no into v_inv;
  update orders set payment_status = 'paid', status = 'New', payment = coalesce(p_method, 'Online'), cf = p_cf,
    invoice = v_inv, history = history || jsonb_build_object('status', 'New', 'date', now())
  where id = p_id;
  return jsonb_build_object('id', o.id, 'status', 'New', 'payment_status', 'paid', 'invoice', v_inv);
end $$;

-- Payment failed / abandoned → give the stock back.
create or replace function public.cancel_unpaid(p_id text, p_reason text default 'Payment not completed')
returns void language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_id for update;
  if not found or o.status <> 'Pending payment' then return; end if;
  perform _return_stock(o.items);
  update orders set status = 'Cancelled', payment_status = 'failed',
    history = history || jsonb_build_object('status', 'Cancelled', 'date', now(), 'note', p_reason)
  where id = p_id;
end $$;

create or replace function public.release_stale_orders()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  if auth.role() <> 'service_role' and not is_staff() then raise exception 'Not allowed'; end if;
  for r in select id from orders where status = 'Pending payment' and date < now() - interval '45 minutes' loop
    perform cancel_unpaid(r.id, 'Payment window expired'); n := n + 1;
  end loop;
  return n;
end $$;

-- Customer order lookup: needs the order number AND the mobile number used.
create or replace function public.track_order(p_id text, p_phone text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'date', date, 'status', status, 'history', history, 'items', items,
           'total', total, 'payment', payment, 'payment_status', payment_status,
           'customer', jsonb_build_object('name', customer->>'name', 'phone', customer->>'phone',
             'address', customer->>'address', 'city', customer->>'city', 'pin', customer->>'pin'))
  from orders
  where id = upper(trim(p_id)) and customer->>'phone' = regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')
$$;

-- ---------- staff actions ----------
create or replace function public.create_bill(p_customer jsonb, p_items jsonb, p_discount integer, p_payment text)
returns text language plpgsql security definer set search_path = public as $$
declare t record; v_no text; v_disc int;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  if p_payment not in ('Cash','UPI','Card') then raise exception 'Unknown payment method'; end if;
  select * into t from _take_stock(p_items, false);
  v_disc := least(t.total, greatest(0, coalesce(p_discount, 0)));
  insert into invoices (channel, customer, items, discount, total, payment, created_by)
  values ('Counter',
          jsonb_build_object('name', coalesce(nullif(left(trim(p_customer->>'name'), 120), ''), 'Walk-in customer'),
                             'phone', left(trim(coalesce(p_customer->>'phone', '')), 15)),
          t.lines, v_disc, t.total - v_disc, p_payment, auth.uid())
  returning no into v_no;
  return v_no;
end $$;

create or replace function public.set_order_status(p_id text, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare o orders; nxt text;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  nxt := case o.status when 'New' then 'Packed' when 'Packed' then 'Shipped' when 'Shipped' then 'Delivered' end;
  if p_status = 'Cancelled' then
    if o.status in ('Delivered','Cancelled') then raise exception 'This order can no longer be cancelled'; end if;
    perform _return_stock(o.items);
    update invoices set void = true where order_id = o.id;
    update orders set status = 'Cancelled',
      payment_status = case when o.payment_status = 'paid' then 'refund_due'
                            when o.payment_status = 'pending' then 'failed' else o.payment_status end,
      history = history || jsonb_build_object('status', 'Cancelled', 'date', now())
    where id = o.id;
  elsif p_status = nxt then
    update orders set status = p_status, history = history || jsonb_build_object('status', p_status, 'date', now())
    where id = o.id;
  else
    raise exception 'Cannot move an order from % to %', o.status, p_status;
  end if;
end $$;

create or replace function public.restock(p_id text, p_qty integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 10000 then raise exception 'Enter a quantity between 1 and 10000'; end if;
  update products set stock = stock + p_qty where id = p_id returning stock into v;
  if not found then raise exception 'Product not found'; end if;
  return v;
end $$;

-- ---------- who can call what ----------
revoke all on function public._take_stock(jsonb, boolean)          from public, anon, authenticated;
revoke all on function public._return_stock(jsonb)                 from public, anon, authenticated;
revoke all on function public.place_order(jsonb, jsonb, text)      from public, anon, authenticated;
revoke all on function public.confirm_payment(text, text, jsonb)   from public, anon, authenticated;
revoke all on function public.cancel_unpaid(text, text)            from public, anon, authenticated;
revoke all on function public.release_stale_orders()               from public, anon;
revoke all on function public.create_bill(jsonb, jsonb, integer, text) from public, anon;
revoke all on function public.set_order_status(text, text)         from public, anon;
revoke all on function public.restock(text, integer)               from public, anon;
grant execute on function public.is_staff()                         to anon, authenticated, service_role;
grant execute on function public.is_admin()                         to anon, authenticated, service_role;
grant execute on function public._hist(text)                        to service_role, authenticated;
grant execute on function public.place_order(jsonb, jsonb, text)    to service_role;
grant execute on function public.confirm_payment(text, text, jsonb) to service_role;
grant execute on function public.cancel_unpaid(text, text)          to service_role;
grant execute on function public.release_stale_orders()             to service_role, authenticated;
grant execute on function public.track_order(text, text)            to anon, authenticated, service_role;
grant execute on function public.create_bill(jsonb, jsonb, integer, text) to authenticated;
grant execute on function public.set_order_status(text, text)       to authenticated;
grant execute on function public.restock(text, integer)             to authenticated;

-- ---------- starting products (from the approved prototype) ----------
-- Stock starts at 0: enter the real bottle counts in ERP → Products before launch.
insert into public.products (id, name, ord, cat, family, price, cost, stock, reorder, active, sku) values
  ('marrakesh', 'Marrakesh', 'First edition',  'private',  'Fresh fruity',    999, 310, 0, 15, true, 'OFM-101'),
  ('atash',     'Atash',     'Second edition', 'inspired', 'Amber aromatic',  999, 340, 0, 15, true, 'OFM-102'),
  ('raaz',      'Raaz',      'Third edition',  'private',  'Fruity floral',   999, 320, 0, 15, true, 'OFM-103'),
  ('ruby-lure', 'Ruby Lure', 'Fourth edition', 'inspired', 'Oriental floral', 999, 380, 0, 15, true, 'OFM-104')
on conflict (id) do nothing;
