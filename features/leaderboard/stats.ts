import { pogPlayerIds } from '@/features/chips/session-rules'
import type { Player } from '@/features/groups/types'
import type { LeaderboardSessionRow } from './types'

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
