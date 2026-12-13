import type { LeaderboardSessionRow } from './types'
import type { PlayerStats } from './stats'

export interface LeaderboardData {
  standings: PlayerStats[]
  sessions: LeaderboardSessionRow[]
}
