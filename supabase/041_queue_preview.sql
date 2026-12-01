-- Ayıklama: excluded_reason dolu lead aranmaz, listede gizlenir (geri alınabilir)
alter table leads add column if not exists excluded_reason text;
alter table leads add column if not exists excluded_at timestamptz;

-- Arama sırası = Lead'ler sayfasındaki liste: aynı fonksiyon iki yerde de kullanılır.
create or replace function call_queue_p(uid uuid, prefs jsonb, lim int default 400, horizon interval default '0'::interval)
returns setof leads language sql stable security definer set search_path = public as $$
  select l.* from leads l
  left join app_settings s on s.id = 1
  where l.assigned_to = uid and l.phone is not null and l.excluded_reason is null
    and (l.status in ('yeni','acmadi') or (l.status in ('sonra_ara','wp','uzun_vade') and l.call_back_at <= now() + horizon))
    and (coalesce(prefs->>'niche','') = '' or l.niche = prefs->>'niche')
    and (coalesce(prefs->>'district','') = '' or l.district ilike '%' || (prefs->>'district') || '%')
    and (jsonb_array_length(coalesce(prefs->'statuses','[]'::jsonb)) = 0
         or l.status in (select jsonb_array_elements_text(prefs->'statuses')))
  order by
    (l.source = 'test') desc,
    case when l.status in ('sonra_ara','wp','uzun_vade') then 0 else 1 end,
    case when prefs->>'sort' = 'yakin' then km(coalesce((prefs->>'olat')::float8, s.base_lat), coalesce((prefs->>'olng')::float8, s.base_lng), l.lat, l.lng) end nulls last,
    case prefs->>'sort' when 'puan' then -l.rating when 'yorum' then -l.review_count end nulls last,
    case when prefs->>'sort' = 'isim' then l.business_name end,
    case when l.status = 'yeni' then 1 else 2 end, l.list_date nulls last, l.sort_order nulls last, l.id
  limit lim
$$;

create or replace function call_queue(uid uuid, lim int default 400, horizon interval default '0'::interval)
returns setof leads language sql stable security definer set search_path = public as $$
  select * from call_queue_p(uid, (select coalesce(call_prefs, '{}'::jsonb) from profiles where id = uid), lim, horizon)
$$;

-- CRM: "Sıradaki aramalar" görünümü — kısayolun arayacağı sırayla birebir
create or replace function my_call_queue(prefs jsonb, lim int default 200) returns setof leads
language sql stable security definer set search_path = public as $$
  select * from call_queue_p(auth.uid(), prefs, lim, '0'::interval)
$$;
grant execute on function my_call_queue(jsonb, int) to authenticated;
