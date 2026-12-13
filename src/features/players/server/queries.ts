import 'server-only'
import { db } from '@/shared/db/connection'
import type { PlayerDetail, PlayerHistoryEntry } from '@/features/players/domain/types'
import { throwIfQueryError, fetchAllResultRows } from '@/shared/db/read'
import { exchangeRate } from '@/features/chips/domain/rules'

export async function getPlayerDetail(groupId: string, id: string): Promise<PlayerDetail | null> {
  // Rank before filtering by player so ties include opponents, without
  // transferring anyone else's buy-ins or constructing a session ID list.
  const [player, membership, results] = await Promise.all([
    db.from('player').select('id, name').eq('id', id).is('deleted_at', null).maybeSingle(),
    db.from('group_player').select('*').eq('group_id', groupId).eq('player_id', id).is('deleted_at', null).maybeSingle(),
    fetchAllResultRows((from, to) => db.from('chipindex_player_results')
      .select('session_id, date, description, exchange_rate, ended_at, chips, final_chips, total_buyin, buy_in_count, is_pog')
      .eq('group_id', groupId).eq('player_id', id)
      .order('session_id').range(from, to)),
  ])
  throwIfQueryError(player.error)
  throwIfQueryError(membership.error)
  if (!player.data || (!membership.data && !results.length)) return null
  const entries: PlayerHistoryEntry[] = results.map(({ date, description, exchange_rate, ended_at, is_pog, ...entry }) => ({
    ...entry,
    sessions: { id: entry.session_id, date, description, exchange_rate: exchangeRate(exchange_rate), ended_at, is_pog },
  }))
  return { ...player.data, group_player: membership.data, entries }
}
