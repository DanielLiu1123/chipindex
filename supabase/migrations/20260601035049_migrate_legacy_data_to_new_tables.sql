-- 1. players → player
INSERT INTO public.player (id, name, created_at, updated_at, deleted_at)
SELECT id, name, created_at, created_at, deleted_at
FROM public.players;

-- 2. sessions → session（全部标 SETTLED，started_at/ended_at 留 NULL）
INSERT INTO public.session
  (id, date, status, exchange_rate, buy_in_unit, description, started_at, ended_at, created_at, updated_at, deleted_at)
SELECT id, date, 'SETTLED', exchange_rate, NULL, description, NULL, NULL, created_at, created_at, deleted_at
FROM public.sessions;

-- 3. session_entries → session_participant
--    final_chips = amount + net,  amount = 2000 × max(1, ⌈−net/2000⌉)
INSERT INTO public.session_participant
  (id, session_id, player_id, final_chips, settled_at, created_at, updated_at, deleted_at)
SELECT
  e.id, e.session_id, e.player_id,
  ((2000 * GREATEST(1, CEIL((-e.chips)::numeric / 2000)))::int) + e.chips AS final_chips,
  s.created_at, s.created_at, s.created_at, e.deleted_at
FROM public.session_entries e
JOIN public.sessions s ON s.id = e.session_id;

-- 4. session_entries → buy_in（每人一条合成买入，amount = 2000×N）
INSERT INTO public.buy_in
  (session_id, player_id, amount, created_at, updated_at, deleted_at)
SELECT
  e.session_id, e.player_id,
  (2000 * GREATEST(1, CEIL((-e.chips)::numeric / 2000)))::int AS amount,
  s.created_at, s.created_at, e.deleted_at
FROM public.session_entries e
JOIN public.sessions s ON s.id = e.session_id;
