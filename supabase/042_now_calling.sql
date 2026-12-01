-- "Şu an aranan": kısayolun en son verdiği ve henüz sonucu girilmemiş lead (son 45 dk)
create or replace function now_calling() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(x) from (
    select l.id, l.business_name, l.niche, l.district, l.address, l.phone, l.rating, l.review_count,
           l.notes, l.maps_url, l.status, l.served_at,
           (select count(*) from calls c where c.lead_id = l.id) as prev_calls
    from leads l
    where l.served_by = auth.uid() and l.served_at > now() - interval '45 minutes'
      and not exists (select 1 from calls c where c.lead_id = l.id and c.user_id = auth.uid() and c.called_at >= l.served_at - interval '5 seconds')
    order by l.served_at desc limit 1
  ) x
$$;
grant execute on function now_calling() to authenticated;
notify pgrst, 'reload schema';
