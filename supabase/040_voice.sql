-- Eller serbest: serbest Türkçe cümleden arama sonucu, zaman ve yetkili çıkarma.
-- "akşam tekrar ara dedi", "sitemiz var istemiyor", "perşembe 3'te toplantı, Ayşe Hanım", "WhatsApp'tan fiyat at dedi"

create or replace function tr_outcome(input text) returns text language plpgsql immutable as $$
declare s text := lower(replace(replace(coalesce(input, ''), 'İ', 'i'), 'I', 'ı'));
begin
  if s ~ '(yanlış numara|numara yanlış|kullanılmıyor|böyle bir numara|ulaşılamıyor|abone|kapanmış|kapatmışlar|dükkan kapalı|işletme kapalı|numara kapalı|telefon kapalı|geçersiz)' then return 'gecersiz'; end if;
  if s ~ '(açmadı|açmıyor|açılmadı|cevap vermedi|cevap yok|yanıt vermedi|telesekreter|sesli mesaj|çaldı çaldı|kimse açmadı|meşgule attı|hat meşgul|ulaşamadım)' then return 'acmadi'; end if;
  if s ~ '(toplantı|randevu|görüşme ayarla|uğrayın|uğrayabilirsiniz|gelin|gel dedi|gel diyor|( |^)gel( |$)|gelebilir|gelebilirsiniz|gelmenizi|bekliyorum|bekleriz|buluş|ziyaret|yüz yüze|gelsin|gelsinler|gelirseniz)' then return 'toplanti'; end if;
  if s ~ '(whatsapp|whats app|vatsap|watsap|mesaj|bilgi at|bilgi gönder|bilgi ver|fiyat at|fiyat gönder|örnek at|örnek gönder|katalog|broşür|numara(ya|dan) yaz|yazın|yazarsanız|link)' then return 'wp'; end if;
  if s ~ '(ileride|ilerde|şimdilik|şu an değil|şu anda değil|seneye|yeni yıl|bütçe|sonra düşün|düşünürüz|daha erken|henüz değil|ay sonra|bahar|yaz(ın|a) )' then return 'uzun_vade'; end if;
  if s ~ '(sonra ara|tekrar ara|yine ara|bir daha ara|geri ara|müsait değil|meşgul|yoğun|toplantıda|dışarıda|yetkili yok|yetkili değil|patron yok|sahibi yok|sahibi değil|şu an yok|akşam ara|yarın ara|haftaya ara|öğleden sonra ara|sonra arayın|tekrar arayın|arayın)' then return 'sonra_ara'; end if;
  if s ~ '(^| )(red|ret|reddetti)( |$)|istemiyor|istemedi|ilgilenmiyor|ilgilenmedi|gerek yok|ihtiyaç yok|ihtiyacı yok|sitemiz var|sitesi var|zaten var|olmaz|yüzüme kapattı|kapattı|hayır dedi|almıyor|almadı|düşünmüyor|olumsuz' then return 'red'; end if;
  return null;
end $$;

create or replace function tr_contact(input text) returns text language plpgsql immutable as $$
declare s text := lower(coalesce(input, '')); m text[];
begin
  m := regexp_match(s, '([a-zçğıöşü]{2,}) (hanım|bey|abi|abla|usta)');
  if m is not null and m[1] not in ('yetkili','patron','sahibi','müdür','bir','o','şu','bu') then return initcap(m[1]) || ' ' || initcap(m[2]); end if;
  m := regexp_match(s, '(yetkili(si)?|adı|ismi|sahibi|müdürü|patronu)( adı| ismi)?[: ]+([a-zçğıöşü]{2,})');
  if m is not null and m[4] not in ('yok','bilmiyorum','değil','yoktu','belli') then return initcap(m[4]); end if;
  return null;
end $$;

