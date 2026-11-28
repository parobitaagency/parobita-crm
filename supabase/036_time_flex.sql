alter table meetings add column if not exists time_flex boolean not null default false;
alter table meetings add column if not exists contact_unknown boolean not null default false;

-- Esnek toplantının bitişi = o günün 19:00'u
create or replace function meeting_end(s timestamptz, dur int, flex boolean) returns timestamptz language sql immutable as $$
  select case when flex then (date_trunc('day', s at time zone 'Europe/Istanbul') + interval '19 hours') at time zone 'Europe/Istanbul'
              else s + make_interval(mins => dur) end $$;

-- Kısayol tarihi saatsiz (yyyy-MM-dd) gönderirse = gün belli, saat esnek
create or replace function meetings_flex_from_date() returns trigger language plpgsql as $$
begin
  if new.scheduled_at is not null and not new.time_flex
     and (new.scheduled_at at time zone 'Europe/Istanbul')::time = '00:00' then
    new.time_flex := true;
    new.scheduled_at := new.scheduled_at + interval '10 hours';
  end if;
  return new;
end $$;
drop trigger if exists meetings_flex on meetings;
create trigger meetings_flex before insert on meetings for each row execute function meetings_flex_from_date();

drop view if exists public.meetings_missing;
drop view if exists public.meetings_awaiting_result;
create view public.meetings_missing as
  select m.*, l.business_name from public.meetings m join public.leads l on l.id = m.lead_id
  where m.status = 'planli' and (m.scheduled_at is null or (coalesce(trim(m.contact_name),'') = '' and not m.contact_unknown));
create view public.meetings_awaiting_result as
  select m.*, l.business_name from public.meetings m join public.leads l on l.id = m.lead_id
  where m.status = 'planli' and not m.result_entered and m.scheduled_at is not null
    and meeting_end(m.scheduled_at, m.duration_min, m.time_flex) < now();
alter view public.meetings_missing set (security_invoker = on);
alter view public.meetings_awaiting_result set (security_invoker = on);

CREATE OR REPLACE FUNCTION public.generate_notifications()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  m record; d record; p record;
  loc timestamp := now() at time zone 'Europe/Istanbul';
  today text := to_char(loc, 'YYYYMMDD');
  day_start timestamptz := date_trunc('day', loc) at time zone 'Europe/Istanbul';
  q text;
