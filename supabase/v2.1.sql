-- RévisIA 2.1 — répétition espacée, historique de révision, cache d’import.
-- À exécuter dans Supabase > SQL Editor (après schema.sql et admin.sql).

create table if not exists public.card_reviews (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  card_index int not null,
  ease real not null default 2.5,
  interval_days int not null default 0,
  repetitions int not null default 0,
  due timestamptz not null default now(),
  last_reviewed timestamptz not null default now(),
  primary key (user_id, course_id, card_index)
);
create index if not exists card_reviews_due_idx on public.card_reviews (user_id, due);

create table if not exists public.review_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  card_index int,
  rating int not null check (rating between 1 and 5),
  reviewed_at timestamptz not null default now()
);
create index if not exists review_log_user_idx on public.review_log (user_id, reviewed_at);

alter table public.card_reviews enable row level security;
alter table public.review_log enable row level security;
drop policy if exists "own card_reviews" on public.card_reviews;
drop policy if exists "own review_log" on public.review_log;
create policy "own card_reviews" on public.card_reviews for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own review_log" on public.review_log for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.card_reviews, public.review_log to authenticated;

-- Cache d’import : un même fichier ré-importé ne consomme ni quota ni appel IA.
alter table public.courses add column if not exists source_hash text;
create index if not exists courses_user_hash_idx on public.courses (user_id, source_hash);
