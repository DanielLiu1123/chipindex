-- Run after the migration in a disposable database. All fixture data rolls back.
begin;
do $$
declare
  g uuid := gen_random_uuid();
  settled uuid := gen_random_uuid();
  live uuid := gen_random_uuid();
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  totals record;
begin
  insert into public."group" (id, name) values (g, g::text);
  insert into player (id, name) values (a, a::text), (b, b::text), (c, c::text);
  insert into group_player (group_id, player_id, deleted_at)
    values (g, a, null), (g, b, now()), (g, c, null);
  insert into session (id, group_id, date, status, exchange_rate)
    values (settled, g, current_date, 'SETTLED', 40), (live, g, current_date, 'OPEN', 40);
  insert into session_participant (session_id, player_id, final_chips, deleted_at)
    values (settled, a, 1081, null), (settled, b, 80, null), (settled, c, 5000, now()),
           (live, a, null, null);
  insert into buy_in (session_id, player_id, amount)
    select settled, a, 1 from generate_series(1, 1001);
  insert into buy_in (session_id, player_id, amount, deleted_at)
    values (settled, a, 100, now()), (live, a, 200, null);

  select * into strict totals from chipindex_standings where group_id = g and id = a;
  if (totals.total_chips, totals.total_yuan, totals.sessions_played, totals.wins, totals.pog_count)
     is distinct from (80::numeric, 2::float8, 1::bigint, 1::bigint, 1::bigint)
    then raise exception 'Incorrect settled totals %', totals; end if;
  if not exists (select from chipindex_standings where group_id = g and id = b and pog_count = 1)
     or not exists (select from chipindex_standings where group_id = g and id = c and sessions_played = 0)
    then raise exception 'Missing historical or inactive member'; end if;
  if not exists (select from chipindex_sessions where id = settled and player_count = 2
                 and jsonb_array_length(winners) = 2 and jsonb_array_length(session_entries) = 2)
    then raise exception 'Incorrect tie or deleted participant included'; end if;
  if not exists (select from chipindex_results where session_id = live and chips = -200)
    then raise exception 'Incorrect open balance'; end if;
  if not exists (select from chipindex_snapshot where id = settled
                 and jsonb_array_length(buy_ins) = 1001 and jsonb_array_length(participants) = 2)
    then raise exception 'Incorrect snapshot size'; end if;
  if not exists (select from chipindex_session_list where group_id = g and status = 'SETTLED'
                 and position = 1 and id = settled and jsonb_array_length(winners) = 2)
     or not exists (select from chipindex_session_list where group_id = g and status = 'OPEN'
                 and position = 1 and id = live and winners = '[]'::jsonb)
    then raise exception 'Incorrect positions or winner list'; end if;
  if not exists (select from chipindex_player_results where group_id = g and player_id = a
                 and session_id = settled and buy_in_count = 1001 and is_pog)
     or exists (select from chipindex_player_results where group_id = g and session_id = live)
    then raise exception 'Incorrect player history'; end if;
  if not exists (select from chipindex_history where group_id = g
                 and jsonb_array_length(standings) = 3 and jsonb_array_length(sessions) = 1
                 and sessions->0->>'id' = settled::text)
    then raise exception 'Incomplete leaderboard snapshot'; end if;

  update session_participant set final_chips = 81 where session_id = settled and player_id = b;
  if not exists (select from chipindex_player_results where group_id = g and player_id = a and not is_pog)
    then raise exception 'Ranking excluded an opponent'; end if;

  insert into session (id, group_id, date, status, exchange_rate)
    select gen_random_uuid(), g, current_date - i, 'SETTLED', 40 from generate_series(1, 1000) i;
  if not exists (select from chipindex_history where group_id = g and jsonb_array_length(sessions) = 1001)
     or not exists (select from chipindex_session_list where group_id = g and status = 'SETTLED'
                 and position = 1001 and player_count = 0 and winners = '[]'::jsonb)
    then raise exception 'Deep page or empty session lost'; end if;
end $$;
rollback;
