create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role text not null default 'owner' check (role in ('owner','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null unique,
  category text,
  description text,
  logo_url text,
  cover_url text,
  phone text,
  whatsapp text,
  email text,
  website text,
  address text,
  city text,
  state text,
  postal_code text,
  opening_hours jsonb not null default '{}'::jsonb,
  theme_color text not null default '#2563EB',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  display_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid references public.product_categories(id) on delete set null,
  name text not null,
  description text,
  image_url text,
  price numeric(12,2),
  discounted_price numeric(12,2),
  is_available boolean not null default true,
  is_featured boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  price numeric(12,2),
  duration text,
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  message text not null,
  status text not null default 'new' check (status in ('new','contacted','resolved','archived')),
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  event_type text not null check (event_type in (
    'storefront_visit','qr_visit','product_click','whatsapp_click','phone_click','enquiry_submission'
  )),
  session_id text,
  referrer_type text,
  created_at timestamptz not null default now()
);

create table if not exists public.advertisements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  image_url text,
  destination_url text,
  placement text not null,
  status text not null default 'inactive' check (status in ('active','inactive')),
  start_date timestamptz not null default now(),
  end_date timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  reporter_email text,
  reason text not null,
  description text,
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_businesses_owner on public.businesses(owner_id);
create index if not exists idx_businesses_slug on public.businesses(slug);
create index if not exists idx_products_business on public.products(business_id);
create index if not exists idx_services_business on public.services(business_id);
create index if not exists idx_enquiries_business on public.enquiries(business_id);
create index if not exists idx_analytics_business_created on public.analytics_events(business_id, created_at desc);
create index if not exists idx_advertisements_active on public.advertisements(status, placement, start_date, end_date);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), new.email)
  on conflict (id) do update set full_name=excluded.full_name,email=excluded.email,updated_at=now();
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert or update on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id=auth.uid() and role='admin');
$$;

alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.services enable row level security;
alter table public.enquiries enable row level security;
alter table public.analytics_events enable row level security;
alter table public.advertisements enable row level security;
alter table public.reports enable row level security;
alter table public.platform_settings enable row level security;

create policy profiles_self on public.profiles for select using (id=auth.uid() or public.is_admin());
create policy profiles_update_self on public.profiles for update using (id=auth.uid()) with check (id=auth.uid() and role=(select role from public.profiles where id=auth.uid()));

create policy public_read_published_business on public.businesses for select using (is_published=true or owner_id=auth.uid() or public.is_admin());
create policy owner_manage_business on public.businesses for all using (owner_id=auth.uid() or public.is_admin()) with check (owner_id=auth.uid() or public.is_admin());

create policy public_read_published_categories on public.product_categories for select using (exists (select 1 from public.businesses b where b.id=business_id and b.is_published=true) or exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());
create policy owner_manage_categories on public.product_categories for all using (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin()) with check (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());

create policy public_read_published_products on public.products for select using (exists (select 1 from public.businesses b where b.id=business_id and b.is_published=true) or exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());
create policy owner_manage_products on public.products for all using (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin()) with check (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());

create policy public_read_published_services on public.services for select using (exists (select 1 from public.businesses b where b.id=business_id and b.is_published=true) or exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());
create policy owner_manage_services on public.services for all using (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin()) with check (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());

create policy owner_read_enquiries on public.enquiries for select using (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());
create policy owner_manage_enquiries on public.enquiries for update using (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin()) with check (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());
create policy owner_delete_enquiries on public.enquiries for delete using (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());
create policy public_submit_enquiries on public.enquiries for insert with check (length(customer_name) between 2 and 100 and length(customer_phone) between 7 and 30 and length(message) between 3 and 2000 and exists (select 1 from public.businesses b where b.id=business_id and b.is_published=true));

create policy owner_read_analytics on public.analytics_events for select using (exists (select 1 from public.businesses b where b.id=business_id and b.owner_id=auth.uid()) or public.is_admin());
create policy public_write_limited_analytics on public.analytics_events for insert with check (event_type in ('storefront_visit','qr_visit','product_click','whatsapp_click','phone_click','enquiry_submission') and session_id is not null and length(session_id)<=80 and exists (select 1 from public.businesses b where b.id=business_id and b.is_published=true));

create policy public_read_active_ads on public.advertisements for select using (status='active' and start_date<=now() and end_date>=now());
create policy admin_manage_ads on public.advertisements for all using (public.is_admin()) with check (public.is_admin());

create policy owner_create_report on public.reports for insert with check (exists (select 1 from public.businesses b where b.id=business_id));
create policy admin_manage_reports on public.reports for all using (public.is_admin()) with check (public.is_admin());
create policy public_read_settings on public.platform_settings for select using (true);
create policy admin_manage_settings on public.platform_settings for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('business-assets','business-assets',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create policy business_assets_public_read on storage.objects for select using (bucket_id='business-assets');
create policy business_assets_owner_write on storage.objects for insert with check (bucket_id='business-assets' and auth.uid()::text=(storage.foldername(name))[1]);
create policy business_assets_owner_update on storage.objects for update using (bucket_id='business-assets' and auth.uid()::text=(storage.foldername(name))[1]) with check (bucket_id='business-assets' and auth.uid()::text=(storage.foldername(name))[1]);
create policy business_assets_owner_delete on storage.objects for delete using (bucket_id='business-assets' and auth.uid()::text=(storage.foldername(name))[1]);
