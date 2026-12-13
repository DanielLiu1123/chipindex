export interface LeaderboardSessionRow {
  id: string
  date: string
  ended_at: string | null
  exchange_rate: number
  session_entries: Array<{ player_id: string; chips: number }>
}
