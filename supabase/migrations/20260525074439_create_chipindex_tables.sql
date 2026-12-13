create table players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  exchange_rate numeric,
  created_at timestamptz not null default now()
);

create table session_entries (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  chips integer not null,
  unique(session_id, player_id)
);
