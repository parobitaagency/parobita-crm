-- Rakip bildirimleri (30 Kas 2026, Burak'ın isteği):
-- 1) Biri aramaya başlayınca diğerlerine anında bildirim
-- 2) Biri maratona başlayınca diğerlerine anında bildirim
-- 3) Biri son 1 saatte arıyor, diğeri hiç aramıyorsa aramayana bildirim (en fazla 2 saatte bir)
-- 4) Gün sonu 20:00 karşılaştırma: kim kaç arama/toplantı yaptı, günü kim kazandı
-- Sessiz saatler (22:30–08:30) push fonksiyonunda zaten uygulanıyor.

create or replace function public.first_name(uid uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(split_part(full_name, ' ', 1), ''), 'Ortağın') from profiles where id = uid;
$$;

-- 1) Aramaya başladı: kişinin önceki 45 dakikada araması yoksa ve aktif maratonu yoksa
create or replace function public.rival_call_start() returns trigger language plpgsql security definer set search_path = public as $$
declare who text; others uuid[]; today text := to_char(now() at time zone 'Europe/Istanbul', 'YYYYMMDD-HH24MI');
begin
  if new.user_id is null or new.called_at < now() - interval '15 minutes' then return new; end if; -- çevrimdışı senkronla gelen eski aramalar sayılmaz
  if exists (select 1 from calls c where c.user_id = new.user_id and c.id <> new.id
               and c.called_at between new.called_at - interval '45 minutes' and new.called_at) then return new; end if;
  if exists (select 1 from marathons m where m.user_id = new.user_id and m.finished_at is null) then return new; end if;
  who := first_name(new.user_id);
  select array_agg(id) into others from profiles where id <> new.user_id;
  if others is null then return new; end if;
  perform notify(others, 'rakip', '📞 ' || who || ' aramaya başladı',
    'Sen ne yapıyorsun? Telefonu al.', '/', 'rival-start-' || new.user_id || '-' || today, null);
  return new;
end $$;
drop trigger if exists t_calls_rival_start on public.calls;
create trigger t_calls_rival_start after insert on public.calls for each row execute function public.rival_call_start();

-- 2) Maratona başladı
create or replace function public.rival_marathon_start() returns trigger language plpgsql security definer set search_path = public as $$
declare who text; others uuid[];
begin
  who := first_name(new.user_id);
  select array_agg(id) into others from profiles where id <> new.user_id;
  if others is null then return new; end if;
  perform notify(others, 'rakip', '🏃 ' || who || ' maratona başladı',
    new.target || ' arama hedefledi. Geride kalmak istemiyorsan sen de başla.', '/', 'rival-marathon-' || new.id, null);
  return new;
end $$;
drop trigger if exists t_marathons_rival on public.marathons;
create trigger t_marathons_rival after insert on public.marathons for each row execute function public.rival_marathon_start();

-- 3) + 4) Periyodik: arama farkı ve gün sonu karşılaştırması
create or replace function public.rival_notifications() returns void language plpgsql security definer set search_path = public as $$
declare
  loc timestamp := now() at time zone 'Europe/Istanbul';
  today text := to_char(loc, 'YYYYMMDD');
  day_start timestamptz := date_trunc('day', loc) at time zone 'Europe/Istanbul';
  hm int := extract(hour from loc)::int * 60 + extract(minute from loc)::int;
  a record; b record; p record;
  board text; top record; runner record; total int; body text; ttl text;
begin
  if extract(isodow from loc) = 7 then return; end if; -- pazar yok

  -- 3) Arama farkı: 09:30–20:00 arası
  if hm between 570 and 1200 then
    for b in
      select pr.id,
             (select count(*) from calls c where c.user_id = pr.id and c.called_at > now() - interval '60 minutes') as hour_calls,
             (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start) as day_calls
        from profiles pr
    loop
      continue when b.hour_calls > 0;
      continue when exists (select 1 from marathons m where m.user_id = b.id and m.finished_at is null);
      select pr.id,
             (select count(*) from calls c where c.user_id = pr.id and c.called_at > now() - interval '60 minutes') as hour_calls,
             (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start) as day_calls
        into a
        from profiles pr where pr.id <> b.id
       order by 2 desc limit 1;
      continue when a.id is null or a.hour_calls < 8;
      perform notify(array[b.id], 'rakip', '📵 ' || first_name(a.id) || ' arıyor, sen aramıyorsun',
        'Son 1 saatte ' || first_name(a.id) || ' ' || a.hour_calls || ' arama, sen 0. Bugün: ' ||
        first_name(a.id) || ' ' || a.day_calls || ' · sen ' || b.day_calls || '.',
        '/', 'rival-gap-' || today || '-' || (extract(hour from loc)::int / 2), null);
    end loop;
  end if;

  -- 4) Gün sonu: 20:00–20:30
  if hm between 1200 and 1230 then
    select sum(n) into total from (select count(*) n from calls where called_at >= day_start) s;
    if coalesce(total, 0) = 0 then return; end if;

    select string_agg(first_name(id) || ': ' || calls_n || ' arama · ' || meet_n || ' toplantı', E'\n' order by calls_n desc, meet_n desc)
      into board
      from (select pr.id,
                   (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start) calls_n,
                   (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start and c.outcome = 'toplanti') meet_n
              from profiles pr) s;

    -- Sıralama: önce arama sayısı, eşitse toplantı
    select pr.id,
           (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start) calls_n,
           (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start and c.outcome = 'toplanti') meet_n
      into top from profiles pr order by 2 desc, 3 desc limit 1;
    select pr.id,
           (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start) calls_n,
           (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start and c.outcome = 'toplanti') meet_n
      into runner from profiles pr where pr.id <> top.id order by 2 desc, 3 desc limit 1;

    for p in
      select pr.id,
             (select count(*) from calls c where c.user_id = pr.id and c.called_at >= day_start) calls_n
        from profiles pr
    loop
      if runner.id is not null and top.calls_n = runner.calls_n and top.meet_n = runner.meet_n then
        ttl := '🤝 Bugün berabere';
        body := board;
      elsif p.id = top.id then
        ttl := '🏆 Bugünü sen kazandın';
        body := concat_ws(E'\n', board, case when runner.id is not null and runner.calls_n = 0 then first_name(runner.id) || ' bugün hiç aramadı.' end);
      else
        ttl := '🥈 Bugünü ' || first_name(top.id) || ' kazandı';
        body := concat_ws(E'\n', board,
          case when p.calls_n = 0 then 'Sen bugün hiç aramadın. Yarın telafi et.'
               when top.calls_n > p.calls_n then 'Arada ' || (top.calls_n - p.calls_n) || ' arama fark var. Yarın kapat.' end);
      end if;
      perform notify(array[p.id], 'rakip', ttl, body, '/', 'rival-day-' || today, null);
    end loop;
  end if;
end $$;

revoke execute on function public.rival_notifications() from public, anon, authenticated;
revoke execute on function public.rival_call_start() from public, anon, authenticated;
revoke execute on function public.rival_marathon_start() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'rival_notifications';
select cron.schedule('rival_notifications', '*/5 * * * *', $c$select public.rival_notifications()$c$);
