alter table public.analytics_events drop constraint if exists analytics_events_event_type_check;
alter table public.analytics_events add constraint analytics_events_event_type_check
check (event_type in (
  'storefront_visit','qr_visit','product_click','whatsapp_click','phone_click',
  'enquiry_submission','booking_submission','booking_cancelled','order_submission'
));

create or replace function public.record_analytics_event(
  p_business_id uuid,
  p_event_type text,
  p_session_id text,
  p_referrer_type text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_event_type is null or p_event_type not in (
    'storefront_visit','qr_visit','product_click','whatsapp_click','phone_click',
    'enquiry_submission','booking_submission','booking_cancelled','order_submission'
  ) then
    raise exception 'Unsupported analytics event';
  end if;

  if p_session_id is null or length(p_session_id) not between 1 and 80 then
    raise exception 'Invalid analytics session';
  end if;

  if not exists (
    select 1 from public.businesses
    where id=p_business_id and is_published=true
  ) then
    raise exception 'Business is unavailable';
  end if;

  insert into public.analytics_events (
    business_id,event_type,session_id,referrer_type
  ) values (
    p_business_id,p_event_type,p_session_id,left(p_referrer_type,80)
  );
end;
$$;

revoke all on function public.record_analytics_event(uuid,text,text,text) from public;
grant execute on function public.record_analytics_event(uuid,text,text,text) to anon,authenticated;
