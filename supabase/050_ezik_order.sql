-- 050: Seviye (ezik) kronolojik hesaplanır: kaçış/aylak gün +1, biten maraton -1 ama 0'ın altına inmez.
-- Önceden bitirilen maratonlar sonraki cezaları peşin ödemez (Korhan'ın 28 Kas maratonları 1-2 Ara aylak günlerini siliyordu).
create or replace function ezik_of(uid uuid) returns integer language plpgsql stable set search_path = public as $$
declare lvl int := 0; e record;
begin
  for e in
    select at, d from (
      select coalesce(finished_at, started_at) at, 1 d from marathons where user_id = uid and abandoned
      union all select created_at, 1 from slacks where user_id = uid
      union all select finished_at, -1 from marathons where user_id = uid and finished_at is not null and not abandoned and done >= target
    ) x order by at
  loop
    lvl := greatest(0, lvl + e.d);
  end loop;
  return lvl;
end $$;
create or replace view rivalry as  SELECT id,
    full_name,
    ( SELECT count(*) AS count
           FROM calls c
          WHERE c.user_id = p.id AND c.called_at >= (date_trunc('week'::text, (now() AT TIME ZONE 'Europe/Istanbul'::text)) AT TIME ZONE 'Europe/Istanbul'::text)) AS week_calls,
    ( SELECT count(*) AS count
           FROM calls c
          WHERE c.user_id = p.id AND c.outcome = 'toplanti'::text AND c.called_at >= (date_trunc('week'::text, (now() AT TIME ZONE 'Europe/Istanbul'::text)) AT TIME ZONE 'Europe/Istanbul'::text)) AS week_meetings,
    ( SELECT count(*) AS count
           FROM calls c
          WHERE c.user_id = p.id AND c.called_at >= (date_trunc('day'::text, (now() AT TIME ZONE 'Europe/Istanbul'::text)) AT TIME ZONE 'Europe/Istanbul'::text)) AS today_calls,
    ( SELECT count(*) AS count
           FROM marathons m
          WHERE m.user_id = p.id AND m.abandoned) AS escapes,
    ( SELECT count(*) AS count
           FROM marathons m
          WHERE m.user_id = p.id AND m.finished_at IS NOT NULL AND NOT m.abandoned AND m.done >= m.target) AS finished,
    ezik_of(p.id) AS ezik,
    (( SELECT count(*) AS count
           FROM slacks s
          WHERE s.user_id = p.id))::integer AS slacks
   FROM profiles p;;
notify pgrst, 'reload schema';
