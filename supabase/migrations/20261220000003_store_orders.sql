alter table public.booking_services
  add column if not exists catalog_service_id uuid
  references public.services(id) on delete set null;

with matching_catalogue_service as (
  select business_id,lower(trim(name)) as normalized_name,min(id::text)::uuid as service_id
  from public.services
  group by business_id,lower(trim(name))
  having count(*)=1
), matching_booking_service as (
  select business_id,lower(trim(name)) as normalized_name
  from public.booking_services
  group by business_id,lower(trim(name))
  having count(*)=1
)
update public.booking_services bs
set catalog_service_id=cs.service_id
from matching_catalogue_service cs
join matching_booking_service mb
  on mb.business_id=cs.business_id and mb.normalized_name=cs.normalized_name
where bs.catalog_service_id is null
  and bs.business_id=cs.business_id
  and lower(trim(bs.name))=cs.normalized_name;

create unique index if not exists idx_booking_services_catalog_service
  on public.booking_services(catalog_service_id)
  where catalog_service_id is not null;

alter table public.analytics_events drop constraint if exists analytics_events_event_type_check;
alter table public.analytics_events add constraint analytics_events_event_type_check
check (event_type in (
  'storefront_visit','qr_visit','product_click','whatsapp_click','phone_click',
  'enquiry_submission','booking_submission','booking_cancelled','order_submission'
));

create table if not exists public.store_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  delivery_address text not null,
  city text not null,
  postal_code text not null,
  notes text,
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  status text not null default 'pending'
    check (status in ('pending','confirmed','preparing','ready','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.store_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.store_orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 99),
  line_total numeric(12,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_store_orders_business_created
  on public.store_orders(business_id, created_at desc);
create index if not exists idx_store_order_items_order
  on public.store_order_items(order_id);

alter table public.store_orders enable row level security;
alter table public.store_order_items enable row level security;

drop policy if exists owner_read_store_orders on public.store_orders;
create policy owner_read_store_orders on public.store_orders
for select using (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

drop policy if exists owner_update_store_orders on public.store_orders;
create policy owner_update_store_orders on public.store_orders
for update using (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
)) with check (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

drop policy if exists owner_read_store_order_items on public.store_order_items;
create policy owner_read_store_order_items on public.store_order_items
for select using (exists (
  select 1 from public.store_orders o
  join public.businesses b on b.id=o.business_id
  where o.id=order_id and (b.owner_id=auth.uid() or public.is_admin())
));

create or replace function public.create_store_order(
  p_business_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_delivery_address text,
  p_city text,
  p_postal_code text,
  p_notes text,
  p_items jsonb
)
returns uuid
language plpgsql security definer set search_path=public as $$
declare
  v_order_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_product_name text;
  v_unit_price numeric(12,2);
  v_quantity integer;
  v_total numeric(12,2) := 0;
begin
  if length(trim(coalesce(p_customer_name,''))) not between 2 and 100
    or length(trim(coalesce(p_customer_phone,''))) not between 7 and 30
    or length(trim(coalesce(p_delivery_address,''))) not between 5 and 500
    or length(trim(coalesce(p_city,''))) not between 2 and 100
    or length(trim(coalesce(p_postal_code,''))) not between 3 and 20
    or length(coalesce(p_customer_email,'')) > 254
    or length(coalesce(p_notes,'')) > 2000 then
    raise exception 'Please provide valid customer and delivery details';
  end if;

  if not exists (
    select 1 from public.businesses
    where id=p_business_id and is_published=true
  ) then raise exception 'Business is unavailable'; end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Your cart is empty or contains too many items';
  end if;
  if jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Your cart is empty or contains too many items';
  end if;

  insert into public.store_orders (
    business_id,customer_name,customer_phone,customer_email,
    delivery_address,city,postal_code,notes,total_amount,status
  ) values (
    p_business_id,trim(p_customer_name),trim(p_customer_phone),
    nullif(trim(coalesce(p_customer_email,'')),''),
    trim(p_delivery_address),trim(p_city),trim(p_postal_code),
    nullif(trim(coalesce(p_notes,'')),''),
    0,'pending'
  ) returning id into v_order_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity not between 1 and 99 then
      raise exception 'Invalid product quantity';
    end if;

    select p.name,
      case
        when p.discounted_price is not null and p.discounted_price < p.price
          then p.discounted_price
        else p.price
      end
    into v_product_name,v_unit_price
    from public.products p
    where p.id=v_product_id
      and p.business_id=p_business_id
      and p.is_available=true
      and p.price is not null;
    if not found then
      raise exception 'A product is unavailable or does not have a listed price';
    end if;

    insert into public.store_order_items (
      order_id,product_id,product_name,unit_price,quantity,line_total
    ) values (
      v_order_id,v_product_id,v_product_name,v_unit_price,v_quantity,
      v_unit_price*v_quantity
    );
    v_total := v_total + v_unit_price*v_quantity;
  end loop;

  update public.store_orders set total_amount=v_total where id=v_order_id;
  return v_order_id;
end $$;

revoke all on function public.create_store_order(uuid,text,text,text,text,text,text,text,jsonb) from public;
grant execute on function public.create_store_order(uuid,text,text,text,text,text,text,text,jsonb) to anon,authenticated;

drop policy if exists public_write_limited_analytics on public.analytics_events;
create policy public_write_limited_analytics on public.analytics_events
for insert with check (
  event_type in (
    'storefront_visit','qr_visit','product_click','whatsapp_click','phone_click',
    'enquiry_submission','booking_submission','booking_cancelled','order_submission'
  )
  and session_id is not null
  and length(session_id)<=80
  and exists (
    select 1 from public.businesses b
    where b.id=business_id and b.is_published=true
  )
);

create or replace function public.create_booking(
  p_business_id uuid,
  p_service_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_notes text,
  p_booking_date date,
  p_start_time time
)
returns uuid
language plpgsql security definer set search_path=public as $$
declare
  v_service public.booking_services%rowtype;
  v_slot record;
  v_booking_id uuid;
begin
  if length(trim(coalesce(p_customer_name,''))) < 2
    or length(trim(coalesce(p_customer_name,''))) > 100
    or length(trim(coalesce(p_customer_phone,''))) < 7
    or length(trim(coalesce(p_customer_phone,''))) > 30 then
    raise exception 'Invalid customer details';
  end if;
  if not exists (
    select 1 from public.businesses
    where id=p_business_id and is_published=true
  ) then raise exception 'Business is unavailable'; end if;

  select * into v_service
  from public.booking_services
  where id=p_service_id and business_id=p_business_id and is_active=true;
  if not found then raise exception 'Booking service is unavailable'; end if;

  perform pg_advisory_xact_lock(hashtextextended(
    p_business_id::text || ':' || p_service_id::text || ':' || p_booking_date::text, 0
  ));

  select * into v_slot
  from public.get_available_booking_slots(p_business_id,p_service_id,p_booking_date)
  where start_time=p_start_time;
  if v_slot.start_time is null then raise exception 'This time slot is unavailable'; end if;

  insert into public.bookings (
    business_id,service_id,customer_name,customer_phone,customer_email,
    notes,booking_date,start_time,end_time,status,source
  ) values (
    p_business_id,p_service_id,trim(p_customer_name),trim(p_customer_phone),
    nullif(trim(coalesce(p_customer_email,'')),''),
    nullif(trim(coalesce(p_notes,'')),''),
    p_booking_date,v_slot.start_time,v_slot.end_time,'pending','storefront'
  ) returning id into v_booking_id;

  return v_booking_id;
end $$;
