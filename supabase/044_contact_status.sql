-- Scriptable "Parobita Kisi" temizliği: rehberdeki numaraların CRM durumu (son 10 hane)
create or replace function sc_contact_status(t text, phones text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from profiles where shortcut_token = t;
  if uid is null then raise exception 'yetkisiz'; end if;
  return coalesce((
    select jsonb_object_agg(p, case when l.excluded_reason is not null then 'ayiklandi' else l.status end)
    from unnest(phones) p
    join lateral (select status, excluded_reason from leads where right(regexp_replace(phone, '\D', '', 'g'), 10) = p
                  order by updated_at desc nulls last limit 1) l on true
  ), '{}'::jsonb);
end $$;
grant execute on function sc_contact_status(text, text[]) to anon, authenticated;
notify pgrst, 'reload schema';
