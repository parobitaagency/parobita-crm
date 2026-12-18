-- 056: Arama molası 19–27 Aralık 2026 (Korhan'ın finalleri). Bu tarihlerde aylak gün cezası, rakip ve "masada kaldı" bildirimleri çalışmaz.
-- 28 Aralık'ta kendiliğinden geri gelir. cron.schedule aynı isimli işi günceller.
select cron.schedule('slack_check', '*/5 * * * *', $c$select public.slack_check() where (now() at time zone 'Europe/Istanbul')::date not between '2026-12-19' and '2026-12-27'$c$);
select cron.schedule('rival_notifications', '* * * * *', $c$select public.rival_notifications() where (now() at time zone 'Europe/Istanbul')::date not between '2026-12-19' and '2026-12-27'$c$);
select cron.schedule('potential_notifications', '*/5 * * * *', $c$select public.potential_notifications() where (now() at time zone 'Europe/Istanbul')::date not between '2026-12-19' and '2026-12-27'$c$);
