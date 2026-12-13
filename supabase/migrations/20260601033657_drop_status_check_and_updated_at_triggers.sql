-- 去掉 status 的 CHECK 约束（改由业务代码校验）
ALTER TABLE public.session DROP CONSTRAINT session_status_check;

-- 去掉所有 updated_at 触发器（改由业务代码手动传）
DROP TRIGGER trg_player_updated_at ON public.player;
DROP TRIGGER trg_session_updated_at ON public.session;
DROP TRIGGER trg_session_participant_updated_at ON public.session_participant;
DROP TRIGGER trg_buy_in_updated_at ON public.buy_in;

-- 去掉触发器函数
DROP FUNCTION public.set_updated_at();
