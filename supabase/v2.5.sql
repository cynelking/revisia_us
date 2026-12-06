-- RévisIA 2.5 — groupes d'étude, partage de cours, salles en direct, progression et classement.
-- À exécuter dans Supabase > SQL Editor, après schema.sql, admin.sql et v2.1.sql.

-- ---------------------------------------------------------------------------
-- Profils : code ami (pour s'ajouter entre apprenants sans exposer l'e-mail)
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists friend_code text;
update public.profiles set friend_code = upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)) where friend_code is null;
alter table public.profiles alter column friend_code set default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
create unique index if not exists profiles_friend_code_idx on public.profiles (friend_code);

-- ---------------------------------------------------------------------------
-- Groupes d'étude
-- ---------------------------------------------------------------------------
alter table public.study_groups add column if not exists join_code text;
update public.study_groups set join_code = upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8)) where join_code is null;
alter table public.study_groups alter column join_code set default upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8));
create unique index if not exists study_groups_join_code_idx on public.study_groups (join_code);

create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.study_group_members where group_id = gid and user_id = auth.uid());
$$;

-- Le propriétaire devient automatiquement membre (rôle owner).
create or replace function public.group_add_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.study_group_members (group_id, user_id, role) values (new.id, new.owner_id, 'owner') on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists on_study_group_created on public.study_groups;
create trigger on_study_group_created after insert on public.study_groups for each row execute procedure public.group_add_owner();
insert into public.study_group_members (group_id, user_id, role)
select id, owner_id, 'owner' from public.study_groups on conflict do nothing;

drop policy if exists "members read group" on public.study_groups;
create policy "members read group" on public.study_groups for select to authenticated using (public.is_group_member(id));
drop policy if exists "members read members" on public.study_group_members;
create policy "members read members" on public.study_group_members for select to authenticated using (public.is_group_member(group_id));
drop policy if exists "members leave group" on public.study_group_members;
create policy "members leave group" on public.study_group_members for delete to authenticated using (user_id = auth.uid() and role <> 'owner');
grant delete on public.study_group_members to authenticated;

-- Rejoindre un groupe avec son code.
create or replace function public.join_group(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select id into gid from public.study_groups where join_code = upper(trim(code));
  if gid is null then raise exception 'Code de groupe introuvable.'; end if;
  insert into public.study_group_members (group_id, user_id, role) values (gid, auth.uid(), 'member') on conflict do nothing;
  return gid;
end;
$$;

-- Membres d'un groupe avec leur nom d'affichage.
create or replace function public.group_members_list(gid uuid)
returns table (user_id uuid, display_name text, role text, joined_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(p.display_name, 'Apprenant'), m.role, m.joined_at
  from public.study_group_members m left join public.profiles p on p.id = m.user_id
  where m.group_id = gid and public.is_group_member(gid)
  order by m.joined_at;
$$;

-- Messages d'un groupe avec le nom de l'auteur.
create or replace function public.group_messages_list(gid uuid, max_rows int default 200)
returns table (id uuid, user_id uuid, display_name text, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select s.id, s.user_id, coalesce(p.display_name, 'Apprenant') as display_name, s.body, s.created_at
    from public.study_messages s left join public.profiles p on p.id = s.user_id
    where s.group_id = gid and public.is_group_member(gid)
    order by s.created_at desc limit greatest(1, least(max_rows, 500))
  ) t order by created_at;
$$;

-- ---------------------------------------------------------------------------
-- Partage de cours (lien ou groupe)
-- ---------------------------------------------------------------------------
create table if not exists public.course_shares (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  group_id uuid references public.study_groups(id) on delete cascade,
  code text not null unique default upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10)),
  title text not null,
  created_at timestamptz not null default now()
);
create index if not exists course_shares_owner_idx on public.course_shares (owner_id, created_at desc);
create index if not exists course_shares_group_idx on public.course_shares (group_id, created_at desc);
alter table public.course_shares enable row level security;
drop policy if exists "owner manages shares" on public.course_shares;
create policy "owner manages shares" on public.course_shares for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.courses c where c.id = course_id and c.user_id = auth.uid())
              and (group_id is null or public.is_group_member(group_id)));
