-- Seans başında Scriptable'ın rehbere toplu ekleyeceği sıradaki lead'ler (call_queue ile aynı sıra)
create or replace function sc_contact_prep(t text, lim int default 60) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from profiles where shortcut_token = t;
  if uid is null then raise exception 'yetkisiz'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('name', business_name, 'phone', phone,
           'info', concat_ws(' · ', nullif(niche, 'Diğer'), district, case when rating is not null then '★ ' || rating end)))
         from call_queue(uid, lim, interval '1 day')), '[]'::jsonb);
end $$;
grant execute on function sc_contact_prep(text, int) to anon, authenticated;
notify pgrst, 'reload schema';
