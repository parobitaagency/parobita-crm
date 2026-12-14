-- Red denen numara arama listesine geri dönmesin.
-- Sebepler: (1) çevrimdışı liste (liste.txt) eski kalıyordu; redlenmiş lead tekrar aranıp sonucu (ör. açmadı)
-- senkronla gelince on_call_insert redi eziyordu. (2) Web uygulamasının çevrimdışı kuyruğu eski sonucu
-- şimdiki saatle yazıyordu. (3) Aynı numaranın farklı biçimde (+90 / 0 / boşluk) ikinci kaydı açık kalıyordu.
-- (4) Sesli notta "bir daha aramayın", "istemiyor, mesaj atmayın" gibi cümleler red yerine sonra_ara / wp oluyordu.

-- Numara karşılaştırması biçimden bağımsız: son 10 hane (bot_digits, 016_bot.sql)
create index if not exists leads_phone_digits on leads (bot_digits(phone));

-- 1) Sonuç yazılırken durumu ancak gerçekten en yeni arama ise değiştir; çevrimdışı tekrar kesin sonucu açmaz.
create or replace function public.on_call_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- daha yeni bir arama zaten kayıtlıysa (geç gelen senkron / çevrimdışı kuyruk) durumu ezme
  if exists (select 1 from calls c where c.lead_id = new.lead_id and c.id <> new.id and c.called_at > new.called_at) then
    return new;
  end if;
  -- telefondan çevrimdışı gelen açık sonuç (açmadı, sonra ara, wp, uzun vade) kesin sonucu geri açmasın
  if new.client_ref is not null and new.outcome in ('acmadi','sonra_ara','wp','uzun_vade')
     and exists (select 1 from leads where id = new.lead_id and status in ('red','gecersiz','toplanti','musteri')) then
    return new;
  end if;
  update leads set status = new.outcome where id = new.lead_id and status <> 'musteri';
  return new;
end $$;

-- 2) Arama sırası: aynı numaranın (son 10 hane) başka kaydı red/geçersiz/toplantı/müşteri ya da yasaklıysa listeye girmez;
--    aynı numaranın açık iki kaydı varsa yalnızca biri (en küçük id) listeye girer.
create or replace function call_queue_p(uid uuid, prefs jsonb, lim int default 400, horizon interval default '0'::interval)
returns setof leads language sql stable security definer set search_path = public as $$
  select l.* from leads l
  left join app_settings s on s.id = 1
  where l.assigned_to = uid and l.phone is not null and l.excluded_reason is null
    and (l.status in ('yeni','acmadi') or (l.status in ('sonra_ara','wp','uzun_vade') and l.call_back_at <= now() + horizon))
    and not exists (
      select 1 from leads d
      where d.id <> l.id and bot_digits(d.phone) is not null and bot_digits(d.phone) = bot_digits(l.phone)
        and (d.status in ('red','gecersiz','toplanti','musteri') or d.excluded_reason is not null
             or (d.id < l.id and d.assigned_to is not null and d.status in ('yeni','acmadi','sonra_ara','wp','uzun_vade'))))
    and (coalesce(prefs->>'niche','') = '' or l.niche = prefs->>'niche')
    and (coalesce(prefs->>'district','') = '' or l.district ilike '%' || (prefs->>'district') || '%')
    and (jsonb_array_length(coalesce(prefs->'statuses','[]'::jsonb)) = 0
         or l.status in (select jsonb_array_elements_text(prefs->'statuses')))
  order by
    (l.source = 'test') desc,
    case when l.status in ('sonra_ara','wp','uzun_vade') then 0 else 1 end,
    case when prefs->>'sort' = 'yakin' then km(coalesce((prefs->>'olat')::float8, s.base_lat), coalesce((prefs->>'olng')::float8, s.base_lng), l.lat, l.lng) end nulls last,
    case prefs->>'sort' when 'puan' then -l.rating when 'yorum' then -l.review_count end nulls last,
    case when prefs->>'sort' = 'isim' then l.business_name end,
    case when l.status = 'yeni' then 1 else 2 end, l.list_date nulls last, l.sort_order nulls last, l.id
  limit lim
$$;

-- 3) Sesli not: açık ret cümleleri (istemiyor, gerek yok, bir daha aramayın...) diğer kurallardan önce red sayılır.
--    "şimdilik / ileride / seneye istemiyor" gibi zaman bildirenler uzun vadede kalır.
create or replace function tr_outcome(input text) returns text language plpgsql immutable as $$
declare s text := lower(replace(replace(coalesce(input, ''), 'İ', 'i'), 'I', 'ı'));
begin
  if s ~ '(yanlış numara|numara yanlış|kullanılmıyor|böyle bir numara|ulaşılamıyor|abone|kapanmış|kapatmışlar|dükkan kapalı|işletme kapalı|numara kapalı|telefon kapalı|geçersiz)' then return 'gecersiz'; end if;
  if s ~ '(açmadı|açmıyor|açılmadı|cevap vermedi|cevap yok|yanıt vermedi|telesekreter|sesli mesaj|çaldı çaldı|kimse açmadı|meşgule attı|hat meşgul|ulaşamadım)' then return 'acmadi'; end if;
  if s ~ '((^| )(red|ret|reddetti)( |$|,|\.)|istemiyor|istemedi|ilgilenmiyor|ilgilenmedi|gerek yok|gerek görmüyor|ihtiyaç yok|ihtiyacı yok|ihtiyacımız yok|sitemiz var|sitesi var|zaten var|yüzüme kapattı|hayır dedi|olumsuz|aramayın|aramasın|aranmasın)'
     and s !~ '(şimdilik|ileride|ilerde|seneye|henüz|şu an değil|şu anda değil|sonra düşün)' then return 'red'; end if;
  if s ~ '(toplantı|randevu|görüşme ayarla|uğrayın|uğrayabilirsiniz|gelin|gel dedi|gel diyor|( |^)gel( |$)|gelebilir|gelebilirsiniz|gelmenizi|bekliyorum|bekleriz|buluş|ziyaret|yüz yüze|gelsin|gelsinler|gelirseniz)' then return 'toplanti'; end if;
  if s ~ '(whatsapp|whats app|vatsap|watsap|mesaj|bilgi at|bilgi gönder|bilgi ver|fiyat at|fiyat gönder|örnek at|örnek gönder|katalog|broşür|numara(ya|dan) yaz|yazın|yazarsanız|link)' then return 'wp'; end if;
  if s ~ '(ileride|ilerde|şimdilik|şu an değil|şu anda değil|seneye|yeni yıl|bütçe|sonra düşün|düşünürüz|daha erken|henüz değil|ay sonra|bahar|yaz(ın|a) )' then return 'uzun_vade'; end if;
  if s ~ '(sonra ara|tekrar ara|yine ara|bir daha ara|geri ara|müsait değil|meşgul|yoğun|toplantıda|dışarıda|yetkili yok|yetkili değil|patron yok|sahibi yok|sahibi değil|şu an yok|akşam ara|yarın ara|haftaya ara|öğleden sonra ara|sonra arayın|tekrar arayın|arayın)' then return 'sonra_ara'; end if;
  if s ~ '(^| )(red|ret|reddetti)( |$)|istemiyor|istemedi|ilgilenmiyor|ilgilenmedi|gerek yok|ihtiyaç yok|ihtiyacı yok|sitemiz var|sitesi var|zaten var|olmaz|yüzüme kapattı|kapattı|hayır dedi|almıyor|almadı|düşünmüyor|olumsuz' then return 'red'; end if;
  return null;
end $$;

notify pgrst, 'reload schema';
