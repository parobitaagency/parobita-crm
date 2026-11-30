-- Ortaklar arası rekabet bildirimleri:
--  1) Biri aramaya başlayınca (90 dk aradan sonra ilk arama) diğerine haber
--  2) Biri maratona girince diğerine haber
--  3) Biri son 1 saatte ≥10 arama yaparken diğeri 90 dk'dır aramıyorsa "geride kalıyorsun"
--  4) Biri günün 50/100/150. aramasını geçince diğerine haber
--  5) 20:15 gün sonu karşılaştırması: "Bugünü X kazandı"

create or replace function rival_notifications() returns void
language plpgsql security definer set search_path = public as $$
declare
  tz constant text := 'Europe/Istanbul';
  loc timestamp := now() at time zone tz;
  day_start timestamptz := date_trunc('day', loc) at time zone tz;
  d text := to_char(loc, 'YYYYMMDD');
  u record; v record; c record; m record;
  others uuid[];
  n_today int; n_hour int; v_today int; v_recent int;
  ms int;
  w record; l record;
begin
  for u in select id, split_part(full_name, ' ', 1) as ad from profiles where role in ('owner','caller') loop
    others := array(select id from profiles where role in ('owner','caller') and id <> u.id);
    n_today := (select count(*) from calls where user_id = u.id and called_at >= day_start);

    -- 1) Aramaya başladı
    select * into c from calls where user_id = u.id and called_at > now() - interval '3 minutes' order by called_at limit 1;
    if found and not exists (select 1 from calls where user_id = u.id and called_at < c.called_at and called_at > c.called_at - interval '90 minutes')
       and not exists (select 1 from marathons where user_id = u.id and started_at > now() - interval '5 minutes') then
      perform notify(others, 'rakip', '📞 ' || u.ad || ' aramaya başladı',
        case when n_today <= 1 then 'Bugünün ilk araması. Sen de başla, geride kalma.'
             else 'Bugün ' || n_today || ' aramada. Sen de başla.' end,
        '/', 'basladi-' || c.id);
    end if;

    -- 2) Maratona girdi
    for m in select * from marathons where user_id = u.id and started_at > now() - interval '3 minutes' loop
      perform notify(others, 'rakip', '🏃 ' || u.ad || ' maratona girdi',
        m.target || ' arama hedefiyle başladı. Yetişebilir misin?', '/', 'maraton-' || m.id);
    end loop;

    -- 4) Eşik geçti (50, 100, 150, …)
    if n_today >= 50 then
      ms := (n_today / 50) * 50;
      perform notify(others, 'rakip', '🔥 ' || u.ad || ' bugün ' || ms || ' aramayı geçti', null, '/', 'esik-' || u.id || '-' || d || '-' || ms);
    end if;

    -- 3) Diğeri aramıyorsa (10:00–19:30, 2 saatte en fazla bir kez)
    if loc::time between '10:00' and '19:30' then
      n_hour := (select count(*) from calls where user_id = u.id and called_at > now() - interval '60 minutes');
      if n_hour >= 10 then
        for v in select id from profiles where id = any(others) loop
          v_recent := (select count(*) from calls where user_id = v.id and called_at > now() - interval '90 minutes');
          if v_recent = 0 and not exists (select 1 from marathons where user_id = v.id and finished_at is null and not abandoned) then
            v_today := (select count(*) from calls where user_id = v.id and called_at >= day_start);
            perform notify(array[v.id], 'rakip', '⏰ ' || u.ad || ' son 1 saatte ' || n_hour || ' arama yaptı',
              'Bugün ' || u.ad || ' ' || n_today || ', sen ' || v_today || '. Fark açılıyor.', '/',
              'geride-' || d || '-' || (extract(hour from loc)::int / 2));
          end if;
        end loop;
      end if;
    end if;
  end loop;

  -- 5) Gün sonu 20:15
  if loc::time >= '20:15' and loc::time < '21:00'
     and exists (select 1 from calls where called_at >= day_start) then
    for v in
      select p.id, split_part(p.full_name, ' ', 1) as ad,
             (select count(*) from calls cl where cl.user_id = p.id and cl.called_at >= day_start) as n,
             (select count(*) from calls cl where cl.user_id = p.id and cl.called_at >= day_start and cl.outcome = 'toplanti') as t
      from profiles p where p.role in ('owner','caller')
    loop
      -- rakip = bu kişi hariç en çok arayan
      select p.id, split_part(p.full_name, ' ', 1) as ad,
             (select count(*) from calls cl where cl.user_id = p.id and cl.called_at >= day_start) as n,
             (select count(*) from calls cl where cl.user_id = p.id and cl.called_at >= day_start and cl.outcome = 'toplanti') as t
        into w from profiles p where p.role in ('owner','caller') and p.id <> v.id order by 3 desc limit 1;
      if not found then continue; end if;
      perform notify(array[v.id], 'gunsonu',
        case when v.n > w.n or (v.n = w.n and v.t > w.t) then '🏆 Bugünü sen kazandın'
             when v.n = w.n and v.t = w.t then '🤝 Bugün berabere'
             else '🏆 Bugünü ' || w.ad || ' kazandı' end,
        'Sen ' || v.n || ' arama · ' || v.t || ' toplantı — ' || w.ad || ' ' || w.n || ' arama · ' || w.t || ' toplantı'
          || case when v.n < w.n then '. Fark ' || (w.n - v.n) || ', yarın kapat.'
                  when v.n > w.n then '. ' || (v.n - w.n) || ' farkla öndesin.' else '.' end,
        '/', 'gunsonu-' || d);
    end loop;
  end if;
end $$;

select cron.unschedule('rival_notifications') where exists (select 1 from cron.job where jobname = 'rival_notifications');
select cron.schedule('rival_notifications', '* * * * *', 'select public.rival_notifications()');
