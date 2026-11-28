-- 033: Demo sitelerinin parobita.agency alt alan adı. Worker <slug>.parobita.agency isteğini live_url'e yönlendirir.
alter table demo_sites add column if not exists slug text unique;
alter table demo_sites add column if not exists live_url text;

-- Worker'ın (anon anahtarla) okuduğu tek şey: slug -> yayınlanmış Lovable adresi.
create or replace function demo_target(s text) returns text
language sql stable security definer set search_path=public as $$
  select live_url from demo_sites where slug = lower(s) and status = 'hazir' and live_url is not null limit 1;
$$;
revoke all on function demo_target from public; grant execute on function demo_target to anon;

-- Görev yayınladıktan sonra çağırır.
create or replace function bot_demo_publish(t text, lead uuid, s text, live text) returns json
language plpgsql security definer set search_path=public as $$
begin perform bot_ok(t);
  update demo_sites set slug = lower(s), live_url = live where lead_id = lead;
  return json_build_object('ok', true, 'url', 'https://' || lower(s) || '.parobita.agency');
end $$;
revoke all on function bot_demo_publish from public; grant execute on function bot_demo_publish to anon;
notify pgrst, 'reload schema';
