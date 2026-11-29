-- 037: Demo görevi fotoğraflardan lüks/özen puanı, toplantı cümleleri ve seçilen fotoğrafları kaydeder.
alter table demo_sites add column if not exists lux smallint check (lux between 1 and 10);
alter table demo_sites add column if not exists lux_note text;
alter table demo_sites add column if not exists photos text[];
alter table demo_sites add column if not exists pitch text[];

drop function if exists bot_demo_save(text, uuid, text, text, text, text, numeric, text);
create or replace function bot_demo_save(t text, lead uuid, st text default 'hazir', project text default null,
  preview text default null, editor text default null, cr numeric default null, msg text default null,
  lux int default null, lux_note text default null, photos text[] default null, pitch text[] default null) returns json
language plpgsql security definer set search_path=public as $$
declare mid uuid;
begin perform bot_ok(t);
  select id into mid from meetings where lead_id = lead order by scheduled_at desc nulls last limit 1;
  insert into demo_sites(lead_id, meeting_id, status, lovable_project_id, preview_url, editor_url, credits, note, lux, lux_note, photos, pitch)
  values (lead, mid, st, project, preview, editor, cr, msg, lux, lux_note, photos, pitch)
  on conflict (lead_id) do update set status = excluded.status,
    lovable_project_id = coalesce(excluded.lovable_project_id, demo_sites.lovable_project_id),
    preview_url = coalesce(excluded.preview_url, demo_sites.preview_url),
    editor_url = coalesce(excluded.editor_url, demo_sites.editor_url),
    credits = coalesce(excluded.credits, demo_sites.credits), note = excluded.note,
    lux = coalesce(excluded.lux, demo_sites.lux), lux_note = coalesce(excluded.lux_note, demo_sites.lux_note),
    photos = coalesce(excluded.photos, demo_sites.photos), pitch = coalesce(excluded.pitch, demo_sites.pitch);
  return json_build_object('ok', true, 'lead', (select business_name from leads where id = lead));
end $$;
revoke all on function bot_demo_save from public; grant execute on function bot_demo_save to anon;
notify pgrst, 'reload schema';
