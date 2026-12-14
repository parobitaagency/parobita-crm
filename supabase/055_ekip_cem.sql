-- 055: Ekibin ilk arayıcısı (Cem) — 14 Ara 2026, Burak'ın isteği
-- 1) setup_caller(email, ad): hesabı açılmış kişiyi 'caller' yapar, Burak'ın ve Korhan'ın hiç aranmamış
--    lead'lerinden 25'er tanesini ona atar (durumları 'yeni' kalır). Bir kez çalışır, tekrar çağrılırsa yeni lead atamaz.
-- 2) busy_slots(): takvim/saat seçicinin kapatacağı dolu aralıklar (işletme adı vermeden, arayıcı da görebilir).
-- 3) Toplantı çakışması: aynı aralığa (30 dk yol payıyla) ikinci toplantı girilirse herkese bildirim (arayıcı dahil).
-- 4) Arayıcıya kurucular arasındaki oyun bildirimleri gitmez (rakip, aylak, gün sonu, kaçış, ekip);
--    "nasıl geçti?" ve takip bildirimleri arayıcı yerine kuruculara gider; arayıcının toplantısına kurucular katılır.
-- 5) Arayıcının getirdiği anlaşma satışa dönünce ona bildirim gider.
-- Uygula: python3 scripts/sql.py supabase/055_ekip_cem.sql
-- Cem'in hesabı açılınca: python3 scripts/sql.py --q "select setup_caller('<cem e-posta>', 'Dikran Cem Çoban')"

-- ---------- 0) Kısa ad ----------
-- Listelerde, seçicilerde ve bildirimlerde tam adın ilk kelimesi yerine bu gösterilir (ör. "Dikran Cem Çoban" → "Cem").
alter table public.profiles add column if not exists nick text;

