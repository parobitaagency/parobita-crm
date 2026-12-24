-- Gelir / Gider: şirket giderleri, gider ödemeleri, borçlar ve borç ödemeleri. Gelir tarafı mevcut payments tablosundan okunur.
-- Sadece owner görür. Tekrar çalıştırmak güvenli: kayıtlar ikinci kez eklenmez.
begin;

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Diğer',
  amount numeric(12,2) not null check (amount >= 0),
  kind text not null default 'aylik' check (kind in ('aylik','tek')),
  due_day int check (due_day between 1 and 31),
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.expense_payments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_at date not null default (now() at time zone 'Europe/Istanbul')::date,
  created_at timestamptz not null default now()
);
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount numeric(12,2) not null check (amount >= 0),
  overdue numeric(12,2) not null default 0 check (overdue >= 0),
  monthly_interest numeric(12,2) check (monthly_interest >= 0),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_at date not null default (now() at time zone 'Europe/Istanbul')::date,
  created_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['expenses','expense_payments','debts','debt_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists p_%s on public.%I', t, t);
    execute format('create policy p_%s on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t, t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
  end loop;
  foreach t in array array['expenses','debts'] loop
    execute format('drop trigger if exists t_%s on public.%I', t, t);
    execute format('create trigger t_%s before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- Notion Giderler tablosundaki kayıtlar (24 Aralık 2026)
insert into public.expenses(name, category, amount, kind, due_day, active, note)
select v.* from (values
  ('Claude',   'Araçlar',  1004::numeric, 'aylik', null::int, true,  null::text),
  ('Lovable',  'Araçlar',  1170, 'aylik', 26,   true,  'Pro 100 kredi ($25), 26 Aralık 2026''dan itibaren. Ek top-up yok.'),
  ('Muhasebe', 'Muhasebe', 2000, 'aylik', null, true,  null),
  ('Notion',   'Araçlar',  611,  'aylik', null, false, 'Notion bırakıldı (27 Kasım 2026).')
) v(name, category, amount, kind, due_day, active, note)
where not exists (select 1 from public.expenses e where e.name = v.name);

insert into public.expense_payments(expense_id, amount, paid_at)
select e.id, 611, date '2026-10-14' from public.expenses e
where e.name = 'Notion' and not exists (select 1 from public.expense_payments p where p.expense_id = e.id and p.paid_at = date '2026-10-14');

insert into public.debts(name, amount, overdue, monthly_interest, note)
select 'Şirket borcu', 28000, 14000, null, 'Yaklaşık tutar. Vadesi geçen kısım kişi başı 7.000 TL. Aylık birkaç yüz TL faiz işliyor, net tutar girilecek.'
where not exists (select 1 from public.debts where name = 'Şirket borcu');

commit;
notify pgrst, 'reload schema';
