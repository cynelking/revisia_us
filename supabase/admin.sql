-- RévisIA 2.0.4 — administration. À exécuter dans Supabase > SQL Editor (après schema.sql).
-- Principe : aucune clé service_role dans le navigateur. Toutes les actions admin passent par des
-- fonctions SQL « security definer » qui vérifient d’abord que l’appelant est administrateur.

alter table public.profiles add column if not exists is_admin boolean not null default false;
-- Aucun GRANT UPDATE sur is_admin : personne ne peut s’auto-promouvoir depuis l’application.

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.admin_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'users',        (select count(*) from auth.users),
    'premium',      (select count(*) from public.profiles where plan = 'premium'),
    'school',       (select count(*) from public.profiles where plan = 'school'),
    'courses',      (select count(*) from public.courses),
    'attempts',     (select count(*) from public.attempts),
    'ai_30d',       (select count(*) from public.ai_usage where created_at > now() - interval '30 days'),
    'open_tickets', (select count(*) from public.support_tickets where status <> 'closed'),
    'revenue_xof',  (select coalesce(sum(amount), 0) from public.payment_orders where status = 'paid')
  );
end $$;

create or replace function public.admin_users(p_search text default '', p_limit int default 50)
returns table(id uuid, email text, display_name text, plan text, subscription_status text,
              is_admin boolean, created_at timestamptz, course_count bigint)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
    select u.id, u.email::text, p.display_name, p.plan, p.subscription_status, p.is_admin, u.created_at,
           (select count(*) from public.courses c where c.user_id = u.id)
    from auth.users u left join public.profiles p on p.id = u.id
    where coalesce(p_search, '') = '' or u.email ilike '%' || p_search || '%' or p.display_name ilike '%' || p_search || '%'
    order by u.created_at desc
    limit least(coalesce(p_limit, 50), 200);
end $$;

create or replace function public.admin_set_plan(p_user uuid, p_plan text, p_days int default 30)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_plan not in ('free', 'premium', 'school') then raise exception 'invalid plan'; end if;
  update public.profiles
     set plan = p_plan,
         subscription_status = 'active',
         subscription_ends_at = case when p_plan = 'free' then null else now() + make_interval(days => p_days) end,
         updated_at = now()
   where id = p_user;
end $$;

create or replace function public.admin_tickets()
returns table(id uuid, email text, subject text, message text, status text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
    select t.id, u.email::text, t.subject, t.message, t.status, t.created_at
    from public.support_tickets t left join auth.users u on u.id = t.user_id
    order by t.created_at desc limit 100;
end $$;

create or replace function public.admin_set_ticket(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('open', 'in_progress', 'closed') then raise exception 'invalid status'; end if;
  update public.support_tickets set status = p_status where id = p_id;
end $$;

revoke all on function public.is_admin(), public.admin_stats(), public.admin_users(text, int),
  public.admin_set_plan(uuid, text, int), public.admin_tickets(), public.admin_set_ticket(uuid, text) from public, anon;
grant execute on function public.is_admin(), public.admin_stats(), public.admin_users(text, int),
  public.admin_set_plan(uuid, text, int), public.admin_tickets(), public.admin_set_ticket(uuid, text) to authenticated;

-- Premier administrateur (remplace l’adresse e-mail puis décommente) :
-- update public.profiles set is_admin = true where id = (select id from auth.users where email = 'TON_EMAIL');

-- Optionnel, après avoir désactivé « Confirm email » : valider les comptes déjà créés mais non confirmés.
-- update auth.users set email_confirmed_at = now() where email_confirmed_at is null;

-- Annonces globales : seuls les administrateurs peuvent publier ou modifier une annonce.
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 120),
  message text not null check (char_length(message) between 3 and 2000),
  kind text not null default 'info' check (kind in ('info','success','warning','urgent')),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists announcements_active_created_idx on public.announcements(is_active, created_at desc);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to authenticated;
drop policy if exists "authenticated users read active announcements" on public.announcements;
create policy "authenticated users read active announcements" on public.announcements
  for select to authenticated using (is_active = true);

create or replace function public.admin_announcements()
returns table(id uuid, title text, message text, kind text, is_active boolean, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select a.id, a.title, a.message, a.kind, a.is_active, a.created_at
    from public.announcements a order by a.created_at desc limit 100;
end $$;

create or replace function public.admin_publish_announcement(p_title text, p_message text, p_kind text default 'info')
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if char_length(trim(p_title)) not between 3 and 120 then raise exception 'invalid title'; end if;
  if char_length(trim(p_message)) not between 3 and 2000 then raise exception 'invalid message'; end if;
  if p_kind not in ('info','success','warning','urgent') then raise exception 'invalid kind'; end if;
  insert into public.announcements(title, message, kind, created_by)
  values (trim(p_title), trim(p_message), p_kind, auth.uid()) returning id into new_id;
  return new_id;
end $$;

create or replace function public.admin_toggle_announcement(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  update public.announcements set is_active = p_active where id = p_id;
end $$;

revoke all on function public.admin_announcements(), public.admin_publish_announcement(text,text,text), public.admin_toggle_announcement(uuid,boolean) from public, anon;
grant execute on function public.admin_announcements(), public.admin_publish_announcement(text,text,text), public.admin_toggle_announcement(uuid,boolean) to authenticated;
