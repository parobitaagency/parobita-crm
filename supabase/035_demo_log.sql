create table if not exists demo_log(id bigserial primary key, at timestamptz default now(), fn text, info text);
alter table demo_log enable row level security;
create or replace function bot_demo_ping(t text, msg text) returns void
language plpgsql security definer set search_path=public as $$
begin insert into demo_log(fn, info) values ('ping', left(msg,500)); end $$;
grant execute on function bot_demo_ping(text,text) to anon;
-- queue çağrısını da logla
create or replace function demo_log_queue() returns trigger language plpgsql as $$
begin insert into demo_log(fn, info) values ('claim', new.lead_id::text || ' ' || new.status); return new; end $$;
drop trigger if exists demo_sites_log on demo_sites;
create trigger demo_sites_log after insert or update on demo_sites for each row execute function demo_log_queue();
notify pgrst, 'reload schema';
