-- RévisIA 3.0 — Parrainage
-- Règle : le parrain gagne 25 % de chaque paiement effectué par son filleul pendant 3 mois,
-- à compter du PREMIER paiement du filleul. Exécutez ce fichier une fois dans Supabase > SQL Editor.
-- (Les valeurs 25 %, 3 mois et 1 000 FCFA sont aussi dans lib/referral.js : gardez-les synchronisées.)

-- ───────── Colonnes du profil ─────────
alter table public.profiles add column if not exists referral_code text;
alter table public.profiles add column if not exists referred_by uuid references auth.users(id) on delete set null;
create unique index if not exists profiles_referral_code_key on public.profiles(referral_code);

create or replace function public.gen_referral_code() returns text
language plpgsql as $$
declare c text;
begin
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from public.profiles where referral_code = c);
  end loop;
  return c;
end $$;

-- Code de parrainage pour les comptes existants.
update public.profiles set referral_code = public.gen_referral_code() where referral_code is null;

-- Un utilisateur ne peut pas modifier son code ni son parrain.
create or replace function public.protect_referral_columns() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null then
    new.referral_code := old.referral_code;
    new.referred_by := old.referred_by;
  end if;
  return new;
end $$;
drop trigger if exists protect_referral_columns on public.profiles;
create trigger protect_referral_columns before update on public.profiles
  for each row execute function public.protect_referral_columns();

-- ───────── Tables ─────────
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referred_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  first_paid_at timestamptz,
  expires_at timestamptz,
  check (referrer_id <> referred_id)
);
create index if not exists referrals_referrer_idx on public.referrals(referrer_id);

create table if not exists public.referral_payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount > 0),
  operator text not null, phone text not null,
  status text not null default 'requested' check (status in ('requested','paid','rejected')),
  note text, created_at timestamptz not null default now(), processed_at timestamptz
);
create index if not exists referral_payouts_user_idx on public.referral_payouts(user_id, created_at desc);

create table if not exists public.referral_commissions (
  id uuid primary key default gen_random_uuid(),
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referred_id uuid not null references auth.users(id) on delete cascade,
  payment_order_id uuid not null unique references public.payment_orders(id) on delete cascade,
  base_amount integer not null, rate integer not null default 25, amount integer not null check (amount > 0),
  status text not null default 'available' check (status in ('available','requested','paid')),
  payout_id uuid references public.referral_payouts(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists referral_commissions_referrer_idx on public.referral_commissions(referrer_id, created_at desc);

alter table public.referrals enable row level security;
alter table public.referral_commissions enable row level security;
alter table public.referral_payouts enable row level security;
drop policy if exists "parrain lit ses filleuls" on public.referrals;
create policy "parrain lit ses filleuls" on public.referrals for select to authenticated using (referrer_id = (select auth.uid()));
drop policy if exists "parrain lit ses commissions" on public.referral_commissions;
create policy "parrain lit ses commissions" on public.referral_commissions for select to authenticated using (referrer_id = (select auth.uid()));
drop policy if exists "parrain lit ses retraits" on public.referral_payouts;
create policy "parrain lit ses retraits" on public.referral_payouts for select to authenticated using (user_id = (select auth.uid()));
grant select on public.referrals, public.referral_commissions, public.referral_payouts to authenticated;

-- ───────── Inscription : génère le code et rattache le filleul à son parrain ─────────
create or replace function public.handle_new_revisia_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_code text := upper(nullif(trim(new.raw_user_meta_data->>'referral_code'), ''));
  v_ref uuid;
begin
  if v_code is not null then
    select id into v_ref from public.profiles where referral_code = v_code;
  end if;
  insert into public.profiles (id, display_name, plan, subscription_status, referral_code, referred_by)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), 'free', 'active',
          public.gen_referral_code(), v_ref)
  on conflict (id) do nothing;
  if v_ref is not null and v_ref <> new.id then
    insert into public.referrals(referrer_id, referred_id) values (v_ref, new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;

-- ───────── Commission automatique à chaque paiement confirmé ─────────
create or replace function public.referral_on_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r public.referrals%rowtype;
  v_paid timestamptz := coalesce(new.paid_at, now());
  v_amount int;
begin
  select * into r from public.referrals where referred_id = new.user_id for update;
  if not found then return new; end if;
  if r.first_paid_at is null then
    update public.referrals
       set first_paid_at = v_paid, expires_at = v_paid + interval '3 months'
     where id = r.id returning * into r;
  end if;
  if v_paid > r.expires_at then return new; end if;          -- fenêtre de 3 mois terminée
  v_amount := floor(new.amount * 25 / 100.0);
  if v_amount <= 0 then return new; end if;
  insert into public.referral_commissions(referrer_id, referred_id, payment_order_id, base_amount, rate, amount)
  values (r.referrer_id, r.referred_id, new.id, new.amount, 25, v_amount)
  on conflict (payment_order_id) do nothing;
  return new;
end $$;
drop trigger if exists referral_on_paid on public.payment_orders;
create trigger referral_on_paid after update of status on public.payment_orders
  for each row when (new.status = 'paid' and old.status is distinct from 'paid')
  execute function public.referral_on_paid();

-- ───────── Tableau de bord du parrain ─────────
create or replace function public.referral_overview() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Connexion requise'; end if;
  return jsonb_build_object(
    'code', (select referral_code from profiles where id = v_uid),
    'invited', (select count(*) from referrals where referrer_id = v_uid),
    'paying', (select count(*) from referrals where referrer_id = v_uid and first_paid_at is not null),
    'earned', (select coalesce(sum(amount), 0) from referral_commissions where referrer_id = v_uid),
    'available', (select coalesce(sum(amount), 0) from referral_commissions where referrer_id = v_uid and status = 'available'),
    'requested', (select coalesce(sum(amount), 0) from referral_commissions where referrer_id = v_uid and status = 'requested'),
    'paid', (select coalesce(sum(amount), 0) from referral_commissions where referrer_id = v_uid and status = 'paid'),
    'referrals', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
        select coalesce(nullif(split_part(coalesce(p.display_name, ''), ' ', 1), ''), substr(u.email, 1, 2) || '***') as name,
               rf.created_at, rf.first_paid_at, rf.expires_at,
               (select coalesce(sum(c.amount), 0) from referral_commissions c where c.referred_id = rf.referred_id) as earned
        from referrals rf
        join auth.users u on u.id = rf.referred_id
        left join profiles p on p.id = rf.referred_id
        where rf.referrer_id = v_uid order by rf.created_at desc limit 100) x),
    'commissions', (select coalesce(jsonb_agg(to_jsonb(y) order by y.created_at desc), '[]'::jsonb) from (
        select c.amount, c.base_amount, c.status, c.created_at,
               coalesce(nullif(split_part(coalesce(p.display_name, ''), ' ', 1), ''), 'Filleul') as name
        from referral_commissions c left join profiles p on p.id = c.referred_id
        where c.referrer_id = v_uid order by c.created_at desc limit 50) y),
    'payouts', (select coalesce(jsonb_agg(to_jsonb(z) order by z.created_at desc), '[]'::jsonb) from (
        select amount, operator, status, created_at, note from referral_payouts
        where user_id = v_uid order by created_at desc limit 10) z)
  );
