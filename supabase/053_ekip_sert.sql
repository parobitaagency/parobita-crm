-- 053: her gün daha sert (Burak: "her gün biraz daha agresif olsun", sadece ekip konusu). Gün sayısı 4 Ara'dan itibaren.
create or replace function ekip_hatirlat() returns void language plpgsql security definer set search_path = public as $$
declare
  h int := extract(hour from now() at time zone 'Europe/Istanbul');
  d date := (now() at time zone 'Europe/Istanbul')::date;
  n int := greatest(1, d - date '2026-12-04' + 1); -- kaçıncı gün
  slot int; k uuid; msgs text[]; t text;
begin
  if not coalesce((select "on" from flags where name = 'ekip_hatirlat'), false) then return; end if;
  slot := case when h = 11 then 1 when h = 15 then 2 when h = 19 then 3 else null end;
  if slot is null then return; end if;
  select id into k from profiles where full_name ilike 'Korhan%' limit 1;
  if k is null then return; end if;
  if n <= 2 then
    t := '👥 Arayıcı ekip';
    msgs := array['Ekibi kur artık. Bugün kime yazdın?', 'Arayıcı ekip işi sende. Bugünkü adımın ne?', 'Ekip nerede? Bir aday bul, bugün.'];
  elsif n <= 4 then
    t := '👥 Ekip nerede?';
    msgs := array['Ekip nerede Korhan?', 'Kolpa mıydı o ekip işi?', n || '. gün. Ekip hâlâ yok.', 'Ekibi kurmadan bu iş büyümüyor. Kur artık.'];
  elsif n <= 7 then
    t := '⚠️ ' || n || '. GÜN — EKİP YOK';
    msgs := array['EKİP NEREDE? ' || n || ' gündür aynı mesaj.', 'Kolpa mıydı bu ekip işi? Cevap ver.', 'Söz vermiştin. ' || n || ' gün geçti. Ekip yok.', 'Bugün bir kişiyle görüşmeden yatma. EKİP.'];
  else
    t := '🚨 ' || n || ' GÜNDÜR EKİP YOK';
    msgs := array['EKİBİ KUR ARTIK. ' || n || ' GÜN OLDU.', 'EKİP NEREDE KORHAN? ' || n || ' GÜNDÜR KOLPA MI?', n || ' gün. Hâlâ tek arayıcı yok. Bu iş böyle büyümez.', 'Ekip kurulmadıkça bu bildirim her gün daha sert gelecek.'];
  end if;
  insert into notifications(user_id, kind, title, body, url, dedupe_key)
  values (k, 'ekip', t, msgs[1 + ((n * 3 + slot) % array_length(msgs, 1))], '/', 'ekip-' || d || '-' || slot)
  on conflict do nothing;
end $$;

notify pgrst, 'reload schema';
