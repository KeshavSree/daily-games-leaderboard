create table public.party_rooms (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  expires_at timestamptz not null,
  version integer not null default 0,
  state jsonb not null check (jsonb_typeof(state) = 'object')
);

create index party_rooms_expires_at_idx on public.party_rooms (expires_at);
alter table public.party_rooms enable row level security;
revoke all on public.party_rooms from public, anon, authenticated;
grant select, insert, update, delete on public.party_rooms to service_role;
