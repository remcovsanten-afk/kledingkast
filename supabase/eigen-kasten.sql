-- Van één gedeelde kast naar een eigen kast per account. Eén keer uitvoeren in de SQL Editor van Supabase.
-- Alles wat er nu in de kast zit, gaat naar het account hieronder. Er wordt niets verwijderd.
begin;
alter table public.members add column if not exists oud boolean not null default false;
alter table public.things add column if not exists owner uuid references auth.users(id) on delete cascade;

do $$ declare wie uuid; begin
  select id into wie from auth.users where lower(email) = lower('VUL-HIER-HET-E-MAILADRES-IN');
  if wie is null then raise exception 'Er is geen account met dit e-mailadres. Er is niets veranderd.'; end if;
  if exists (select 1 from public.members where oud) then raise exception 'De kasten zijn al gesplitst. Er is niets veranderd.'; end if;
  insert into public.members (id, oud) values (wie, true) on conflict (id) do update set oud = true;
  update public.things set owner = wie where owner is null;
end $$;

alter table public.things alter column owner set not null, alter column owner set default auth.uid();
alter table public.things drop constraint if exists things_pkey;
alter table public.things add primary key (owner, id);
create index if not exists things_owner_updated on public.things (owner, updated_at, id);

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
commit;
notify pgrst, 'reload schema';

select u.email as account, count(t.id) filter (where t.s = 'items' and not t.deleted) as kledingstukken, count(t.id) filter (where t.s = 'sets' and not t.deleted) as setjes
from public.members m join auth.users u on u.id = m.id left join public.things t on t.owner = m.id group by u.email order by 2 desc;
