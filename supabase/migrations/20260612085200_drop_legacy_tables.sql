-- Legacy schema, fully superseded by session / session_participant / buy_in / player.
-- All 141 active rows verified to have exact equivalents in the new schema
-- (matched on date + player name + net chips) before dropping.
DROP TABLE public.session_entries;
DROP TABLE public.players;
DROP TABLE public.sessions;
