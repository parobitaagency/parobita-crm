-- Aylak gün: Pzt–Cmt, günde 10'dan az arama (o gün 2+ toplantıya gitmediyse) = kaçış gibi sayılır.
-- Maratondan kaçıştaki gibi seviye düşer (Bahaneci → Kaplumbağa → Koltuk Pezevengi → Fakir),
-- kişiye bağırılır, diğerine 😂 gider. 16:00'da hâlâ 0 aramada olana önceden uyarı.

create table if not exists slacks (
  id bigserial primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  day date not null,
  calls int not null,
  created_at timestamptz default now(),
  unique (user_id, day)
);
alter table slacks enable row level security;
drop policy if exists slacks_read on slacks;
create policy slacks_read on slacks for select to authenticated using (true);

create or replace view public.rivalry as
select p.id, p.full_name,
  (select count(*) from calls c where c.user_id = p.id and c.called_at >= (date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')) as week_calls,
  (select count(*) from calls c where c.user_id = p.id and c.outcome = 'toplanti' and c.called_at >= (date_trunc('week', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')) as week_meetings,
  (select count(*) from calls c where c.user_id = p.id and c.called_at >= (date_trunc('day', now() at time zone 'Europe/Istanbul') at time zone 'Europe/Istanbul')) as today_calls,
  (select count(*) from marathons m where m.user_id = p.id and m.abandoned) as escapes,
  (select count(*) from marathons m where m.user_id = p.id and m.finished_at is not null and not m.abandoned and m.done >= m.target) as finished,
  greatest(0::bigint,
    (select count(*) from marathons m where m.user_id = p.id and m.abandoned)
    + (select count(*) from slacks s where s.user_id = p.id)
    - (select count(*) from marathons m where m.user_id = p.id and m.finished_at is not null and not m.abandoned and m.done >= m.target))::integer as ezik,
  (select count(*) from slacks s where s.user_id = p.id)::integer as slacks
from profiles p;


-- Türkçe büyük harf (i → İ, ı → I)
create or replace function tr_upper(s text) returns text language sql immutable as $f$
  select upper(replace(replace(s, 'i', 'İ'), 'ı', 'I')) $f$;

CREATE OR REPLACE FUNCTION public.detect_escapes()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare m record; n int := 0; who text; lvl int;
begin
  for m in select * from marathons
           where finished_at is null and last_activity_at < now() - interval '10 minutes'
  loop
    update marathons set finished_at = now(), abandoned = true where id = m.id;
    select full_name into who from profiles where id = m.user_id;
    select ezik into lvl from rivalry where id = m.user_id;
    -- kaçana: seviyesini bağır
    insert into notifications(user_id, kind, title, body, url)
    values (m.user_id, 'kacis', level_shout(lvl), 'Maratondan kaçtın: ' || m.done || '/' || m.target || '. Bunu herkes gördü.', '/');
    -- diğerlerine: 😂
    insert into notifications(user_id, kind, title, body, url)
    select p.id, 'kacis', split_part(who, ' ', 1) || ' maratondan kaçtı 😂',
           m.done || '/' || m.target || '''de bıraktı. Yeni unvanı: ' || tr_upper(level_name(lvl)) || ' 😂', '/'
      from profiles p where p.id <> m.user_id;
    n := n + 1;
  end loop;
  return n;
end $function$
;

create or replace function slack_check() returns void
language plpgsql security definer set search_path = public as $$
declare
  tz constant text := 'Europe/Istanbul';
  loc timestamp := now() at time zone tz;
  day_start timestamptz := date_trunc('day', loc) at time zone tz;
  d text := to_char(loc, 'YYYYMMDD');
  u record; n int; mt int; lvl int; ins int;
begin
  if extract(dow from loc) = 0 then return; end if; -- Pazar tatil

  for u in select id, split_part(full_name, ' ', 1) as ad from profiles where role in ('owner','caller') loop
    n := (select count(*) from calls where user_id = u.id and called_at >= day_start);
    mt := (select count(*) from meetings m where m.scheduled_at >= day_start and m.scheduled_at < day_start + interval '1 day'
             and m.status <> 'iptal' and (m.created_by = u.id or u.id = any(m.attendees)));
    if mt >= 2 then continue; end if; -- sahadaydı

    -- 16:00 uyarı
    if loc::time >= '16:00' and loc::time < '16:30' and n = 0 then
      lvl := coalesce((select ezik from rivalry where id = u.id), 0);
      perform notify(array[u.id], 'aylak', '🛋️ Bugün hâlâ 0 arama',
        '20:15''e kadar 10 aramayı geçmezsen unvanın ' || tr_upper(level_name(lvl + 1)) || ' olacak.', '/', 'aylak-uyari-' || d);
    end if;

    -- 20:15 hüküm
    if loc::time >= '20:15' and loc::time < '21:00' and n < 10 then
      insert into slacks(user_id, day, calls) values (u.id, loc::date, n) on conflict do nothing;
      get diagnostics ins = row_count;
      if ins = 1 then
        lvl := coalesce((select ezik from rivalry where id = u.id), 1);
        perform notify(array[u.id], 'aylak', level_shout(lvl),
          case when n = 0 then 'Bugün tek arama yok. Aylak gün sayıldı, herkes gördü.'
               else 'Bugün sadece ' || n || ' arama. Aylak gün sayıldı, herkes gördü.' end, '/', 'aylak-' || d);
        perform notify(array(select id from profiles where role in ('owner','caller') and id <> u.id), 'aylak',
          u.ad || ' bugün aramadı 😂',
          case when n = 0 then 'Tek arama yok. ' else 'Sadece ' || n || ' arama. ' end || 'Yeni unvanı: ' || tr_upper(level_name(lvl)) || ' 😂',
          '/', 'aylak-' || u.id || '-' || d);
      end if;
    end if;
  end loop;
end $$;
revoke execute on function slack_check() from public, anon, authenticated;

select cron.unschedule('slack_check') where exists (select 1 from cron.job where jobname = 'slack_check');
select cron.schedule('slack_check', '*/5 * * * *', 'select public.slack_check()');
notify pgrst, 'reload schema';
