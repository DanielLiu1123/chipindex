import 'server-only'
import { db } from '@/shared/db/connection'
import type { ViewRow } from '@/shared/db/database.types'
import { rankPlayers } from '@/features/leaderboard/domain/stats'
import type { LeaderboardData, PlayerStats } from '@/features/leaderboard/domain/types'
import { throwIfQueryError, fetchAllResultRows } from '@/shared/db/read'
import { exchangeRate } from '@/features/chips/domain/rules'

export async function getStandings(groupId: string): Promise<PlayerStats[]> {
  const rows = await fetchAllResultRows((from, to) => db.from('chipindex_standings')
    .select('id, name, created_at, updated_at, deleted_at, total_chips, total_yuan, sessions_played, wins, pog_count')
    .eq('group_id', groupId).order('created_at').order('id').range(from, to))
  return rankStandings(rows)
}

type StandingRow = ViewRow<'chipindex_history'>['standings'][number]

function rankStandings(rows: StandingRow[]) {
  return rankPlayers(rows.map(({ total_chips, total_yuan, sessions_played, wins, pog_count, ...player }) =>
    ({ player, total_chips, total_yuan, sessions_played, wins, pog_count })))
}

export async function getLeaderboardData(groupId: string): Promise<LeaderboardData> {
  const { data, error } = await db.from('chipindex_history')
    .select('standings, sessions').eq('group_id', groupId).maybeSingle()
  throwIfQueryError(error)
  return {
    standings: rankStandings(data?.standings ?? []),
    sessions: (data?.sessions ?? []).map(row => ({ ...row, exchange_rate: exchangeRate(row.exchange_rate) })),
  }
}
