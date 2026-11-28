-- 030: Toplantı girilince demo sitesi görevini (Claude routine) anında tetikle.
-- Anahtar Vault'ta 'routine_demo_token' adıyla durur (repoya girmez). Yoksa sessizce atlanır.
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

drop trigger if exists meetings_fire_demo on meetings;
create trigger meetings_fire_demo after insert on meetings
  for each row execute function fire_demo_routine();
