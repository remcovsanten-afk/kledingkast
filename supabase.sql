-- Eén keer uitvoeren in de SQL Editor van een NIEUW Supabase-project, NADAT de accounts zijn aangemaakt. Elk account krijgt een eigen kast.
-- Bestond de gedeelde kast al, voer dan eerst supabase/eigen-kasten.sql uit.
-- Alleen accounts die op dat moment bestaan krijgen toegang. Later iemand toevoegen: voer dit opnieuw uit,
-- maar controleer eerst bij Authentication > Users of daar geen onbekende accounts staan.
create table if not exists public.members (id uuid primary key references auth.users(id) on delete cascade);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;
-- oud = mag bij foto's uit de tijd dat er nog één gedeelde kast was
alter table public.members add column if not exists oud boolean not null default false;
insert into public.members select id from auth.users on conflict do nothing;

create or replace function public.is_member() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.members where id = (select auth.uid())) $$;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

create table if not exists public.things (
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null, s text not null check (s in ('items','sets','photos','meta')),
  data jsonb not null default '{}', deleted boolean not null default false, updated_at timestamptz not null default now(),
  primary key (owner, id));
create index if not exists things_owner_updated on public.things (owner, updated_at, id);
alter table public.things enable row level security;
revoke all on public.things from anon, authenticated;
grant select, insert, update on public.things to authenticated;

create or replace function public.touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = clock_timestamp(); return new; end $$;
drop trigger if exists touch on public.things;
create trigger touch before insert or update on public.things for each row execute function public.touch();

insert into storage.buckets (id, name, public) values ('kast', 'kast', false) on conflict (id) do update set public = false;

create or replace function public.is_mine(name text) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.members m where m.id = (select auth.uid())
  and (name like m.id::text || '/%' or (m.oud and position('/' in name) = 0))) $$;
revoke all on function public.is_mine(text) from public, anon;
grant execute on function public.is_mine(text) to authenticated;

drop policy if exists "leden" on public.things;
create policy "leden" on public.things for all to authenticated
  using (owner = (select auth.uid()) and (select public.is_member())) with check (owner = (select auth.uid()) and (select public.is_member()));
drop policy if exists "leden kast" on storage.objects;
create policy "leden kast" on storage.objects for all to authenticated
  using (bucket_id = 'kast' and public.is_mine(name)) with check (bucket_id = 'kast' and public.is_mine(name));

select email as heeft_toegang from auth.users where id in (select id from public.members);
