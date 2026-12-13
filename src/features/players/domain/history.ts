import type { PlayerDetail } from './types'
import { compareSettledSessionsOldestFirst } from '@/features/sessions/domain/order'
import { netChips, toCny } from '@/features/chips/domain/settlement'

export interface CandlePoint {
  open: number
  high: number
  low: number
  close: number
}

// Player detail: cumulative curve in the reverse of the settled session list order.
export interface HistoryPoint {
  date: string
  session_id: string
  chips: number
  cumulative: number
  cny: number
  cumulative_cny: number
  description: string | null
  buy_in_count: number
  total_buyin: number
  final_chips: number | null
  chips_candle: CandlePoint
  cny_candle: CandlePoint
}

export interface PlayerHistory {
  history: HistoryPoint[]
  totalCny: number
  totalChips: number
  wins: number
  pogCount: number
}

function createCandle(open: number, net: number, buyIn: number): CandlePoint {
  const close = open + net
  return {
    open,
    high: Math.max(open, close),
    low: open - buyIn,
    close,
  }
}

export function computePlayerHistory(detail: PlayerDetail): PlayerHistory {
  const sorted = [...detail.entries].sort((a, b) => compareSettledSessionsOldestFirst(a.sessions, b.sessions))

  let cumulative = 0
  let cumulativeCny = 0
  let wins = 0
  let pogCount = 0
  const history: HistoryPoint[] = sorted.map(e => {
    const effectiveNet = netChips(e.final_chips, e.total_buyin)
    const chipsCandle = createCandle(cumulative, effectiveNet, e.total_buyin)
    const cny = toCny(effectiveNet, e.sessions.exchange_rate)
    const buyInCny = toCny(e.total_buyin, e.sessions.exchange_rate)
    const cnyCandle = createCandle(cumulativeCny, cny, buyInCny)
    cumulative = chipsCandle.close
    cumulativeCny = cnyCandle.close
    if (effectiveNet > 0) wins++
    if (e.sessions.is_pog) pogCount++

    return {
      date: e.sessions.date,
      session_id: e.session_id,
      chips: effectiveNet,
      cumulative,
      cny,
      cumulative_cny: cumulativeCny,
      description: e.sessions.description,
      buy_in_count: e.buy_in_count,
      total_buyin: e.total_buyin,
      final_chips: e.final_chips,
      chips_candle: chipsCandle,
      cny_candle: cnyCandle,
    }
  })

  return {
    history,
    totalCny: history.length > 0 ? history[history.length - 1].cumulative_cny : 0,
    totalChips: history.length > 0 ? history[history.length - 1].cumulative : 0,
    wins,
    pogCount,
  }
}