-- ---------- 1) Arayıcı kurulumu ----------
create or replace function public.setup_caller(mail text, ad text default 'Dikran Cem Çoban', per_owner int default 25, kisa text default 'Cem')
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid; o record; n int; total int := 0; had int;
begin
  select id into uid from auth.users where lower(email) = lower(mail);
  if uid is null then return jsonb_build_object('ok', false, 'error', 'Bu e-postayla hesap yok. Önce Supabase > Authentication > Add user ile hesabı aç.'); end if;
  insert into profiles(id, full_name, role, nick) values (uid, ad, 'caller', nullif(kisa, ''))
    on conflict (id) do update set role = 'caller', full_name = excluded.full_name, nick = excluded.nick;
  select count(*) into had from leads where assigned_to = uid;
  if had > 0 then return jsonb_build_object('ok', true, 'uid', uid, 'note', 'Zaten ' || had || ' lead atanmış, yeni atama yapılmadı.'); end if;
  for o in select id, full_name, nick from profiles where role = 'owner' order by full_name loop
    with pick as (
      select l.id from leads l
      where l.assigned_to = o.id and l.status = 'yeni' and l.excluded_reason is null and l.phone is not null
        and coalesce(l.source, '') <> 'test'
        and not exists (select 1 from calls c where c.lead_id = l.id)
        and not exists (select 1 from meetings m where m.lead_id = l.id)
        and (l.served_at is null or l.served_at < now() - interval '1 day')
      order by l.list_date nulls last, l.sort_order nulls last, l.id
      limit per_owner
    )
    update leads set assigned_to = uid, served_at = null, served_by = null, notes = concat_ws(' · ', nullif(notes, ''), 'Başlangıç listesi: ' || coalesce(nullif(o.nick, ''), split_part(o.full_name, ' ', 1)) || '''dan')
    where id in (select id from pick);
    get diagnostics n = row_count; total := total + n;
  end loop;
  return jsonb_build_object('ok', true, 'uid', uid, 'assigned', total);
end $$;
revoke all on function public.setup_caller(text, text, int, text) from public, anon, authenticated;

-- ---------- 2) Dolu aralıklar ----------
-- Planlı her toplantı (kim kurmuş olursa olsun; kurucular toplantılara birlikte gidiyor).
-- Arayıcı başkasının toplantısını göremediği için security definer, işletme adı dönmez.
create or replace function public.busy_slots(d1 timestamptz, d2 timestamptz, skip uuid default null)
returns table (starts_at timestamptz, ends_at timestamptz, flex boolean, who text)
language sql stable security definer set search_path = public as $$
  select m.scheduled_at, meeting_end(m.scheduled_at, m.duration_min, m.time_flex), m.time_flex,
         coalesce(nullif(p.nick, ''), split_part(p.full_name, ' ', 1), '')
  from meetings m left join profiles p on p.id = m.created_by
  where m.status = 'planli' and m.scheduled_at is not null
    and m.scheduled_at < d2 and meeting_end(m.scheduled_at, m.duration_min, m.time_flex) > d1
    and (skip is null or m.id <> skip)
    and auth.uid() is not null
  order by m.scheduled_at
$$;
grant execute on function public.busy_slots(timestamptz, timestamptz, uuid) to authenticated;

-- ---------- 3) Çakışma bildirimi ----------
create or replace function public.meeting_conflict_check() returns trigger language plpgsql security definer set search_path = public as $$
declare o record; nb text; ob text; who text; ow text; tgt uuid[];
begin
  if new.status <> 'planli' or new.scheduled_at is null or new.time_flex then return new; end if;
  if tg_op = 'UPDATE' and new.scheduled_at is not distinct from old.scheduled_at and new.status = old.status then return new; end if;
  for o in select m.*, l.business_name from meetings m join leads l on l.id = m.lead_id
           where m.id <> new.id and m.status = 'planli' and m.scheduled_at is not null and not m.time_flex
             and new.scheduled_at < m.scheduled_at + make_interval(mins => m.duration_min + 30)
             and m.scheduled_at < new.scheduled_at + make_interval(mins => new.duration_min + 30)
  loop
    select business_name into nb from leads where id = new.lead_id;
    select coalesce(nullif(nick, ''), split_part(full_name, ' ', 1)) into who from profiles where id = new.created_by;
    select coalesce(nullif(nick, ''), split_part(full_name, ' ', 1)) into ow from profiles where id = o.created_by;
    tgt := array(select id from profiles where role = 'owner') || array[new.created_by, o.created_by] || new.attendees || o.attendees;
    perform notify(tgt, 'cakisma', '⚠️ Toplantı çakışması',
      coalesce(who, '?') || ': ' || nb || ' · ' || to_char(new.scheduled_at at time zone 'Europe/Istanbul', 'DD.MM HH24:MI')
      || ' — ' || coalesce(ow, '?') || ': ' || o.business_name || ' · ' || to_char(o.scheduled_at at time zone 'Europe/Istanbul', 'HH24:MI')
      || '. Aralarında 30 dk yol payı yok, biri yeniden planlanmalı.',
      '/toplantilar', 'cakisma-' || new.id || '-' || o.id || '-' || extract(epoch from new.scheduled_at)::bigint, new.id);
  end loop;
  return new;
end $$;
drop trigger if exists t_meetings_conflict on public.meetings;
create trigger t_meetings_conflict after insert or update of scheduled_at, status on public.meetings
  for each row execute function public.meeting_conflict_check();

-- ---------- 4) Arayıcının toplantısına kurucular katılır ----------
create or replace function public.meeting_caller_attendees() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from profiles where id = new.created_by and role = 'caller') then
    new.attendees := array(select id from profiles where role = 'owner');
  end if;
  return new;
end $$;
drop trigger if exists t_meetings_caller on public.meetings;
create trigger t_meetings_caller before insert on public.meetings for each row execute function public.meeting_caller_attendees();

-- ---------- 4b) Bildirim süzgeci ----------
-- Arayıcıya: kurucuların oyun bildirimleri hiç gitmez; "nasıl geçti?" ve takip kuruculara yönlenir.
-- Kuruculara: oyun bildirimlerinde arayıcının adı geçiyorsa gitmez (rekabet sadece Burak ile Korhan arasında).
create or replace function public.notifications_filter() returns trigger language plpgsql security definer set search_path = public as $$
declare r text; callers text;
begin
  select role into r from profiles where id = new.user_id;
  if new.kind in ('rakip', 'aylak', 'gunsonu', 'kacis', 'ekip') then
    if r is distinct from 'owner' then return null; end if;
    -- Arayıcının bütün ad parçaları (ör. "Dikran Cem Çoban" → Dikran|Cem|Çoban)
    select string_agg(w, '|') into callers from profiles p, regexp_split_to_table(p.full_name, '\s+') w
      where p.role = 'caller' and length(w) >= 3;
    if callers is not null and (coalesce(new.title, '') || ' ' || coalesce(new.body, '')) ~* ('\m(' || callers || ')\M') then return null; end if;
    return new;
  end if;
  if r = 'caller' and new.kind in ('sonuc', 'takip') then
    insert into notifications(user_id, kind, title, body, url, ref_id, send_after, dedupe_key)
    select p.id, new.kind, new.title, new.body, new.url, new.ref_id, new.send_after,
           case when new.dedupe_key is null then null else new.dedupe_key || ':via:' || p.id end
    from profiles p where p.role = 'owner'
    on conflict (dedupe_key) do nothing;
    return null;
  end if;
  return new;
end $$;
drop trigger if exists t_notifications_filter on public.notifications;
create trigger t_notifications_filter before insert on public.notifications for each row execute function public.notifications_filter();

-- ---------- 5) Arayıcıya satış bildirimi ----------
create or replace function public.deal_won_caller() returns trigger language plpgsql security definer set search_path = public as $$
declare bn text;
begin
  if new.stage = 'satis' and (tg_op = 'INSERT' or old.stage is distinct from 'satis')
     and exists (select 1 from profiles where id = new.caller_id and role = 'caller') then
    select business_name into bn from leads where id = new.lead_id;
    perform notify(array[new.caller_id], 'satis', '🎉 Anlaşma: ' || coalesce(bn, ''),
      'Bu anlaşma senin aramandan geldi. Ödeme alındığı anda payın sana geçer; Burak ya da Korhan seni arayacak.',
      '/', 'satis-' || new.id, new.id);
  end if;
  return new;
end $$;
drop trigger if exists t_deals_won_caller on public.deals;
create trigger t_deals_won_caller after insert or update of stage on public.deals
  for each row execute function public.deal_won_caller();

notify pgrst, 'reload schema';
