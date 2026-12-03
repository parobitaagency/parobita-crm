-- 052: Korhan'a günde 3 kez "arayıcı ekibi kur" hatırlatması (Burak'ın isteği, 4 Ara 2026).
-- Korhan "ekibi kurdum" deyip Burak durdurana kadar sürer. Durdurmak: update flags set on=false where name='ekip_hatirlat';
create table if not exists flags (name text primary key, "on" boolean not null default true, note text, updated_at timestamptz default now());
alter table flags enable row level security;
drop policy if exists flags_read on flags;
create policy flags_read on flags for select using (auth.uid() is not null);
drop policy if exists flags_owner on flags;
create policy flags_owner on flags for update using (is_owner()) with check (is_owner());
insert into flags(name, "on", note) values ('ekip_hatirlat', true, 'Korhan ekibi kurana kadar günde 3 hatırlatma') on conflict (name) do nothing;

create or replace function ekip_hatirlat() returns void language plpgsql security definer set search_path = public as $$
declare
  h int := extract(hour from now() at time zone 'Europe/Istanbul');
  d date := (now() at time zone 'Europe/Istanbul')::date;
  slot int; k uuid;
  msgs text[] := array[
    'Ekip ne durumda? Bugün bir arayıcı adayıyla konuştun mu?',
    'Arayıcı ekip = her gün arama. Bugün ilan ver ya da 1 kişiye yaz.',
    'Toplantı başı ücretle arayıcı: risk yok, sabit maaş yok. Kimi aradın?',
    'Biz aramayınca para gelmiyor. Bizim yerimize arayacak kişiyi bul.',
    'Ekibi kurma işi sende. Bugünkü adımın ne?',
    'Tek günlük düzenli arama 5 toplantı, 3 satış getirdi. Bunu her gün yapacak ekip lazım.'
  ];
begin
  if not coalesce((select "on" from flags where name = 'ekip_hatirlat'), false) then return; end if;
  slot := case when h = 11 then 1 when h = 15 then 2 when h = 19 then 3 else null end;
  if slot is null then return; end if;
  select id into k from profiles where full_name ilike 'Korhan%' limit 1;
  if k is null then return; end if;
  insert into notifications(user_id, kind, title, body, url, dedupe_key)
  values (k, 'ekip', '👥 Arayıcı ekip', msgs[1 + ((extract(doy from d)::int * 3 + slot) % array_length(msgs, 1))], '/', 'ekip-' || d || '-' || slot)
  on conflict do nothing;
end $$;

select cron.unschedule('ekip_hatirlat') where exists (select 1 from cron.job where jobname = 'ekip_hatirlat');
select cron.schedule('ekip_hatirlat', '*/15 * * * *', 'select public.ekip_hatirlat()');
notify pgrst, 'reload schema';
