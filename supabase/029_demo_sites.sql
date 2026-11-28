-- 029: Toplantı demo siteleri (Lovable). Gece görevi kuyruğu okur, siteyi kurar, sonucu yazar.
create table if not exists demo_sites (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null unique references leads(id) on delete cascade,
  meeting_id uuid references meetings(id) on delete set null,
  status text not null default 'hazir' check (status in ('hazir','hata','atlandi')),
  lovable_project_id text,
  preview_url text,
  editor_url text,
  credits numeric,
  note text,
  created_at timestamptz not null default now()
);
alter table demo_sites enable row level security;
drop policy if exists demo_sites_read on demo_sites;
create policy demo_sites_read on demo_sites for select to authenticated
  using (is_owner() or exists (select 1 from leads l where l.id = lead_id and l.assigned_to = auth.uid()));
grant select on demo_sites to authenticated;

-- Sitesi henüz kurulmamış, planlı (veya son 1 günde geçmiş) toplantılar.
create or replace function bot_demo_queue(t text, lim int default 3) returns json
language plpgsql security definer set search_path=public as $$
begin perform bot_ok(t);
  return coalesce((select json_agg(q) from (
    select l.id lead_id, m.id meeting_id, l.business_name, l.phone, l.niche, l.district, l.address, l.maps_url,
           l.rating, l.review_count, l.notes, m.scheduled_at, m.contact_name
    from meetings m join leads l on l.id = m.lead_id
    where m.status = 'planli' and coalesce(l.source,'') <> 'test'
      and (m.scheduled_at is null or m.scheduled_at > now() - interval '1 day')
      and not exists (select 1 from demo_sites d where d.lead_id = l.id)
    order by m.scheduled_at nulls last
    limit lim) q), '[]'::json);
end $$;

create or replace function bot_demo_save(t text, lead uuid, st text default 'hazir', project text default null,
  preview text default null, editor text default null, cr numeric default null, msg text default null) returns json
language plpgsql security definer set search_path=public as $$
declare mid uuid;
begin perform bot_ok(t);
  select id into mid from meetings where lead_id = lead order by scheduled_at desc nulls last limit 1;
  insert into demo_sites(lead_id, meeting_id, status, lovable_project_id, preview_url, editor_url, credits, note)
  values (lead, mid, st, project, preview, editor, cr, msg)
  on conflict (lead_id) do update set status = excluded.status,
    lovable_project_id = coalesce(excluded.lovable_project_id, demo_sites.lovable_project_id),
    preview_url = coalesce(excluded.preview_url, demo_sites.preview_url),
    editor_url = coalesce(excluded.editor_url, demo_sites.editor_url),
    credits = coalesce(excluded.credits, demo_sites.credits), note = excluded.note;
  return json_build_object('ok', true, 'lead', (select business_name from leads where id = lead));
end $$;

revoke all on function bot_demo_queue from public; grant execute on function bot_demo_queue to anon;
revoke all on function bot_demo_save from public; grant execute on function bot_demo_save to anon;
notify pgrst, 'reload schema';
