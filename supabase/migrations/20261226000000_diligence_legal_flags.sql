create table public.diligence_legal_flags (
  id            uuid primary key default gen_random_uuid(),
  deal_id       uuid not null references public.diligence_deals(id) on delete cascade,
  fund_id       uuid not null references public.funds(id) on delete cascade,
  category      text not null check (category in ('bankruptcy','lawsuit','osha')),
  external_id   text not null,
  matched_name  text not null,
  match_score   numeric not null,
  title         text not null,
  filed_on      date,
  url           text,
  contradicts   text,
  status        text not null default 'open' check (status in ('open','confirmed','false_match')),
  created_at    timestamptz not null default now(),
  unique (deal_id, category, external_id)
);
alter table public.diligence_legal_flags enable row level security;
create policy "diligence_legal_flags read" on public.diligence_legal_flags for select to authenticated
  using (fund_id = any(public.fund_ids_readable('diligence')));
create policy "diligence_legal_flags write" on public.diligence_legal_flags for all to authenticated
  using (fund_id = any(public.fund_ids_writable('diligence')))
  with check (fund_id = any(public.fund_ids_writable('diligence')));

-- A member limited to certain entities sees flags only for deals they can see.
create policy "Only the caller's entities" on public.diligence_legal_flags as restrictive for all to authenticated
  using (fund_id = any((select public.unscoped_fund_ids())::uuid[]) or deal_id = any((select public.diligence_ids_readable())::uuid[]))
  with check (fund_id = any((select public.unscoped_fund_ids())::uuid[]) or deal_id = any((select public.diligence_ids_readable())::uuid[]));

grant select, insert, update, delete on public.diligence_legal_flags to authenticated;
grant all on public.diligence_legal_flags to service_role;
