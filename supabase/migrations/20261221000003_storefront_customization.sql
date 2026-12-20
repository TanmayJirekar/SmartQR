alter table public.businesses
  add column if not exists accent_color text not null default '#06B6D4'
    check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists storefront_style text not null default 'classic'
    check (storefront_style in ('classic','midnight','aurora')),
  add column if not exists cover_position_x integer not null default 50
    check (cover_position_x between 0 and 100),
  add column if not exists cover_position_y integer not null default 50
    check (cover_position_y between 0 and 100);
