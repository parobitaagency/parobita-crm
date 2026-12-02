-- 048: Rehbere kaydedilenleri CRM'de göster + CRM'den toplu "rehbere kaydet" kuyruğu
-- lead_contacts: kişinin telefon rehberinde şu an olan Parobita lead'leri (Scriptable her çalışmada tam listeyi bildirir)
create table if not exists lead_contacts (
  user_id uuid not null references profiles(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, lead_id)
);
create table if not exists contact_queue (
  user_id uuid not null references profiles(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  queued_at timestamptz not null default now(),
  primary key (user_id, lead_id)
);
alter table lead_contacts enable row level security;
alter table contact_queue enable row level security;
drop policy if exists lc_own on lead_contacts;
create policy lc_own on lead_contacts for select using (user_id = auth.uid());
drop policy if exists cq_own on contact_queue;
create policy cq_own on contact_queue for select using (user_id = auth.uid());

-- CRM: seçilenleri kuyruğa ekle
create or replace function queue_contacts(ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'yetkisiz'; end if;
  insert into contact_queue(user_id, lead_id) select auth.uid(), x from unnest(ids) x
    where exists (select 1 from leads l where l.id = x and l.phone is not null)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function queue_contacts(uuid[]) to authenticated;

create or replace function lead_contact_json(l leads) returns jsonb language sql stable as $$
  select jsonb_build_object('name', l.business_name, 'phone', l.phone,
    'info', concat_ws(' · ', nullif(l.niche, 'Diğer'), l.district, case when l.rating is not null then '★ ' || l.rating end))
$$;

-- Seans başı: önce kuyruktakiler, sonra arama sırasının ilk `lim`'i
create or replace function sc_contact_prep(t text, lim int default 60) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from profiles where shortcut_token = t;
  if uid is null then raise exception 'yetkisiz'; end if;
  return coalesce((select jsonb_agg(j) from (
      select lead_contact_json(l) j from contact_queue q join leads l on l.id = q.lead_id where q.user_id = uid
      union all
      select lead_contact_json(c) from call_queue(uid, lim, interval '1 day') c) s), '[]'::jsonb);
end $$;

-- CRM'deki "Rehbere kaydet": sadece kuyruktakiler
create or replace function sc_contact_queue(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from profiles where shortcut_token = t;
  if uid is null then raise exception 'yetkisiz'; end if;
  return coalesce((select jsonb_agg(lead_contact_json(l)) from contact_queue q join leads l on l.id = q.lead_id where q.user_id = uid), '[]'::jsonb);
end $$;

-- Scriptable rehberdeki TÜM Parobita numaralarını bildirir → lead_contacts tam olarak bu olur, kaydedilenler kuyruktan düşer
create or replace function sc_contact_sync(t text, phones text[]) returns int
language plpgsql security definer set search_path = public as $$
declare uid uuid; n int;
begin
  select id into uid from profiles where shortcut_token = t;
  if uid is null then raise exception 'yetkisiz'; end if;
  create temp table _lc on commit drop as
    select distinct l.id lead_id from leads l
    where right(regexp_replace(coalesce(l.phone,''), '\D', '', 'g'), 10) = any (phones);
  delete from lead_contacts where user_id = uid and lead_id not in (select lead_id from _lc);
  insert into lead_contacts(user_id, lead_id) select uid, lead_id from _lc on conflict do nothing;
  delete from contact_queue where user_id = uid and lead_id in (select lead_id from _lc);
  select count(*) into n from _lc;
  return n;
end $$;
grant execute on function sc_contact_prep(text, int), sc_contact_queue(text), sc_contact_sync(text, text[]) to anon, authenticated;

-- Lead'ler sayfası için: benim rehberimdeki lead id'leri
create or replace function my_contacts() returns setof uuid language sql stable security definer set search_path = public as $$
  select lead_id from lead_contacts where user_id = auth.uid()
$$;
grant execute on function my_contacts() to authenticated;
notify pgrst, 'reload schema';
