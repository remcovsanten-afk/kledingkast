-- Eén keer uitvoeren in de SQL Editor van Supabase, NADAT de accounts zijn aangemaakt.
-- Alleen accounts die op dat moment bestaan krijgen toegang. Later iemand toevoegen: voer dit opnieuw uit,
-- maar controleer eerst bij Authentication > Users of daar geen onbekende accounts staan.
create table if not exists public.members (id uuid primary key references auth.users(id) on delete cascade);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;
insert into public.members select id from auth.users on conflict do nothing;

create or replace function public.is_member() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.members where id = (select auth.uid())) $$;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

create table if not exists public.things (
  id text primary key, s text not null check (s in ('items','sets','photos','meta')),
  data jsonb not null default '{}', deleted boolean not null default false, updated_at timestamptz not null default now());
create index if not exists things_updated on public.things (updated_at, id);
alter table public.things enable row level security;
revoke all on public.things from anon, authenticated;
grant select, insert, update on public.things to authenticated;
drop policy if exists "leden" on public.things;
create policy "leden" on public.things for all to authenticated using ((select public.is_member())) with check ((select public.is_member()));

create or replace function public.touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = clock_timestamp(); return new; end $$;
drop trigger if exists touch on public.things;
create trigger touch before insert or update on public.things for each row execute function public.touch();

insert into storage.buckets (id, name, public) values ('kast', 'kast', false) on conflict (id) do update set public = false;
drop policy if exists "leden kast" on storage.objects;
create policy "leden kast" on storage.objects for all to authenticated
  using (bucket_id = 'kast' and (select public.is_member())) with check (bucket_id = 'kast' and (select public.is_member()));

select email as heeft_toegang from auth.users where id in (select id from public.members);
