-- Additive read models. Deploy before the application. All reads retain the
-- caller's table privileges and RLS policies, including nested views.
begin;

create view public.chipindex_results with (security_invoker = true) as
select r.*, chips = max(chips) over (partition by group_id, session_id) as is_pog
from (
  select s.group_id, s.id as session_id, s.date, s.ended_at, s.description,
         s.status, s.exchange_rate, p.player_id, p.final_chips,
         coalesce(sum(b.amount), 0) as total_buyin, count(b.id) as buy_in_count,
         coalesce(p.final_chips, 0) - coalesce(sum(b.amount), 0) as chips
  from public.session s
  join public.session_participant p on p.session_id = s.id and p.deleted_at is null
  left join public.buy_in b on b.session_id = s.id and b.player_id = p.player_id and b.deleted_at is null
  where s.deleted_at is null
  group by s.id, p.id
) r;

-- Include current members with no sessions and former members with history.
create view public.chipindex_standings with (security_invoker = true) as
select coalesce(g.group_id, t.group_id) as group_id, p.id, p.name,
       p.created_at, p.updated_at, p.deleted_at,
       coalesce(t.total_chips, 0) as total_chips, coalesce(t.total_yuan, 0) as total_yuan,
       coalesce(t.sessions_played, 0) as sessions_played,
       coalesce(t.wins, 0) as wins, coalesce(t.pog_count, 0) as pog_count
from (select group_id, player_id from public.group_player where deleted_at is null) g
full join (
  select group_id, player_id, sum(chips) as total_chips,
         sum(chips::float8 / coalesce(exchange_rate, 40)::float8 order by date, session_id) as total_yuan,
         count(*) as sessions_played, count(*) filter (where chips > 0) as wins,
         count(*) filter (where is_pog) as pog_count
  from public.chipindex_results where status = 'SETTLED'
  group by group_id, player_id
) t using (group_id, player_id)
join public.player p on p.id = coalesce(g.player_id, t.player_id) and p.deleted_at is null;

-- History requests select only the net series. Session lists select only
-- counts and winner names. Empty sessions remain visible.
create view public.chipindex_sessions with (security_invoker = true) as
select s.group_id, s.id, s.date, s.description, s.status, s.exchange_rate, s.started_at, s.ended_at,
       count(r.player_id) as player_count,
       coalesce(jsonb_agg(jsonb_build_object('player_id', r.player_id, 'name', coalesce(p.name, r.player_id::text))
         order by r.player_id) filter (where r.is_pog and s.status = 'SETTLED'), '[]') as winners,
       coalesce(jsonb_agg(jsonb_build_object('player_id', r.player_id, 'chips', r.chips)
         order by r.player_id) filter (where r.player_id is not null), '[]') as session_entries
from public.session s
left join public.chipindex_results r on r.group_id = s.group_id and r.session_id = s.id
left join public.player p on p.id = r.player_id and p.deleted_at is null
where s.deleted_at is null
group by s.id;

-- A consistent, ordered snapshot, including all buy-ins even above the
-- PostgREST row limit. The two independent aggregates avoid a cross product.
create view public.chipindex_snapshot with (security_invoker = true) as
select s.group_id, s.id, s.created_at, s.date, s.description, s.exchange_rate,
       s.buy_in_unit, s.started_at, s.ended_at, s.status,
       coalesce((select jsonb_agg(jsonb_build_object(
         'id', a.id, 'player_id', a.player_id, 'name', p.name, 'final_chips', a.final_chips,
         'settled_at', a.settled_at, 'created_at', a.created_at) order by a.created_at, a.id)
         from public.session_participant a
         left join public.player p on p.id = a.player_id and p.deleted_at is null
         where a.session_id = s.id and a.deleted_at is null), '[]') as participants,
       coalesce((select jsonb_agg(jsonb_build_object(
         'id', b.id, 'player_id', b.player_id, 'amount', b.amount, 'created_at', b.created_at)
         order by b.created_at, b.id)
         from public.buy_in b where b.session_id = s.id and b.deleted_at is null), '[]') as buy_ins
from public.session s where s.deleted_at is null;

revoke all on public.chipindex_results, public.chipindex_standings, public.chipindex_sessions,
  public.chipindex_snapshot from public, anon, authenticated;
grant select on public.chipindex_results, public.chipindex_standings, public.chipindex_sessions,
  public.chipindex_snapshot to anon, authenticated;
commit;