end $$;

-- ───────── Demande de retrait (minimum 1 000 FCFA) ─────────
create or replace function public.request_referral_payout(p_operator text, p_phone text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_total int; v_id uuid;
begin
  if v_uid is null then raise exception 'Connexion requise'; end if;
  if length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) < 8 then raise exception 'Numéro de téléphone invalide'; end if;
  perform 1 from profiles where id = v_uid for update;       -- évite deux demandes simultanées
  select coalesce(sum(amount), 0) into v_total from referral_commissions where referrer_id = v_uid and status = 'available';
  if v_total < 1000 then raise exception 'Le retrait est possible dès 1000 FCFA de solde disponible'; end if;
  insert into referral_payouts(user_id, amount, operator, phone)
  values (v_uid, v_total, left(coalesce(p_operator, ''), 40), left(trim(p_phone), 30)) returning id into v_id;
  update referral_commissions set status = 'requested', payout_id = v_id
   where referrer_id = v_uid and status = 'available';
  return v_id;
end $$;

-- ───────── Administration des retraits ─────────
create or replace function public.admin_referral_payouts() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'stats', jsonb_build_object(
      'referrals', (select count(*) from referrals),
      'paying', (select count(*) from referrals where first_paid_at is not null),
      'commissions', (select coalesce(sum(amount), 0) from referral_commissions),
      'to_pay', (select coalesce(sum(amount), 0) from referral_payouts where status = 'requested'),
      'paid', (select coalesce(sum(amount), 0) from referral_payouts where status = 'paid')),
    'payouts', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb) from (
        select po.id, po.amount, po.operator, po.phone, po.status, po.note, po.created_at, po.processed_at,
               u.email, p.display_name
        from referral_payouts po join auth.users u on u.id = po.user_id left join profiles p on p.id = po.user_id
        order by (po.status = 'requested') desc, po.created_at desc limit 200) x));
end $$;

create or replace function public.admin_set_referral_payout(p_id uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('paid', 'rejected') then raise exception 'Statut invalide'; end if;
  update referral_payouts set status = p_status, note = p_note, processed_at = now()
   where id = p_id and status = 'requested';
  if not found then raise exception 'Demande introuvable ou déjà traitée'; end if;
  if p_status = 'paid' then
    update referral_commissions set status = 'paid' where payout_id = p_id;
  else
    update referral_commissions set status = 'available', payout_id = null where payout_id = p_id;
  end if;
end $$;
