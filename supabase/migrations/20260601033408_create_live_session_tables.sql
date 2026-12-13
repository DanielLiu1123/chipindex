-- 通用 updated_at 触发器函数
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- player
CREATE TABLE public.player (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE TRIGGER trg_player_updated_at BEFORE UPDATE ON public.player
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- session
CREATE TABLE public.session (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date          date NOT NULL,
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','settled')),
  exchange_rate numeric,
  buy_in_unit   int,
  description   text,
  started_at    timestamptz,
  ended_at      timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);
CREATE TRIGGER trg_session_updated_at BEFORE UPDATE ON public.session
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- session_participant
CREATE TABLE public.session_participant (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid NOT NULL REFERENCES public.session(id),
  player_id   uuid NOT NULL REFERENCES public.player(id),
  final_chips int,
  settled_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz,
  UNIQUE (session_id, player_id)
);
CREATE TRIGGER trg_session_participant_updated_at BEFORE UPDATE ON public.session_participant
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- buy_in
CREATE TABLE public.buy_in (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.session(id),
  player_id  uuid NOT NULL REFERENCES public.player(id),
  amount     int NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);
CREATE TRIGGER trg_buy_in_updated_at BEFORE UPDATE ON public.buy_in
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 索引：常用查询路径
CREATE INDEX idx_session_participant_session ON public.session_participant(session_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_buy_in_session_player ON public.buy_in(session_id, player_id) WHERE deleted_at IS NULL;

-- session_result 视图：净结果 = final_chips − Σ buy_in.amount
CREATE VIEW public.session_result AS
SELECT
  p.session_id,
  p.player_id,
  COALESCE(b.total_buyin, 0)               AS total_buyin,
  p.final_chips,
  p.final_chips - COALESCE(b.total_buyin, 0) AS chips
FROM public.session_participant p
LEFT JOIN (
  SELECT session_id, player_id, SUM(amount) AS total_buyin
  FROM public.buy_in
  WHERE deleted_at IS NULL
  GROUP BY session_id, player_id
) b ON b.session_id = p.session_id AND b.player_id = p.player_id
WHERE p.deleted_at IS NULL;