-- Tek cümleyi çöz: sonuç, zaman (ISO / saatsiz gün / +Nx), yetkili, okunacak etiket
create or replace function voice_parse(input text) returns jsonb language plpgsql stable as $$
declare
  s text := lower(replace(replace(coalesce(input, ''), 'İ', 'i'), 'I', 'ı'));
  o text := tr_outcome(input);
  w text; m text[]; c text; lbl text; wl text;
begin
  w := tr_when(input);
  if w = input then w := null; end if;
  m := regexp_match(s, '(\d+|bir|iki|üç|dört|altı) ay sonra');
  if m is not null and w is null then
    w := '+' || case m[1] when 'bir' then '1' when 'iki' then '2' when 'üç' then '3' when 'dört' then '4' when 'altı' then '6' else m[1] end || 'm';
  end if;
  if o = 'wp' and w is null then w := '+2d'; end if;
  if o = 'uzun_vade' and w is null then w := '+3m'; end if;
  if o = 'sonra_ara' and w is null and s ~ 'akşam' then w := tr_when('bugün akşam'); end if;
  c := tr_contact(input);
  wl := tr_when_label(w);
  lbl := case o when 'toplanti' then 'Toplantı' when 'wp' then 'WhatsApp''tan bilgi' when 'sonra_ara' then 'Sonra ara'
                when 'uzun_vade' then 'Uzun vade' when 'acmadi' then 'Açmadı' when 'red' then 'Red' when 'gecersiz' then 'Yanlış numara' end;
  return jsonb_build_object(
    'outcome', coalesce(o, ''),
    'iso', coalesce(w, ''),
    'contact', coalesce(c, ''),
    'need_day', case when o = 'toplanti' and w is null then '1' else '0' end,
    'say', coalesce(lbl || coalesce(', ' || wl, '') || coalesce(', yetkili ' || c, ''), ''));
end $$;

create or replace function sc_voice(t text, s text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where shortcut_token = t) then raise exception 'yetkisiz'; end if;
  return voice_parse(s);
end $$;
grant execute on function sc_voice(text, text) to anon, authenticated;

-- İnternetsiz sesli sonuçlar: 7. alan cümlenin kendisi; sonuç boşsa sunucu çözer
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
             'ref', split_part(trim(line), '¦', 5), 'called', split_part(trim(line), '¦', 6),
             'note', split_part(trim(line), '¦', 7));
      -- sesli: sonuç boşsa cümleden çöz; çözülemezse yarın tekrar aransın
      if coalesce(r->>'outcome', '') in ('', '?') and coalesce(r->>'note', '') <> '' then
        r := r || jsonb_build_object('outcome', coalesce(nullif(voice_parse(r->>'note')->>'outcome', ''), 'sonra_ara'));
        if coalesce(r->>'at', '') = '' then r := r || jsonb_build_object('at', voice_parse(r->>'note')->>'iso'); end if;
        if coalesce(r->>'contact', '') = '' then r := r || jsonb_build_object('contact', voice_parse(r->>'note')->>'contact'); end if;
      end if;
    else
      begin r := trim(line)::jsonb; exception when others then continue; end;
    end if;
    begin perform (r->>'lead')::uuid; exception when others then continue; end;
    continue when not exists (select 1 from leads where id = (r->>'lead')::uuid and assigned_to = uid);
    continue when (r->>'outcome') not in ('toplanti','red','acmadi','sonra_ara','wp','uzun_vade','gecersiz');
    continue when exists (select 1 from calls where client_ref = r->>'ref');
    begin ts := nullif(trim(tr_when(r->>'at')), '')::timestamptz; exception when others then ts := null; end;
    begin called := nullif(trim(r->>'called'), '')::timestamptz; exception when others then called := now(); end;
    insert into calls(lead_id, user_id, outcome, called_at, client_ref, note)
    values ((r->>'lead')::uuid, uid, r->>'outcome', coalesce(called, now()), r->>'ref', nullif('🎙 ' || coalesce(r->>'note', ''), '🎙 '));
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
