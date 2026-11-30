-- Türkçe serbest zaman ifadesi → ISO zaman ('2026-12-03T15:00:00+03') ya da saatsiz gün ('2026-12-03')
-- "perşembe 3 gibi", "yarın öğleden sonra", "haftaya salı 14.30", "12 aralık", "2 gün sonra", "kafana göre gel cuma"
-- Tanımadığı metni olduğu gibi döner (ISO ya da +2d gibi eski biçimler bozulmaz).
create or replace function tr_when(input text, base timestamptz default now()) returns text
language plpgsql stable as $$
declare
  tz constant text := 'Europe/Istanbul';
  s text := lower(regexp_replace(coalesce(input, ''), '[’''`]', '''', 'g'));
  today date := (base at time zone tz)::date;
  dow int := extract(isodow from today)::int; -- Pzt=1 … Paz=7
  d date; h int; mi int := 0; flex boolean := false; m text[]; rest text;
  next boolean; pm boolean; am boolean;
  months text[] := array['ocak','şubat','mart','nisan','mayıs','haziran','temmuz','ağustos','eylül','ekim','kasım','aralık'];
  wd text[] := array['pazartesi','salı','çarşamba','perşembe','cuma','cumartesi','pazar'];
  i int;
begin
  s := replace(replace(s, 'İ', 'i'), 'I', 'ı');
  s := btrim(regexp_replace(s, '\s+', ' ', 'g'));
  if s = '' or s ~ '^\+\d+[hdwm]$' or s ~ '^\d{4}-\d{2}-\d{2}' then return input; end if;
  rest := s;
  flex := s ~ '(kafana göre|ne zaman istersen|istediğin (saat|zaman)|gün içinde|gün içi|müsait|esnek|herhangi bir saat|fark etmez|farketmez|uygun ol)';
  next := s ~ '(haftaya|gelecek hafta|önümüzdeki hafta|sonraki hafta)';

  -- gün.ay(.yıl) ya da gün/ay
  m := regexp_match(s, '(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?');
  if m is not null and m[2]::int between 1 and 12 and m[1]::int between 1 and 31
     and (m[3] is not null or s ~ '\d{1,2}/\d' or m[2] !~ '^\d{2}$' or m[2]::int <= 12 and m[2] !~ '^[0-5]0$') then
    begin d := make_date(extract(year from today)::int, m[2]::int, m[1]::int); exception when others then d := null; end;
    if d is not null then if d < today then d := d + interval '1 year'; end if; rest := regexp_replace(rest, '(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?', ' '); end if;
  end if;
  -- 12 aralık
  if d is null then
    for i in 1..12 loop
      m := regexp_match(s, '(\d{1,2})\s*' || months[i] || '\S*');
      if m is not null then
        begin d := make_date(extract(year from today)::int, i, m[1]::int); exception when others then d := null; end;
        if d is not null and d < today then d := d + interval '1 year'; end if;
        rest := regexp_replace(rest, '\d{1,2}\s*' || months[i] || '\S*', ' ');
        exit;
      end if;
    end loop;
  end if;
  m := null; if d is null then m := regexp_match(s, 'ayın (\d{1,2})\S*'); end if;

  if d is null and m is not null then
    d := date_trunc('month', today)::date + (m[1]::int - 1);
    if d < today then d := (d + interval '1 month')::date; end if;
    rest := regexp_replace(rest, 'ayın \d{1,2}\S*', ' ');
  end if;
  m := null; if d is null then m := regexp_match(s, '(\d+)\s*gün sonra'); end if;

  if d is null and m is not null then d := today + m[1]::int; rest := regexp_replace(rest, '\d+\s*gün sonra', ' '); end if;
  m := null; if d is null then m := regexp_match(s, '(\d+|bir|iki|üç)\s*hafta sonra'); end if;

  if d is null and m is not null then
    d := today + 7 * case m[1] when 'bir' then 1 when 'iki' then 2 when 'üç' then 3 else m[1]::int end;
    rest := regexp_replace(rest, '(\d+|bir|iki|üç)\s*hafta sonra', ' ');
  end if;
  if d is null then
    if s ~ '(^|\s)bu ?gün' then d := today;
    elsif s ~ '(öbür gün|ertesi gün|yarından sonra)' then d := today + 2;
    elsif s ~ '(^|\s)yarın' then d := today + 1;
    end if;
  end if;
  if d is null then
    for i in 1..7 loop
      if (i = 5 and s ~ '(^|\s)cuma(?!rtesi)') or (i = 7 and s ~ '(^|\s)pazar(?!tesi)') or (i not in (5, 7) and position(wd[i] in s) > 0) then
        if next then d := today + (8 - dow) + (i - 1);
        else d := today + coalesce(nullif(((i - dow) % 7 + 7) % 7, 0), 7); end if;
        exit;
      end if;
    end loop;
  end if;
  if d is null and next then d := today + 7; end if;

  -- saat
  pm := s ~ '(öğleden sonra|öğlenden sonra|akşam|ikindi)';
  am := s ~ '(sabah|öğleden önce|öğlenden önce)';
  m := regexp_match(rest, '(\d{1,2})[:.](\d{2})');
  if m is not null and m[1]::int < 24 and m[2]::int < 60 then h := m[1]::int; mi := m[2]::int; end if;
  if h is null then m := regexp_match(rest, 'saat (\d{1,2})'); if m is not null then h := m[1]::int; end if; end if;
  if h is null then m := regexp_match(rest, '(\d{1,2})\s*(''?(de|da|te|ta|e|a)(\s|$)|gibi|civarı|sularında|buçuk)'); if m is not null then h := m[1]::int; end if; end if;
  if h is null then
    if s ~ '(^|\s)öğle(n|ye|de|yin)?(\s|$)' and not pm then h := 12;
    elsif pm and not flex then h := case when s ~ 'akşam' then 18 else 14 end;
    elsif am and not flex then h := 10;
    end if;
  end if;
  if h is not null and s ~ 'buçuk' and mi = 0 then mi := 30; end if;
  if h is not null and h < 12 and (pm or (not am and h between 1 and 7)) then h := h + 12; end if;
  if h is not null and h > 23 then h := null; end if;
  if h is not null then flex := false; end if;

  if d is null and h is null then
    return case when flex then null else input end;
  end if;
  if d is null then
    d := today;
    if (today + make_time(h, mi, 0)) < (base at time zone tz) then d := today + 1; end if;
  end if;
  if h is null then return to_char(d, 'YYYY-MM-DD'); end if;
  return to_char((d + make_time(h, mi, 0)) at time zone tz, 'YYYY-MM-DD"T"HH24:MI:SSOF');
end $$;

-- Okunur etiket (sesli onay için): "Perşembe 3 Aralık 15:00" / "Yarın, gün içinde"
create or replace function tr_when_label(iso text) returns text language plpgsql stable as $$
declare
  tz constant text := 'Europe/Istanbul';
  today date := (now() at time zone tz)::date;
  ts timestamp; d date; n int; dayname text; only_date boolean;
  wd text[] := array['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
  mo text[] := array['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
begin
  if iso is null or iso = '' then return null; end if;
  if iso ~ '^\+\d+[hdwm]$' then
    return replace(replace(replace(replace(substr(iso, 2), 'h', ' saat sonra'), 'd', ' gün sonra'), 'w', ' hafta sonra'), 'm', ' ay sonra');
  end if;
  only_date := iso ~ '^\d{4}-\d{2}-\d{2}$';
  begin ts := case when only_date then iso::date::timestamp else (iso::timestamptz at time zone tz) end;
  exception when others then return null; end;
  d := ts::date; n := d - today;
  dayname := case when n = 0 then 'Bugün' when n = 1 then 'Yarın'
                  else wd[extract(isodow from d)::int] || ' ' || extract(day from d)::int || ' ' || mo[extract(month from d)::int] end;
  return dayname || case when only_date then ', gün içinde' else ' saat ' || to_char(ts, 'HH24:MI') end;
end $$;

-- Kısayol için önizleme: söylenen zamanı çöz, okunur etiket dön ('' = anlaşılamadı)
create or replace function sc_when(t text, s text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if not exists (select 1 from profiles where shortcut_token = t) then raise exception 'yetkisiz'; end if;
  r := tr_when(s);
  if r is null or r = s then return jsonb_build_object('iso', '', 'label', ''); end if;
  return jsonb_build_object('iso', r, 'label', coalesce(tr_when_label(r), ''));
end $$;
grant execute on function sc_when(text, text) to anon, authenticated;

-- Geri arama tarihleri: Türkçe ifade, saatsiz gün → 10:00
create or replace function public.parse_when(s text, dflt interval) returns timestamptz
language plpgsql stable as $$
declare m text[]; r text;
begin
  if s is null or trim(s) = '' then return now() + dflt; end if;
  m := regexp_match(trim(s), '^\+(\d+)([hdwm])$');
  if m is not null then
    return now() + (m[1] || case m[2] when 'h' then ' hours' when 'd' then ' days' when 'w' then ' weeks' else ' months' end)::interval;
  end if;
  r := tr_when(trim(s));
  if r ~ '^\d{4}-\d{2}-\d{2}$' then return (r::date + time '10:00') at time zone 'Europe/Istanbul'; end if;
  begin return r::timestamptz; exception when others then return now() + dflt; end;
end $$;

-- Toplantı zamanı Türkçe söylenmişse çöz (saatsiz gün → meetings_flex tetikleyicisi esnek yapar)
CREATE OR REPLACE FUNCTION public.sc_result(t text, lead uuid, outcome text, at_time text DEFAULT NULL::text, contact text DEFAULT NULL::text, note text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := sc_uid(t); ts timestamptz; mid uuid; m marathons;
begin
  if not exists (select 1 from leads where id = lead and assigned_to = uid) then raise exception 'lead bulunamadi'; end if;
  if outcome not in ('toplanti','red','acmadi','sonra_ara','wp','uzun_vade','gecersiz') then raise exception 'gecersiz sonuc'; end if;
  begin ts := nullif(trim(tr_when(at_time)), '')::timestamptz; exception when others then ts := null; end;
  insert into calls(lead_id, user_id, outcome, note) values (lead, uid, outcome, nullif(trim(note), ''));
  if outcome = 'toplanti' then
    insert into meetings(lead_id, created_by, attendees, scheduled_at, contact_name)
    values (lead, uid, array[uid], ts, nullif(trim(contact), '')) returning id into mid;
  else
    perform apply_outcome(lead, outcome, at_time);
  end if;
  update marathons set done = done + 1,
         finished_at = case when done + 1 >= target then now() else null end
   where user_id = uid and finished_at is null
  returning * into m;
  return json_build_object('ok', true, 'meeting', mid,
    'marathon_done', coalesce(m.done, 0), 'marathon_target', coalesce(m.target, 0),
    'marathon_finished', m.finished_at is not null);
end $function$
;

CREATE OR REPLACE FUNCTION public.sc_sync(t text, results text DEFAULT ''::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid uuid := sc_uid(t); line text; r jsonb; ts timestamptz; called timestamptz; applied int := 0; lst json; txt text;
begin
  foreach line in array string_to_array(coalesce(results, ''), E'\n') loop
    continue when trim(line) = '';
    -- satır biçimi: lead¦sonuç¦zaman¦yetkili¦ref¦arama zamanı
    if position('¦' in line) > 0 then
      r := jsonb_build_object('lead', split_part(trim(line), '¦', 1), 'outcome', split_part(trim(line), '¦', 2),
             'at', split_part(trim(line), '¦', 3), 'contact', split_part(trim(line), '¦', 4),
             'ref', split_part(trim(line), '¦', 5), 'called', split_part(trim(line), '¦', 6));
    else
      begin r := trim(line)::jsonb; exception when others then continue; end;
    end if;
    begin perform (r->>'lead')::uuid; exception when others then continue; end;
    continue when not exists (select 1 from leads where id = (r->>'lead')::uuid and assigned_to = uid);
    continue when (r->>'outcome') not in ('toplanti','red','acmadi','sonra_ara','wp','uzun_vade','gecersiz');
    continue when exists (select 1 from calls where client_ref = r->>'ref');
    begin ts := nullif(trim(tr_when(r->>'at')), '')::timestamptz; exception when others then ts := null; end;
    begin called := nullif(trim(r->>'called'), '')::timestamptz; exception when others then called := now(); end;
    insert into calls(lead_id, user_id, outcome, called_at, client_ref)
    values ((r->>'lead')::uuid, uid, r->>'outcome', coalesce(called, now()), r->>'ref');
    if r->>'outcome' = 'toplanti' then
      insert into meetings(lead_id, created_by, attendees, scheduled_at, contact_name)
      values ((r->>'lead')::uuid, uid, array[uid], ts, nullif(trim(r->>'contact'), ''));
    else
      perform apply_outcome((r->>'lead')::uuid, r->>'outcome', r->>'at');
    end if;
    applied := applied + 1;
  end loop;

  -- Önümüzdeki aramalar için liste (sıra sunucudaki ile aynı)
  select coalesce(json_agg(x), '[]'::json) into lst from (
    select id, business_name as name, phone,
           concat_ws(' · ', niche, district, case when rating is not null then '★ ' || rating end) as info
      from call_queue(uid, 80, interval '1 day')) x;
  select string_agg(concat_ws('¦', x->>'id', replace(x->>'name', '¦', ' '), x->>'phone', coalesce(nullif(x->>'info', ''), '-')), E'\n')
    into txt from json_array_elements(lst) x;
  return json_build_object('applied', applied, 'leads', lst, 'leads_txt', coalesce(txt, ''), 'count', json_array_length(lst), 'header', sc_header(uid), 'synced_at', to_char(now() at time zone 'Europe/Istanbul', 'DD.MM HH24:MI'));
end $function$
;

notify pgrst, 'reload schema';
