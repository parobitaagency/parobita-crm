-- 047: "Bu adam web sitesini ne yapsın?" filtresi. Mantıklı bir site sebebi olmayan işletmeler ayıklanır.
-- Tutulanlar: ürün satıp kargo/online sipariş alabilecekler (gurme/yöresel, pastane-özel pasta, baklava, çiçek, butik, perde/mobilya/halı,
-- optik, antika), müşterinin internetten araştırıp karşılaştırdığı pahalı hizmetler (gelinlik, düğün mekânı, fotoğrafçı, organizasyon), kahve/kavurucu, atölyeler.
create or replace function lead_value_reason(nm text) returns text language plpgsql immutable as $$
declare n text := lower(coalesce(nm,''));
begin
  if n ~ '(sigara|tütün|tutun|nargile|puro|tobacco|vape)' then return 'Site almaz: tütün/tekel'; end if;
  -- gelinlik/düğün/fotoğraf/atölye adı geçen her şey tutulur
  if n ~ '(gelinlik|bridal|bride|wedding|düğün|kına|fotoğraf|photo|atölye|atelier|atolye|optik|optic)' then return null; end if;
  if n ~ '(pilates|yoga|\mgym|fit\M|fit |fitness|crossbox|crossfit|training|personal trainer|\mpt\M|hiit|fight|boks|boxing|box\M|dövüş|okçuluk|tenis|tennis|spor kulüb|spor salon|sports center|futbol|voleybol|yüzme|swim|cimnastik|jimnastik|eskrim|athletics|all class)'
    then return 'Site almaz: spor/üyelik (kapıdan + Instagram, aramalarda çoğu red)'; end if;
  if n ~ '(restaurant|restoran|lokanta|kebap|kebab|pizza|pizzeria|steak|meze|\mbalık\M|burger|bbq|sushi|grill|bistro|mantı|sofra|dolmacı|falafel|kahvaltı salonu|breakfast|piknik|uçurtmalı bahçe|food ?& ?drink|makarna|eatery|kitchen &)'
    and n !~ '(coffee|kahve|bakery|pastane|patisserie)'
    then return 'Site almaz: restoran (Yemeksepeti/Getir/Maps yetiyor)'; end if;
  if n ~ '(\mfırın\M|\mfirin\M|unlu mam|undan mam|ekmek|yufka|kadayıf|simit|donut|waffle|dondurma|gelato|bakliyat|et mandıra|\met & )'
    and n !~ '(cafe|kahve|coffee|bakery|pasta|patisserie|köy ürün|yöresel|artisan)'
    then return 'Site almaz: günlük gıda, kapıdan satış'; end if;
  if n ~ '(garage|detailing|car care|choppers|quads|bilardo|gaming house|playstation|saat\M|\mözel ders|ielts|personal trainer|ud eğitim|payda eğitim|drone)'
    then return 'Site almaz: hizmet/bayi, site sebebi yok'; end if;
  return null;
end $$;

create or replace function leads_ban_check() returns trigger language plpgsql as $$
begin
  if new.excluded_reason is null and coalesce(new.source,'') <> 'test' then
    new.excluded_reason := coalesce(lead_ban_reason(new.business_name, new.notes), lead_value_reason(new.business_name));
    if new.excluded_reason is not null then new.excluded_at := now(); end if;
  end if;
  return new;
end $$;

update leads set excluded_reason = lead_value_reason(business_name), excluded_at = now()
where excluded_reason is null and coalesce(source,'') <> 'test'
  and status in ('yeni','acmadi','sonra_ara','uzun_vade')
  and lead_value_reason(business_name) is not null;
update leads set excluded_reason = null, excluded_at = null where business_name = 'Balıkesir Peynircisi';
