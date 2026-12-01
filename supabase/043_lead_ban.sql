-- Yasak niş kontrolü: yeni eklenen lead yasak nişse otomatik ayıklanır (aranmaz, "Ayıklanan" sekmesinde görünür)
create or replace function lead_ban_reason(nm text, nt text) returns text language plpgsql immutable as $$
declare n text := lower(coalesce(nm,'')); t text := lower(coalesce(nt,''));
begin
  if n ~ '^⛔' or t ~ '(yasak niş|aramayın|grup sitesi var)' then return 'Not: yasak/aramayın'; end if;
  if n ~ '(\m(pub|meyhane\w*|birahane|cocktail|kokteyl|şarap|wine|gastropub)\M|& ?bar\M|\mbar\M|vinoir)' or t ~ '(\mpub\M|meyhane|kokteyl|restoran-bar|şarap evi)' then return 'Alkol/gece'; end if;
  if n ~ '(\m(pet|veteriner|vet\w*|hayvan\w*)\M|pawris|petshop|pet shop)' then return 'Hayvan'; end if;
  if n ~ '(seramik|çömlek|ceramic|pottery)' then return 'Seramik/çömlek'; end if;
  if n ~ '(kuaför|kuafor|berber|barber|güzellik|beauty|nail|tırnak|epilasyon|cilt bakım)' then return 'Kuaför/güzellik'; end if;
  if n ~ '(kuyum|jewel|pırlanta|takıcı)' then return 'Kuyumcu/takı'; end if;
  if n ~ '(emlak|gayrimenkul|real estate)' then return 'Emlak'; end if;
  if n ~ '(diş |diş$|dental|hekim|klinik|clinic|poliklinik|\mdr\.|uzm\.|doktor|fizik tedavi|fizyoterap|\mfzt|psikolog|psikoloj|diyetisyen|dermatoloji|ortodont|muayenehane|hastane|eczane)' then return 'Klinik/sağlık'; end if;
  if n ~ '(kreş|anaokul|montessori|bakımevi)' then return 'Kreş'; end if;
  if n ~ '(kuruyemiş|kasap|kasab|market|bakkal|büfe|et galerisi)' then return 'Kuruyemiş/kasap/market'; end if;
  if n ~ '(starbucks|simit sarayı|kahve dünyası|\mmado\M|migros|burger king|mcdonald|domino|espressolab|gloria jean|caribou|tavuk dünyası|baydöner|little caesars|pizza hut)' then return 'Zincir'; end if;
  return null;
end $$;

create or replace function leads_ban_check() returns trigger language plpgsql as $$
begin
  if new.excluded_reason is null and coalesce(new.source,'') <> 'test' then
    new.excluded_reason := lead_ban_reason(new.business_name, new.notes);
    if new.excluded_reason is not null then new.excluded_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists leads_ban on leads;
create trigger leads_ban before insert on leads for each row execute function leads_ban_check();