drop policy if exists "group reads shares" on public.course_shares;
create policy "group reads shares" on public.course_shares for select to authenticated using (group_id is not null and public.is_group_member(group_id));
grant select, insert, update, delete on public.course_shares to authenticated;

-- Lecture d'un cours partagé : lien libre (group_id null) ou membre du groupe.
create or replace function public.get_share(share_code text)
returns table (code text, title text, content jsonb, author text, group_id uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.code, s.title, c.content, coalesce(p.display_name, 'Apprenant'), s.group_id, s.created_at
  from public.course_shares s
  join public.courses c on c.id = s.course_id
  left join public.profiles p on p.id = s.owner_id
  where s.code = upper(trim(share_code)) and auth.uid() is not null
    and (s.group_id is null or public.is_group_member(s.group_id));
$$;

-- Copie d'un cours partagé dans sa propre bibliothèque.
create or replace function public.import_share(share_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare src record; new_id uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select s.title, c.content into src
  from public.course_shares s join public.courses c on c.id = s.course_id
  where s.code = upper(trim(share_code)) and (s.group_id is null or public.is_group_member(s.group_id));
  if src is null then raise exception 'Cours partagé introuvable ou accès refusé.'; end if;
  insert into public.courses (user_id, title, content) values (auth.uid(), left(src.title, 180), src.content) returning id into new_id;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Salles de révision en direct (état persistant ; synchronisation via Realtime)
-- ---------------------------------------------------------------------------
create table if not exists public.live_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6)),
  host_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  group_id uuid references public.study_groups(id) on delete set null,
  title text not null check (char_length(title) between 1 and 180),
  deck jsonb not null,
  card_index int not null default 0,
  revealed boolean not null default false,
  status text not null default 'open' check (status in ('open', 'ended')),
  created_at timestamptz not null default now()
);
create index if not exists live_rooms_group_idx on public.live_rooms (group_id, created_at desc);
alter table public.live_rooms enable row level security;
drop policy if exists "host manages room" on public.live_rooms;
create policy "host manages room" on public.live_rooms for all to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid() and (group_id is null or public.is_group_member(group_id)));
drop policy if exists "group reads rooms" on public.live_rooms;
create policy "group reads rooms" on public.live_rooms for select to authenticated using (group_id is not null and public.is_group_member(group_id));
grant select, insert, update, delete on public.live_rooms to authenticated;

create or replace function public.room_by_code(room_code text)
returns table (id uuid, code text, host_id uuid, host_name text, title text, deck jsonb, card_index int, revealed boolean, status text)
language sql stable security definer set search_path = public as $$
  select r.id, r.code, r.host_id, coalesce(p.display_name, 'Hôte'), r.title, r.deck, r.card_index, r.revealed, r.status
  from public.live_rooms r left join public.profiles p on p.id = r.host_id
  where r.code = upper(trim(room_code)) and auth.uid() is not null;
$$;

