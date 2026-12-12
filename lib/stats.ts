import { pogPlayerIds } from './session-rules'
import type { Player } from '@/lib/domain-types'
import type { LeaderboardSessionRow, PlayerDetail } from '@/lib/domain-types'
import { compareSettledSessionsOldestFirst } from './session-order'
import { netChips, toCny } from '@/lib/settlement'

export interface PlayerStats {
  player: Player
  total_chips: number
  total_yuan: number
  sessions_played: number
  wins: number
  win_rate: number
  pog_count: number
}

export interface LeaderboardActivityFilter {
  threshold: number
  visibleStats: PlayerStats[]
  hiddenCount: number
}

export function filterLowActivityPlayers(stats: PlayerStats[]): LeaderboardActivityFilter {
  const maxSessions = stats.reduce((max, stat) => Math.max(max, stat.sessions_played), 0)
  const threshold = Math.floor(maxSessions / 10)
  const visibleStats = stats.filter(stat => stat.sessions_played >= threshold)

  return {
    threshold,
    visibleStats,
    hiddenCount: stats.length - visibleStats.length,
  }
}

type PlayerTotals = Omit<PlayerStats, 'win_rate'>

// Apply identical rounding and tie breaks to SQL totals and calendar ranges.
export function rankPlayers(totals: PlayerTotals[]): PlayerStats[] {
  return totals.map(row => ({
    ...row,
    total_yuan: Math.round(row.total_yuan * 100) / 100,
    win_rate: row.sessions_played ? row.wins / row.sessions_played : 0,
  })).sort((a, b) => b.total_yuan - a.total_yuan || b.total_chips - a.total_chips
    || a.player.id.localeCompare(b.player.id))
}

// Home leaderboard: sorted by CNY → chips → player id
export function computeLeaderboardStats(players: Player[], sessions: LeaderboardSessionRow[]): PlayerStats[] {
  const sessionTop = new Map<string, string[]>()
  for (const s of sessions) sessionTop.set(s.id, pogPlayerIds(s.session_entries))

  const totals = players.map(player => {
    let total_chips = 0
    let total_yuan = 0
    let sessions_played = 0
    let wins = 0
    let pog_count = 0
    for (const s of sessions) {
      const entry = s.session_entries.find(e => e.player_id === player.id)
      if (!entry) continue
      sessions_played++
      total_chips += entry.chips
      if (entry.chips > 0) wins++
      total_yuan += entry.chips / s.exchange_rate
      if (sessionTop.get(s.id)?.includes(player.id)) pog_count++
    }
    return { player, total_chips, total_yuan, sessions_played, wins, pog_count }
  })
  return rankPlayers(totals)
}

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
