alter table public.businesses
  add column if not exists logo_position_x integer not null default 50
    check (logo_position_x between 0 and 100),
  add column if not exists logo_position_y integer not null default 50
    check (logo_position_y between 0 and 100);

alter table public.profiles
  add column if not exists avatar_path text,
  add column if not exists avatar_position_x integer not null default 50
    check (avatar_position_x between 0 and 100),
  add column if not exists avatar_position_y integer not null default 50
    check (avatar_position_y between 0 and 100);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('profile-avatars','profile-avatars',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  public=false,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists profile_avatar_owner_read on storage.objects;
create policy profile_avatar_owner_read on storage.objects
for select using (
  bucket_id='profile-avatars' and auth.uid()::text=(storage.foldername(name))[1]
);

drop policy if exists profile_avatar_owner_insert on storage.objects;
create policy profile_avatar_owner_insert on storage.objects
for insert with check (
  bucket_id='profile-avatars' and auth.uid()::text=(storage.foldername(name))[1]
);

drop policy if exists profile_avatar_owner_update on storage.objects;
create policy profile_avatar_owner_update on storage.objects
for update using (
  bucket_id='profile-avatars' and auth.uid()::text=(storage.foldername(name))[1]
) with check (
  bucket_id='profile-avatars' and auth.uid()::text=(storage.foldername(name))[1]
);

drop policy if exists profile_avatar_owner_delete on storage.objects;
create policy profile_avatar_owner_delete on storage.objects
for delete using (
  bucket_id='profile-avatars' and auth.uid()::text=(storage.foldername(name))[1]
);