-- ---------------------------------------------------------------------------
-- Progression : XP, niveau, série quotidienne, semaine en cours
-- ---------------------------------------------------------------------------
create or replace function public._user_stats(uid uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with act as (
    select (reviewed_at at time zone 'UTC')::date as day, 'review'::text as kind from public.review_log where user_id = uid
    union all
    select (created_at at time zone 'UTC')::date, 'attempt' from public.attempts where user_id = uid
  ),
  days as (select distinct day from act),
  numbered as (select day, day - (row_number() over (order by day))::int as grp from days),
  runs as (select count(*)::int as n, max(day) as last_day from numbered group by grp),
  wk as (select date_trunc('week', now() at time zone 'UTC')::date as start)
  select jsonb_build_object(
    'reviews_total', (select count(*) from act where kind = 'review'),
    'attempts_total', (select count(*) from act where kind = 'attempt'),
    'reviews_week', (select count(*) from act, wk where kind = 'review' and day >= wk.start),
    'attempts_week', (select count(*) from act, wk where kind = 'attempt' and day >= wk.start),
    'days_week', (select count(*) from days, wk where day >= wk.start),
    'courses', (select count(*) from public.courses where user_id = uid),
    'streak', coalesce((select max(n) from runs where last_day >= (now() at time zone 'UTC')::date - 1), 0),
    'best_streak', coalesce((select max(n) from runs), 0)
  );
$$;
revoke all on function public._user_stats(uuid) from public, anon, authenticated;

create or replace function public.my_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else public._user_stats(auth.uid()) end;
$$;

-- ---------------------------------------------------------------------------
-- Amis et classement (avec consentement : demande puis acceptation)
-- ---------------------------------------------------------------------------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);
alter table public.friendships enable row level security;
drop policy if exists "friendship parties read" on public.friendships;
create policy "friendship parties read" on public.friendships for select to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
drop policy if exists "friendship parties delete" on public.friendships;
create policy "friendship parties delete" on public.friendships for delete to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
grant select, delete on public.friendships to authenticated;

create or replace function public.friend_request(code text)
returns text language plpgsql security definer set search_path = public as $$
declare other uuid; existing record;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select id into other from public.profiles where friend_code = upper(trim(code));
  if other is null then raise exception 'Code ami introuvable.'; end if;
  if other = auth.uid() then raise exception 'C’est votre propre code.'; end if;
  select * into existing from public.friendships
    where (requester_id = auth.uid() and addressee_id = other) or (requester_id = other and addressee_id = auth.uid());
  if existing.id is not null then
    if existing.status = 'pending' and existing.addressee_id = auth.uid() then
      update public.friendships set status = 'accepted' where id = existing.id;
      return 'accepted';
    end if;
    return existing.status;
  end if;
  insert into public.friendships (requester_id, addressee_id) values (auth.uid(), other);
  return 'pending';
end;
$$;

create or replace function public.friend_respond(request_id uuid, accept boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if accept then
    update public.friendships set status = 'accepted' where id = request_id and addressee_id = auth.uid() and status = 'pending';
  else
    delete from public.friendships where id = request_id and addressee_id = auth.uid();
  end if;
end;
$$;

create or replace function public.friends_list()
returns table (id uuid, other_id uuid, display_name text, status text, incoming boolean)
language sql stable security definer set search_path = public as $$
  select f.id, o.id, coalesce(o.display_name, 'Apprenant'), f.status, (f.addressee_id = auth.uid())
  from public.friendships f
  join public.profiles o on o.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where auth.uid() in (f.requester_id, f.addressee_id)
  order by f.created_at desc;
$$;

create or replace function public.leaderboard()
returns table (user_id uuid, display_name text, xp int, streak int, is_me boolean)
language sql stable security definer set search_path = public as $$
  with circle as (
    select auth.uid() as uid
    union
    select case when requester_id = auth.uid() then addressee_id else requester_id end
    from public.friendships where status = 'accepted' and auth.uid() in (requester_id, addressee_id)
  )
  select c.uid, coalesce(p.display_name, 'Apprenant'),
         ((s->>'reviews_total')::int * 5 + (s->>'attempts_total')::int * 20 + (s->>'courses')::int * 10),
         (s->>'streak')::int, (c.uid = auth.uid())
  from circle c
  left join public.profiles p on p.id = c.uid
  cross join lateral (select public._user_stats(c.uid) as s) x
  where auth.uid() is not null
  order by 3 desc, 4 desc;
$$;

grant execute on function
  public.is_group_member(uuid), public.join_group(text), public.group_members_list(uuid), public.group_messages_list(uuid, int),
  public.get_share(text), public.import_share(text), public.room_by_code(text), public.my_stats(),
  public.friend_request(text), public.friend_respond(uuid, boolean), public.friends_list(), public.leaderboard()
to authenticated;
