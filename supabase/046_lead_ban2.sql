-- 046: yasak listesi genişletildi (tekel/rakı, hukuk, oto galeri, zincirler) ve mevcut aranabilir lead'lere uygulandı
create or replace function lead_ban_reason(nm text, nt text) returns text language plpgsql immutable as $$
declare n text := lower(coalesce(nm,'')); t text := lower(coalesce(nt,''));
begin
  if n ~ '^⛔' or t ~ '(yasak niş|aramayın|grup sitesi var)' then return 'Not: yasak/aramayın'; end if;
  if n ~ '(\m(pub|meyhane\w*|birahane|cocktail|kokteyl|şarap|wine|gastropub|tekel|içki|rakı\w*)\M|& ?bar\M|\mbar\M|vinoir)' or t ~ '(\mpub\M|meyhane|kokteyl|restoran-bar|şarap evi)' then return 'Alkol/gece'; end if;
  if n ~ '(\m(pet|veteriner|vet\w*|hayvan\w*)\M|pawris|petshop|pet shop)' then return 'Hayvan'; end if;
  if n ~ '(seramik|çömlek|ceramic|pottery)' then return 'Seramik/çömlek'; end if;
  if n ~ '(kuaför|kuafor|berber|barber|güzellik|beauty|nail|tırnak|epilasyon|cilt bakım)' then return 'Kuaför/güzellik'; end if;
  if n ~ '(kuyum|jewel|pırlanta|takıcı)' then return 'Kuyumcu/takı'; end if;
  if n ~ '(emlak|gayrimenkul|real estate)' then return 'Emlak'; end if;
  if n ~ '(diş |diş$|dental|hekim|klinik|clinic|poliklinik|\mdr\.|uzm\.|doktor|fizik tedavi|fizyoterap|\mfzt|psikolog|psikoloj|diyetisyen|dermatoloji|ortodont|muayenehane|eczane)' then return 'Klinik/sağlık'; end if;
  if n ~ '(hukuk|avukat|\mav\.|noter|danışmanlık|sigorta|muhasebe|mali müşavir)' then return 'Hukuk/büro'; end if;
  if n ~ '(oto showroom|oto galeri|\mmotors\M|rent a car|araç kiralama)' then return 'Oto galeri'; end if;
  if n ~ '(kreş|anaokul|montessori|bakımevi)' then return 'Kreş'; end if;
  if n ~ '(kuruyemiş|kasap|kasab|market|bakkal|büfe|et galerisi)' then return 'Kuruyemiş/kasap/market'; end if;
  if n ~ '(starbucks|simit sarayı|kahve dünyası|\mmado\M|migros|burger king|mcdonald|domino|espressolab|gloria jean|caribou|tavuk dünyası|baydöner|little caesars|pizza hut|bigoli|arasıcak|molto ?bene|\mwonk\M|hacı ibrahimoğlu|^302 mavi)' then return 'Zincir'; end if;
  return null;
end $$;


update leads set excluded_reason = null, excluded_at = null where business_name like 'Roz Optik%';
update leads set excluded_reason = lead_ban_reason(business_name, notes), excluded_at = now()
where excluded_reason is null and coalesce(source,'') <> 'test'
  and status in ('yeni','acmadi','sonra_ara','uzun_vade','wp')
  and lead_ban_reason(business_name, notes) is not null;
