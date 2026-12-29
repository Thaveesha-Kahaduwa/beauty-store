begin;

create schema maison_belle_private;
revoke all on schema maison_belle_private from public, anon, authenticated;
grant usage on schema maison_belle_private to authenticated;

create table maison_belle_private.order_rate_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);
revoke all on maison_belle_private.order_rate_limits from public, anon, authenticated;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '',
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  country text not null default '',
  logo_url text,
  description text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint brands_name_unique unique (name)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 180),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  sku text not null unique check (char_length(btrim(sku)) between 1 and 80),
  brand_id uuid references public.brands(id) on delete restrict,
  category_id uuid references public.categories(id) on delete restrict,
  description text not null default '',
  short_description text not null default '',
  original_price numeric(12,2) not null check (original_price >= 0),
  selling_price numeric(12,2) not null check (selling_price >= 0 and selling_price <= original_price),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  size text not null default '',
  country_of_origin text not null default '',
  main_image_url text,
  additional_images jsonb not null default '[]'::jsonb check (jsonb_typeof(additional_images) = 'array'),
  is_featured boolean not null default false,
  is_best_seller boolean not null default false,
  is_new_arrival boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 160),
  phone text not null check (char_length(btrim(phone)) between 5 and 40),
  email text,
  delivery_address text not null check (char_length(btrim(delivery_address)) between 1 and 1000),
  district text not null check (char_length(btrim(district)) between 1 and 120),
  subtotal numeric(12,2) not null check (subtotal >= 0),
  delivery_fee numeric(12,2) not null check (delivery_fee >= 0),
  total numeric(12,2) not null check (total = subtotal + delivery_fee),
  payment_method text not null default 'to_be_confirmed',
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  order_status text not null default 'pending'
    check (order_status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
  submission_key uuid not null unique,
  stock_released_at timestamptz,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(12,2) not null check (line_total = unit_price * quantity)
);

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now()
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  quantity_delta integer not null,
  reason text not null,
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.store_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.store_settings (key, value)
values
  ('free_delivery_threshold', '25000'::jsonb),
  ('delivery_fee', '500'::jsonb),
  ('low_stock_threshold', '5'::jsonb)
on conflict (key) do nothing;

insert into public.categories (name, slug, description)
values
  ('Skincare', 'skincare', 'Thoughtful essentials for your daily skincare ritual.'),
  ('Makeup', 'makeup', 'Colour and finishing touches for every day.'),
  ('Haircare', 'haircare', 'Considered care for lovely hair days.'),
  ('Body Care', 'body-care', 'Everyday comforts for your body-care ritual.'),
  ('Beauty Accessories', 'beauty-accessories', 'Useful little extras for your beauty routine.')
on conflict (slug) do nothing;

create index products_active_category_idx on public.products (category_id, name) where is_active;
create index products_active_brand_idx on public.products (brand_id, name) where is_active;
create index products_category_id_idx on public.products (category_id);
create index products_brand_id_idx on public.products (brand_id);
create index products_active_featured_idx on public.products (is_featured, created_at desc) where is_active;
create index products_active_best_seller_idx on public.products (is_best_seller, created_at desc) where is_active;
create index products_active_new_arrival_idx on public.products (is_new_arrival, created_at desc) where is_active;
create index orders_created_at_idx on public.orders (created_at desc);
create index orders_status_created_at_idx on public.orders (order_status, created_at desc);
create index order_rate_limits_window_started_idx on maison_belle_private.order_rate_limits (window_started_at);
create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_product_id_idx on public.order_items (product_id);
create index inventory_movements_product_created_idx on public.inventory_movements (product_id, created_at desc);
create index inventory_movements_changed_by_idx on public.inventory_movements (changed_by);
create index store_settings_updated_by_idx on public.store_settings (updated_by);

create function maison_belle_private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users as admins
    where admins.user_id = (select auth.uid())
      and admins.role = 'admin'
  );
$$;

