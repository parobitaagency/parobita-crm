-- 058: Toplantı girilince eski "Toplantı Demo Sitesi" görevi artık çağrılmaz.
-- O görevin tarifi (hero'da CSS/SVG çizim, tek sayfa) çocuksu siteler üretiyordu (Burak, 29 Ara 2026).
-- Toplantılar demo sırasında bekler; siteyi Claude Duet'teki saatlik görev kurar (09:07-20:07).
-- fire_demo_routine() fonksiyonu ve sıra (bot_demo_queue) yerinde kalır.
-- Geri almak için 030'daki "create trigger" satırlarını yeniden çalıştır.
do $$
declare r record;
begin
  for r in select tgname from pg_trigger
           where tgrelid = 'public.meetings'::regclass and not tgisinternal
             and tgfoid = 'public.fire_demo_routine()'::regprocedure
  loop
    execute format('drop trigger %I on public.meetings', r.tgname);
  end loop;
end $$;
