-- 049: Boş gün dürtmesi. Bugün (İstanbul) ne arama yapılmış ne satış girilmişse uygulama açılınca video gösterilir.
create or replace function today_idle() returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from calls where user_id = auth.uid() and (called_at at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date)
     and not exists (select 1 from deals where stage = 'satis' and (closed_at at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date)
$$;
grant execute on function today_idle() to authenticated;
-- media kovası özel: sadece giriş yapmış kullanıcı okuyabilir (imzalı URL ile)
drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to authenticated using (bucket_id = 'media');
notify pgrst, 'reload schema';