revoke all on function maison_belle_private.is_admin() from public, anon;
grant execute on function maison_belle_private.is_admin() to authenticated;

create function maison_belle_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function maison_belle_private.set_updated_at() from public, anon, authenticated;

create trigger products_set_updated_at
before update on public.products
for each row execute function maison_belle_private.set_updated_at();

create function maison_belle_private.record_inventory_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delta integer;
  v_reason text;
begin
  if tg_op = 'INSERT' then
    v_delta := new.stock_quantity;
    v_reason := 'initial_stock';
  elsif new.stock_quantity is distinct from old.stock_quantity then
    v_delta := new.stock_quantity - old.stock_quantity;
    v_reason := coalesce(nullif(current_setting('app.inventory_reason', true), ''), 'admin_adjustment');
  else
    return new;
  end if;

  insert into public.inventory_movements (product_id, quantity_delta, reason, changed_by)
  values (new.id, v_delta, v_reason, (select auth.uid()));
  return new;
end;
$$;
revoke all on function maison_belle_private.record_inventory_change() from public, anon, authenticated;

create trigger products_record_inventory_change
after insert or update of stock_quantity on public.products
for each row execute function maison_belle_private.record_inventory_change();

create function maison_belle_private.touch_store_setting()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;
revoke all on function maison_belle_private.touch_store_setting() from public, anon, authenticated;

create trigger store_settings_touch
before update on public.store_settings
for each row execute function maison_belle_private.touch_store_setting();

