-- 031: Paralel çalışan görevler aynı işletmeyi iki kez kurmasın.
-- bot_demo_queue artık döndürdüğü işletmeleri 'kuruluyor' olarak kilitler.
-- 45 dk'dan eski 'kuruluyor' kayıtları (yarıda kalmış görev) yeniden sıraya girer.
alter table demo_sites drop constraint if exists demo_sites_status_check;
alter table demo_sites add constraint demo_sites_status_check check (status in ('kuruluyor','hazir','hata','atlandi'));

create or replace function bot_demo_queue(t text, lim int default 3) returns json
language plpgsql security definer set search_path=public as $$
declare res json;
begin perform bot_ok(t);
  with pick as (
    select l.id lead_id, m.id meeting_id, l.business_name, l.phone, l.niche, l.district, l.address, l.maps_url,
           l.rating, l.review_count, l.notes, m.scheduled_at, m.contact_name
    from meetings m join leads l on l.id = m.lead_id
    left join demo_sites d on d.lead_id = l.id
    where m.status = 'planli' and coalesce(l.source,'') <> 'test'
      and (m.scheduled_at is null or m.scheduled_at > now() - interval '1 day')
      and (d.id is null or (d.status = 'kuruluyor' and d.created_at < now() - interval '45 minutes'))
    order by m.scheduled_at nulls last
    limit lim
    for update of m skip locked
  ), claim as (
    insert into demo_sites(lead_id, meeting_id, status, note)
    select lead_id, meeting_id, 'kuruluyor', 'görev başladı' from pick
    on conflict (lead_id) do update set status = 'kuruluyor', created_at = now(), note = 'yeniden denendi'
    returning lead_id
  )
  select coalesce(json_agg(p), '[]'::json) into res from pick p where p.lead_id in (select lead_id from claim);
  return res;
end $$;

create or replace function fire_demo_routine() returns trigger
language plpgsql security definer set search_path=public, extensions, vault as $$
declare tok text;
begin
  if new.status <> 'planli' then return new; end if;
  if exists (select 1 from demo_sites d where d.lead_id = new.lead_id) then return new; end if;
  if exists (select 1 from leads l where l.id = new.lead_id and coalesce(l.source,'') = 'test') then return new; end if;
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'routine_demo_token' limit 1;
  if tok is null then return new; end if;
  perform net.http_post(
    url := 'https://api.anthropic.com/v1/claude_code/routines/trig_01NsGVVjFro51YYrpRYGTEei/fire',
    headers := jsonb_build_object('Authorization', 'Bearer ' || tok,
                                  'anthropic-beta', 'experimental-cc-routine-2026-04-01',
                                  'Content-Type', 'application/json'),
    body := jsonb_build_object('text', 'Yeni toplantı: ' || coalesce((select business_name from leads where id = new.lead_id), '?'))
  );
  return new;
end $$;
notify pgrst, 'reload schema';
