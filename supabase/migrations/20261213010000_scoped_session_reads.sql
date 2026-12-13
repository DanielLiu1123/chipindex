begin;

-- Filter on the position before ranking opponents, including on deep pages.
-- A plain OFFSET would still evaluate summaries for every skipped session.
create view public.chipindex_session_list with (security_invoker = true) as
select page.group_id, page.status, page.position, page.id, r.date, r.description,
       r.exchange_rate, r.player_count, r.winners
from (
  select group_id, status, id, row_number() over (
    partition by group_id, status
    order by case when status = 'OPEN' then started_at end desc,
             case when status = 'SETTLED' then date end desc,
             case when status = 'SETTLED' then ended_at end desc nulls last, id desc
  ) as position
  from public.session where deleted_at is null
) page
cross join lateral (
  select date, description, exchange_rate, player_count, winners
  from public.chipindex_sessions where id = page.id limit 1
) r;

create index if not exists idx_chipindex_active_player_sessions
  on public.session_participant (player_id, session_id) where deleted_at is null;

-- Drive ranking from the player's own sessions. The unique session/player key
-- gives at most one match after the window has ranked all opponents.
create view public.chipindex_player_results with (security_invoker = true) as
select s.group_id, a.player_id, s.id as session_id, s.date, s.description, s.exchange_rate, s.ended_at,
       r.chips, r.final_chips, r.total_buyin, r.buy_in_count, r.is_pog
from public.session_participant a
join public.session s on s.id = a.session_id
cross join lateral (
  select chips, final_chips, total_buyin, buy_in_count, is_pog
  from public.chipindex_results
  where session_id = a.session_id and player_id = a.player_id
  limit 1
) r
where a.deleted_at is null and s.deleted_at is null and s.status = 'SETTLED';

-- The lazy chart and its table share one statement snapshot, even across
-- concurrent settlements. Only the group row is subject to PostgREST's row cap.
create view public.chipindex_history with (security_invoker = true) as
select g.id as group_id,
       coalesce((select jsonb_agg(to_jsonb(t) - 'group_id')
                 from public.chipindex_standings t where t.group_id = g.id), '[]') as standings,
       coalesce((select jsonb_agg(jsonb_build_object(
                   'id', s.id, 'date', s.date, 'ended_at', s.ended_at,
                   'exchange_rate', s.exchange_rate, 'session_entries', s.session_entries)
                   order by s.date, s.id)
                 from public.chipindex_sessions s
                 where s.group_id = g.id and s.status = 'SETTLED'), '[]') as sessions
from public."group" g where g.deleted_at is null;

revoke all on public.chipindex_session_list, public.chipindex_player_results,
  public.chipindex_history from public, anon, authenticated;
grant select on public.chipindex_session_list, public.chipindex_player_results,
  public.chipindex_history to anon, authenticated;
commit;