begin
  -- 1) Eksik bilgili toplantı: hemen, 1 saat sonra, akşam 21:00, her sabah 09:00
  for m in select mt.*, l.business_name from meetings mt join leads l on l.id = mt.lead_id
           where mt.status = 'planli' and (mt.scheduled_at is null or (coalesce(trim(mt.contact_name), '') = '' and not mt.contact_unknown))
             and mt.created_at > now() - interval '14 days'
  loop
    perform notify(array_append(m.attendees, m.created_by), 'eksik', '⚠️ Eksik bilgi: ' || m.business_name,
      concat_ws(' ', case when m.scheduled_at is null then 'Toplantı saati girilmedi.' end,
                     case when coalesce(trim(m.contact_name), '') = '' and not m.contact_unknown then 'Yetkili adı girilmedi.' end),
      '/toplantilar', 'eksik-ilk-' || m.id, m.id);
    if now() > m.created_at + interval '1 hour' then
      perform notify(array_append(m.attendees, m.created_by), 'eksik', '⚠️ Hâlâ eksik: ' || m.business_name, 'Toplantı bilgilerini tamamla.', '/toplantilar', 'eksik-1s-' || m.id, m.id);
    end if;
    if extract(hour from loc) >= 21 then
      perform notify(array_append(m.attendees, m.created_by), 'eksik', '⚠️ Eksik toplantı: ' || m.business_name, 'Gün bitmeden saati ve ismi gir.', '/toplantilar', 'eksik-aksam-' || today || '-' || m.id, m.id);
    end if;
    if extract(hour from loc) >= 9 and m.created_at < day_start then
      perform notify(array_append(m.attendees, m.created_by), 'eksik', '⚠️ Eksik toplantı: ' || m.business_name, 'Dünden kalan eksik bilgi var.', '/toplantilar', 'eksik-sabah-' || today || '-' || m.id, m.id);
    end if;
  end loop;

  -- 2) Toplantıdan 1 saat önce
  for m in select mt.*, l.business_name, l.district from meetings mt join leads l on l.id = mt.lead_id
           where mt.status = 'planli' and not mt.time_flex and mt.scheduled_at between now() and now() + interval '65 minutes'
  loop
    perform notify(array_append(m.attendees, m.created_by), 'yaklasan',
      '📅 ' || to_char(m.scheduled_at at time zone 'Europe/Istanbul', 'HH24:MI') || ' · ' || m.business_name,
      concat_ws(' · ', 'Toplantıya 1 saat var', m.contact_name, m.district), '/toplantilar', 'once-' || m.id, m.id);
  end loop;

  -- 2b) Saati esnek toplantı: o gün 09:00'da hatırlat
  if extract(hour from loc) >= 9 then
    for m in select mt.*, l.business_name, l.district from meetings mt join leads l on l.id = mt.lead_id
             where mt.status = 'planli' and mt.time_flex and mt.scheduled_at >= day_start and mt.scheduled_at < day_start + interval '1 day'
    loop
      perform notify(array_append(m.attendees, m.created_by), 'yaklasan', '🌤 Bugün gün içinde · ' || m.business_name,
        concat_ws(' · ', 'Saat esnek, müsait olunca uğra', m.contact_name, m.district), '/toplantilar', 'esnek-' || m.id, m.id);
    end loop;
  end if;

  -- 3) "Nasıl geçti?": bitişte, 1 saat sonra, akşam 21:00, sonra her sabah 09:00
  for m in select mt.*, l.business_name from meetings mt join leads l on l.id = mt.lead_id
           where mt.status = 'planli' and not mt.result_entered and mt.scheduled_at is not null
             and meeting_end(mt.scheduled_at, mt.duration_min, mt.time_flex) < now()
             and mt.scheduled_at > now() - interval '30 days'
  loop
    perform notify(array_append(m.attendees, m.created_by), 'sonuc', '🤝 ' || m.business_name || ' nasıl geçti?', 'Sonucu gir: satış, düşünüyor ya da kayıp.', '/toplantilar', 'sonuc-bitis-' || m.id, m.id);
    if now() > meeting_end(m.scheduled_at, m.duration_min, m.time_flex) + interval '1 hour' then
      perform notify(array_append(m.attendees, m.created_by), 'sonuc', '🤝 ' || m.business_name || ' sonucu hâlâ yok', 'Unutmadan gir.', '/toplantilar', 'sonuc-1s-' || m.id, m.id);
    end if;
    if extract(hour from loc) >= 21 then
      perform notify(array_append(m.attendees, m.created_by), 'sonuc', '🤝 ' || m.business_name || ' nasıl geçti?', 'Gün bitmeden sonucu gir.', '/toplantilar', 'sonuc-aksam-' || today || '-' || m.id, m.id);
    end if;
    if extract(hour from loc) >= 9 and m.scheduled_at < day_start then
      perform notify(array_append(m.attendees, m.created_by), 'sonuc', '🤝 ' || m.business_name || ' sonucu bekleniyor', 'Dünden kalan toplantı sonucu girilmedi.', '/toplantilar', 'sonuc-sabah-' || today || '-' || m.id, m.id);
    end if;
  end loop;

  -- 4) Satış takibi: önce ara, sonra çat kapı
  for d in select dl.*, l.business_name from deals dl join leads l on l.id = dl.lead_id
           where dl.stage in ('demo','teklif','dusunuyor') and dl.next_followup_at <= now()
  loop
    perform notify(array[d.owner_id, d.caller_id], 'takip',
      case when d.followup_step = 'cat_kapi' then '🚪 Çat kapı zamanı: ' else '📞 Takip zamanı: ' end || d.business_name,
      case when d.followup_step = 'cat_kapi' then 'Aramaya dönmediler. Habersiz uğra.' else 'Bugün ara, ne düşündüklerini sor.' end,
      '/satislar', 'takip-' || to_char(d.next_followup_at, 'YYYYMMDDHH24MI') || '-' || d.id, d.id);
  end loop;

  -- 5) 14:00 olmuş, bugün hiç arama yok (Pazar hariç)
  if extract(hour from loc) >= 14 and extract(isodow from loc) < 7 then
    for p in select r.id from rivalry r where r.today_calls = 0 loop
      perform notify(array[p.id], 'hatirlatma', 'Saat 14:00 oldu ☎︎', 'Bugün henüz tek arama yok. Telefonu al.', '/', 'arama0-' || today, null);
    end loop;
  end if;

  -- 6) Günlük motivasyon, 10:00
  if extract(hour from loc) >= 10 then
    q := quote_line();
    for p in select id from profiles loop
      perform notify(array[p.id], 'motivasyon', 'Parobita', q, '/', 'motiv-' || today, null);
    end loop;
  end if;
end $function$
;

notify pgrst, 'reload schema';