create function maison_belle_private.consume_order_rate_limit(p_ip_hash text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'A valid request fingerprint is required.' using errcode = '22023';
  end if;

  insert into maison_belle_private.order_rate_limits as limits (
    ip_hash, window_started_at, request_count
  ) values (p_ip_hash, clock_timestamp(), 1)
  on conflict (ip_hash) do update
  set window_started_at = case
        when limits.window_started_at <= clock_timestamp() - interval '15 minutes'
          then clock_timestamp()
        else limits.window_started_at
      end,
      request_count = case
        when limits.window_started_at <= clock_timestamp() - interval '15 minutes'
          then 1
        else least(limits.request_count + 1, 11)
      end
  returning limits.request_count into v_count;

  delete from maison_belle_private.order_rate_limits
  where window_started_at < clock_timestamp() - interval '24 hours';

  return v_count <= 10;
end;
$$;
revoke all on function maison_belle_private.consume_order_rate_limit(text)
from public, anon, authenticated;

create function maison_belle_private.restore_cancelled_order_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
begin
  if old.order_status = 'cancelled' and new.order_status <> 'cancelled' then
    raise exception 'Cancelled orders cannot be reopened.' using errcode = '22023';
  end if;

  if old.order_status = 'cancelled'
     or new.order_status <> 'cancelled'
     or new.stock_released_at is not null then
    return new;
  end if;

  update public.orders
  set stock_released_at = clock_timestamp()
  where id = new.id
    and stock_released_at is null;
  if not found then
    return new;
  end if;

  perform set_config('app.inventory_reason', 'order_cancellation', true);
  for v_item in
    select item.product_id, sum(item.quantity)::integer as quantity
    from public.order_items as item
    where item.order_id = new.id
      and item.product_id is not null
    group by item.product_id
    order by item.product_id
  loop
    update public.products
    set stock_quantity = stock_quantity + v_item.quantity
    where id = v_item.product_id;
  end loop;

  return new;
end;
$$;
revoke all on function maison_belle_private.restore_cancelled_order_stock()
from public, anon, authenticated;

create trigger orders_restore_cancelled_stock
after update of order_status on public.orders
for each row
when (old.order_status is distinct from new.order_status)
execute function maison_belle_private.restore_cancelled_order_stock();

alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.admin_users enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.store_settings enable row level security;

revoke all on public.categories, public.brands, public.products, public.orders,
  public.order_items, public.admin_users, public.inventory_movements, public.store_settings
from public, anon, authenticated;

grant select on public.categories, public.brands, public.products to anon, authenticated;
grant insert, update, delete on public.categories, public.brands, public.products to authenticated;
grant select on public.orders to authenticated;
grant update (order_status, payment_status) on public.orders to authenticated;
grant select on public.order_items, public.inventory_movements to authenticated;
grant select on public.admin_users to authenticated;
grant select, insert, update, delete on public.store_settings to authenticated;

create policy "maison_belle_public_read_active_categories"
on public.categories for select to anon, authenticated
using (is_active);

create policy "maison_belle_admin_manage_categories"
on public.categories for all to authenticated
using ((select maison_belle_private.is_admin()))
with check ((select maison_belle_private.is_admin()));

create policy "maison_belle_public_read_active_brands"
on public.brands for select to anon, authenticated
using (is_active);

create policy "maison_belle_admin_manage_brands"
on public.brands for all to authenticated
using ((select maison_belle_private.is_admin()))
with check ((select maison_belle_private.is_admin()));

create policy "maison_belle_public_read_active_products"
on public.products for select to anon, authenticated
using (
  is_active
  and (category_id is null or exists (
    select 1 from public.categories as c where c.id = category_id and c.is_active
  ))
  and (brand_id is null or exists (
    select 1 from public.brands as b where b.id = brand_id and b.is_active
  ))
);

create policy "maison_belle_admin_manage_products"
on public.products for all to authenticated
using ((select maison_belle_private.is_admin()))
with check ((select maison_belle_private.is_admin()));

create policy "maison_belle_admin_read_orders"
on public.orders for select to authenticated
using ((select maison_belle_private.is_admin()));

create policy "maison_belle_admin_update_orders"
on public.orders for update to authenticated
using ((select maison_belle_private.is_admin()))
with check ((select maison_belle_private.is_admin()));

create policy "maison_belle_admin_read_order_items"
on public.order_items for select to authenticated
using ((select maison_belle_private.is_admin()));

create policy "maison_belle_admin_read_inventory_movements"
on public.inventory_movements for select to authenticated
using ((select maison_belle_private.is_admin()));

create policy "maison_belle_users_read_own_admin_role"
on public.admin_users for select to authenticated
using (user_id = (select auth.uid()));

create policy "maison_belle_admin_manage_store_settings"
on public.store_settings for all to authenticated
using ((select maison_belle_private.is_admin()))
with check ((select maison_belle_private.is_admin()));

create policy "maison_belle_public_read_delivery_settings"
on public.store_settings for select to anon, authenticated
using (key in ('delivery_fee', 'free_delivery_threshold'));

create function public.submit_order(
  p_customer_name text,
  p_phone text,
  p_email text,
  p_delivery_address text,
  p_district text,
  p_notes text,
  p_items jsonb,
  p_submission_key uuid,
  p_request_ip_hash text
)
returns table (
  order_id uuid,
  order_number text,
  subtotal numeric,
  delivery_fee numeric,
  total numeric,
  order_status text,
  payment_status text,
  rate_limited boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid := gen_random_uuid();
  v_order_number text := 'MB-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  v_item record;
  v_product public.products%rowtype;
  v_existing public.orders%rowtype;
  v_subtotal numeric(12,2) := 0;
  v_delivery_fee numeric(12,2);
  v_free_delivery_threshold numeric(12,2);
  v_total numeric(12,2);
begin
  if p_submission_key is null then
    raise exception 'A valid submission key is required.' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_submission_key::text, 0)
  );

  if char_length(btrim(coalesce(p_customer_name, ''))) not between 1 and 160
     or char_length(btrim(coalesce(p_phone, ''))) not between 5 and 40
     or char_length(btrim(coalesce(p_delivery_address, ''))) not between 1 and 1000
     or char_length(btrim(coalesce(p_district, ''))) not between 1 and 120
     or char_length(coalesce(p_email, '')) > 320
     or char_length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Please provide valid order and delivery details.' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'The order items must be a JSON array.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'The order must contain between 1 and 50 product lines.' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as requested(item)
    where jsonb_typeof(requested.item) is distinct from 'object'
       or jsonb_typeof(requested.item -> 'product_id') is distinct from 'string'
       or coalesce(requested.item ->> 'product_id', '') !~*
          '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
       or case
            when jsonb_typeof(requested.item -> 'quantity') = 'number'
             and (requested.item ->> 'quantity') ~ '^[0-9]+$'
            then (requested.item ->> 'quantity')::numeric not between 1 and 99
            else true
          end
  ) then
    raise exception 'Each item must contain a valid product UUID and an integer quantity from 1 to 99.'
      using errcode = '22023';
  end if;

  if exists (
    select requested.product_id
    from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
    group by requested.product_id
    having sum(requested.quantity) > 99
  ) then
    raise exception 'The combined quantity for a product cannot exceed 99.' using errcode = '22023';
  end if;

  select * into v_existing
  from public.orders
  where submission_key = p_submission_key;
  if found then
    return query select
      v_existing.id, v_existing.order_number, v_existing.subtotal, v_existing.delivery_fee,
      v_existing.total, v_existing.order_status, v_existing.payment_status, false;
    return;
  end if;

  if not maison_belle_private.consume_order_rate_limit(p_request_ip_hash) then
    return query select
      null::uuid, null::text, null::numeric, null::numeric, null::numeric,
      null::text, null::text, true;
    return;
  end if;

  perform set_config('app.inventory_reason', 'customer_order', true);

  for v_item in
    select requested.product_id, sum(requested.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
    group by requested.product_id
    order by requested.product_id
  loop
    select p.* into v_product
    from public.products as p
    where p.id = v_item.product_id and p.is_active
    for update;

    if not found then
      raise exception 'A product in this order is unavailable.' using errcode = '22023';
    end if;
    if v_product.stock_quantity < v_item.quantity then
      raise exception 'There is not enough stock for %.', v_product.name using errcode = '22023';
    end if;

    v_subtotal := v_subtotal + (v_product.selling_price * v_item.quantity);

    update public.products
    set stock_quantity = stock_quantity - v_item.quantity
    where id = v_product.id;

  end loop;

  select (setting.value #>> '{}')::numeric(12,2)
    into v_delivery_fee
    from public.store_settings as setting
    where setting.key = 'delivery_fee';
  select (setting.value #>> '{}')::numeric(12,2)
    into v_free_delivery_threshold
    from public.store_settings as setting
    where setting.key = 'free_delivery_threshold';

  v_delivery_fee := coalesce(v_delivery_fee, 500);
  v_free_delivery_threshold := coalesce(v_free_delivery_threshold, 25000);
  if v_subtotal >= v_free_delivery_threshold then
    v_delivery_fee := 0;
  end if;
  v_total := v_subtotal + v_delivery_fee;

  insert into public.orders (
    id, order_number, customer_name, phone, email, delivery_address, district,
    subtotal, delivery_fee, total, payment_method, payment_status, order_status,
    submission_key, notes
  ) values (
    v_order_id, v_order_number, btrim(p_customer_name), btrim(p_phone),
    nullif(btrim(coalesce(p_email, '')), ''), btrim(p_delivery_address), btrim(p_district),
    v_subtotal, v_delivery_fee, v_total, 'to_be_confirmed', 'pending', 'pending', p_submission_key,
    left(coalesce(p_notes, ''), 2000)
  );

  for v_item in
    select requested.product_id, sum(requested.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
    group by requested.product_id
    order by requested.product_id
  loop
    select p.* into v_product
    from public.products as p
    where p.id = v_item.product_id and p.is_active;

    insert into public.order_items (
      order_id, product_id, product_name_snapshot, unit_price, quantity, line_total
    ) values (
      v_order_id, v_product.id, v_product.name, v_product.selling_price,
      v_item.quantity, v_product.selling_price * v_item.quantity
    );
  end loop;

  return query select v_order_id, v_order_number, v_subtotal, v_delivery_fee, v_total,
    'pending'::text, 'pending'::text, false;
end;
$$;

revoke all on function public.submit_order(text, text, text, text, text, text, jsonb, uuid, text)
from public, anon, authenticated;
grant execute on function public.submit_order(text, text, text, text, text, text, jsonb, uuid, text)
to service_role;

create function public.adjust_product_stock(
  p_product_id uuid,
  p_quantity integer,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not (select maison_belle_private.is_admin()) then
    raise exception 'Administrator access is required.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity < 0
     or char_length(btrim(coalesce(p_reason, ''))) not between 1 and 120 then
    raise exception 'Provide a non-negative stock quantity and a short reason.' using errcode = '22023';
  end if;

  perform set_config('app.inventory_reason', btrim(p_reason), true);
  update public.products
  set stock_quantity = p_quantity
  where id = p_product_id;
  if not found then
    raise exception 'Product not found.' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.adjust_product_stock(uuid, integer, text)
from public, anon, authenticated;
grant execute on function public.adjust_product_stock(uuid, integer, text)
to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do nothing;

do $$
declare
  v_bucket storage.buckets%rowtype;
begin
  select * into v_bucket
  from storage.buckets
  where id = 'product-images';

  if not found
     or v_bucket.public is distinct from true
     or v_bucket.file_size_limit is distinct from 10485760
     or cardinality(v_bucket.allowed_mime_types) is distinct from 4
     or not (
       v_bucket.allowed_mime_types @>
       array['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
     ) then
    raise exception 'Existing product-images bucket settings do not match the reviewed public 10 MB image configuration. Inspect and update the bucket deliberately, then retry.';
  end if;
end;
$$;

do $$
begin
  if not coalesce((
    select relation.relrowsecurity
    from pg_class as relation
    where relation.oid = 'storage.objects'::regclass
  ), false) then
    raise exception 'Storage object RLS must be enabled before product image policies can be installed.';
  end if;
end;
$$;

create policy "maison_belle_product_images_admin_insert"
on storage.objects for insert to authenticated
with check (bucket_id = 'product-images' and (select maison_belle_private.is_admin()));

create policy "maison_belle_product_images_admin_update"
on storage.objects for update to authenticated
using (bucket_id = 'product-images' and (select maison_belle_private.is_admin()))
with check (bucket_id = 'product-images' and (select maison_belle_private.is_admin()));

create policy "maison_belle_product_images_admin_delete"
on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and (select maison_belle_private.is_admin()));

create policy "maison_belle_product_images_auth_insert_guard"
on storage.objects as restrictive for insert to authenticated
with check (bucket_id <> 'product-images' or (select maison_belle_private.is_admin()));

create policy "maison_belle_product_images_auth_update_guard"
on storage.objects as restrictive for update to authenticated
using (bucket_id <> 'product-images' or (select maison_belle_private.is_admin()))
with check (bucket_id <> 'product-images' or (select maison_belle_private.is_admin()));

create policy "maison_belle_product_images_auth_delete_guard"
on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'product-images' or (select maison_belle_private.is_admin()));

create policy "maison_belle_product_images_anon_insert_guard"
on storage.objects as restrictive for insert to anon
with check (bucket_id <> 'product-images');

create policy "maison_belle_product_images_anon_update_guard"
on storage.objects as restrictive for update to anon
using (bucket_id <> 'product-images')
with check (bucket_id <> 'product-images');

create policy "maison_belle_product_images_anon_delete_guard"
on storage.objects as restrictive for delete to anon
using (bucket_id <> 'product-images');

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'products'
    ) then
      alter publication supabase_realtime add table public.products;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'categories'
    ) then
      alter publication supabase_realtime add table public.categories;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'brands'
    ) then
      alter publication supabase_realtime add table public.brands;
    end if;
  end if;
end;
$$;

commit;