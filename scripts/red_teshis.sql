-- Sadece okuma. Etkilenen kayıtları sayar; hiçbir şeyi değiştirmez.
-- Kullanım: python3 scripts/sql.py scripts/red_teshis.sql
with dup as (
  select bot_digits(phone) d, count(*) n,
         count(*) filter (where status in ('red','gecersiz','toplanti','musteri')) kesin,
         count(*) filter (where status in ('yeni','acmadi','sonra_ara','wp','uzun_vade')) acik
  from leads where bot_digits(phone) is not null group by 1 having count(*) > 1
), ezilen as (
  -- şu an açık durumda olup daha önce red/geçersiz denmiş lead'ler (red sonradan ezilmiş)
  select l.id, l.business_name, l.phone, l.status,
         (select max(c.called_at) from calls c where c.lead_id = l.id and c.outcome in ('red','gecersiz')) red_at
  from leads l
  where l.status in ('yeni','acmadi','sonra_ara','wp','uzun_vade')
    and exists (select 1 from calls c where c.lead_id = l.id and c.outcome in ('red','gecersiz'))
)
select json_build_object(
  'ayni_numara_grup', (select count(*) from dup),
  'ayni_numara_fazla_kayit', (select coalesce(sum(n - 1), 0) from dup),
  'redli_kopyasi_olan_acik_kayit', (select coalesce(sum(acik), 0) from dup where kesin > 0),
  'red_sonradan_ezilen', (select count(*) from ezilen),
  'ezilen_ornek', (select coalesce(json_agg(e), '[]') from (select * from ezilen order by red_at desc limit 30) e)
);
