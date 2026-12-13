import type { Player } from '@/features/groups/domain/types'

export interface LeaderboardSessionRow {
  id: string
  date: string
  ended_at: string | null
  exchange_rate: number
  session_entries: Array<{ player_id: string; chips: number }>
}

export interface PlayerStats {
  player: Player
  total_chips: number
  total_yuan: number
  sessions_played: number
  wins: number
  win_rate: number
  pog_count: number
}

export interface LeaderboardData {
  standings: PlayerStats[]
  sessions: LeaderboardSessionRow[]
}
