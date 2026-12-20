alter table public.analytics_events drop constraint if exists analytics_events_event_type_check;
alter table public.analytics_events add constraint analytics_events_event_type_check
check (event_type in (
  'storefront_visit','qr_visit','product_click','whatsapp_click','phone_click',
  'enquiry_submission','booking_submission','booking_cancelled'
));

create table if not exists public.booking_services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  duration_minutes integer not null default 30 check (duration_minutes between 5 and 1440),
  price numeric(12,2),
  capacity integer not null default 1 check (capacity between 1 and 500),
  slot_interval_minutes integer not null default 30 check (slot_interval_minutes between 5 and 1440),
  is_active boolean not null default true,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.booking_availability (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  weekday integer not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (business_id, weekday, start_time, end_time),
  check (end_time > start_time)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  service_id uuid references public.booking_services(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  notes text,
  booking_date date not null,
  start_time time not null,
  end_time time not null,
  status text not null default 'pending'
    check (status in ('pending','confirmed','completed','cancelled','no_show')),
  source text not null default 'storefront',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);

create index if not exists idx_booking_services_business on public.booking_services(business_id);
create index if not exists idx_booking_availability_business on public.booking_availability(business_id, weekday);
create index if not exists idx_bookings_business_date on public.bookings(business_id, booking_date, start_time);

alter table public.booking_services enable row level security;
alter table public.booking_availability enable row level security;
alter table public.bookings enable row level security;

create policy public_read_active_booking_services on public.booking_services
for select using (is_active=true and exists (
  select 1 from public.businesses b where b.id=business_id and b.is_published=true
) or exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

create policy public_read_active_availability on public.booking_availability
for select using (is_active=true and exists (
  select 1 from public.businesses b where b.id=business_id and b.is_published=true
) or exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

create policy owner_manage_booking_services on public.booking_services
for all using (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
)) with check (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

create policy owner_manage_booking_availability on public.booking_availability
for all using (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
)) with check (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

create policy owner_read_bookings on public.bookings
for select using (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

create policy owner_manage_bookings on public.bookings
for update using (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
)) with check (exists (
  select 1 from public.businesses b where b.id=business_id
  and (b.owner_id=auth.uid() or public.is_admin())
));

create or replace function public.get_available_booking_slots(
  p_business_id uuid,
  p_service_id uuid,
  p_booking_date date
)
returns table(start_time time, end_time time, available_capacity integer)
language plpgsql security definer stable set search_path=public as $$
declare
  v_service public.booking_services%rowtype;
  v_weekday integer;
  v_window record;
  v_slot time;
  v_slot_end time;
  v_taken integer;
begin
  select * into v_service
  from public.booking_services
  where id=p_service_id and business_id=p_business_id and is_active=true;
  if not found then return; end if;
  if p_booking_date < current_date then return; end if;

  v_weekday := extract(dow from p_booking_date)::integer;
  for v_window in
    select * from public.booking_availability
    where business_id=p_business_id and weekday=v_weekday and is_active=true
  loop
    v_slot := v_window.start_time;
    while v_slot + make_interval(mins => v_service.duration_minutes) <= v_window.end_time loop
      v_slot_end := v_slot + make_interval(mins => v_service.duration_minutes);
      select count(*) into v_taken
      from public.bookings b
      where b.business_id=p_business_id
        and b.service_id=p_service_id
        and b.booking_date=p_booking_date
        and b.status in ('pending','confirmed')
        and b.start_time < v_slot_end
        and b.end_time > v_slot;
      if v_taken < v_service.capacity then
        start_time := v_slot;
        end_time := v_slot_end;
        available_capacity := v_service.capacity-v_taken;
        return next;
      end if;
      v_slot := v_slot + make_interval(mins => v_service.slot_interval_minutes);
    end loop;
  end loop;
end $$;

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

grant execute on function public.get_available_booking_slots(uuid,uuid,date) to anon,authenticated;
grant execute on function public.create_booking(uuid,uuid,text,text,text,text,date,time) to anon,authenticated;

drop policy if exists public_write_limited_analytics on public.analytics_events;
create policy public_write_limited_analytics on public.analytics_events
for insert with check (
  event_type in (
    'storefront_visit','qr_visit','product_click','whatsapp_click','phone_click',
    'enquiry_submission','booking_submission','booking_cancelled'
  )
  and session_id is not null
  and length(session_id)<=80
  and exists (
    select 1 from public.businesses b
    where b.id=business_id and b.is_published=true
  )
);
