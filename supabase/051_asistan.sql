-- 051: CRM asistanı (Gemini, ücretsiz katman) — sohbet geçmişi, bekleyen onaylar, değişiklik istekleri
create table if not exists ai_messages (
  id bigserial primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_messages_user on ai_messages(user_id, created_at desc);
alter table ai_messages enable row level security;
drop policy if exists aim_own on ai_messages;
create policy aim_own on ai_messages for select using (user_id = auth.uid());
drop policy if exists aim_del on ai_messages;
create policy aim_del on ai_messages for delete using (user_id = auth.uid());

-- Asistanın önerdiği yazma işlemleri: kullanıcı "Onayla"ya basmadan çalışmaz
create table if not exists ai_pending (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  action jsonb not null,
  label text not null,
  status text not null default 'bekliyor' check (status in ('bekliyor','yapildi','iptal','hata')),
  created_at timestamptz not null default now()
);
alter table ai_pending enable row level security;
drop policy if exists aip_own on ai_pending;
create policy aip_own on ai_pending for select using (user_id = auth.uid());

-- Uygulama değişiklik istekleri: asistan toplar, Burak onaylar, Claude yapar
create table if not exists feature_requests (
  id bigserial primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  request text not null,
  summary text not null,
  status text not null default 'bekliyor' check (status in ('bekliyor','onaylandi','reddedildi','yapildi')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  done_note text
);
alter table feature_requests enable row level security;
drop policy if exists fr_read on feature_requests;
create policy fr_read on feature_requests for select using (user_id = auth.uid() or is_owner());
drop policy if exists fr_decide on feature_requests;
create policy fr_decide on feature_requests for update using (is_owner()) with check (is_owner());
notify pgrst, 'reload schema';

-- Türkçe zaman ifadesi → {iso, flex, label} (asistan "yarın 3'te" gibi ifadeleri buna verir)
create or replace function ai_when(s text) returns jsonb language plpgsql stable set search_path = public as $$
declare r text;
begin
  r := tr_when(s, now());
  if r is null then return null; end if;
  if r ~ '^\d{4}-\d{2}-\d{2}$' then
    return jsonb_build_object('iso', ((r || ' 10:00')::timestamp at time zone 'Europe/Istanbul'), 'flex', true, 'label', tr_when_label(r));
  end if;
  return jsonb_build_object('iso', r::timestamptz, 'flex', false, 'label', tr_when_label(r));
end $$;
grant execute on function ai_when(text) to authenticated;
notify pgrst, 'reload schema';
