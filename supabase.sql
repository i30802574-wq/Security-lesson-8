-- ============================================================
-- BookNest — Supabase schema
-- Run this in Supabase Studio -> SQL Editor.
-- ============================================================

-- 1. TABLES ---------------------------------------------------

create table if not exists public.books (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  author       text not null,
  genre        text,
  description  text,
  cover_url    text,
  created_at   timestamptz not null default now()
);

create table if not exists public.reviews (
  id          uuid primary key default gen_random_uuid(),
  book_id     uuid not null references public.books(id) on delete cascade,
  reviewer    text not null,
  rating      int  not null check (rating between 1 and 5),
  comment     text,
  created_at  timestamptz not null default now()
);

create index if not exists reviews_book_id_idx on public.reviews(book_id);

-- 2. GRANTS (required for the Data API / anon key) -----------

grant select, insert, update, delete on public.books   to anon, authenticated;
grant select, insert, update, delete on public.reviews to anon, authenticated;
grant all on public.books, public.reviews to service_role;

-- 3. ROW LEVEL SECURITY --------------------------------------

alter table public.books   enable row level security;
alter table public.reviews enable row level security;

-- Public read for everyone (teaching demo).
create policy "Books are readable by everyone"
  on public.books for select using (true);

create policy "Reviews are readable by everyone"
  on public.reviews for select using (true);

-- Public write (teaching demo). In production, replace with
-- auth.uid() based policies and add an "owner" column.
create policy "Anyone can insert books"
  on public.books for insert with check (true);

create policy "Anyone can update books"
  on public.books for update using (true) with check (true);

create policy "Anyone can delete books"
  on public.books for delete using (true);

create policy "Anyone can insert reviews"
  on public.reviews for insert with check (true);

-- 4. SEED DATA -----------------------------------------------

insert into public.books (title, author, genre, description) values
  ('The Midnight Library',   'Matt Haig',        'Fiction',  'Between life and death, a library of infinite choices.'),
  ('Project Hail Mary',      'Andy Weir',        'Sci-Fi',   'A lone astronaut must save humanity.'),
  ('Atomic Habits',          'James Clear',      'Non-fiction', 'Tiny changes, remarkable results.'),
  ('The Name of the Wind',   'Patrick Rothfuss', 'Fantasy',  'The legend of Kvothe told in his own words.'),
  ('Educated',               'Tara Westover',    'Biography','A memoir about learning against the odds.')
on conflict do nothing;
