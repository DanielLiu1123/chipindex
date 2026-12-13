import 'server-only'
import { cache } from 'react'
import { db } from '@/shared/db/connection'
import type { Group, GroupPlayer, Player } from '@/features/groups/domain/types'

export const getGroups = cache(async (): Promise<Group[]> => {
  const { data, error } = await db
    .from('group')
    .select('id, name, created_at, updated_at, deleted_at')
    .is('deleted_at', null)
    .order('name')
  if (error) throw error
  return data ?? []
})

export const getGroup = cache(async (groupId: string): Promise<Group | null> => {
  const { data, error } = await db
    .from('group')
    .select('id, name, created_at, updated_at, deleted_at')
    .eq('id', groupId)
    .is('deleted_at', null)
    .maybeSingle()
  if (error) throw error
  return data
})

// cache() dedupes the player fetch within a single request, so pages that
// need both the player list and a name map hit the table once.
export const getGroupPlayers = cache(async (groupId: string): Promise<Array<{ player: Player; group_player: GroupPlayer }>> => {
  const { data: groupPlayers, error } = await db
    .from('group_player')
    .select('id, group_id, player_id, created_at, updated_at, deleted_at')
    .eq('group_id', groupId)
    .is('deleted_at', null)
  if (error) throw error
  const rows = groupPlayers ?? []
  if (rows.length === 0) return []

  const { data: players, error: playerError } = await db
    .from('player')
    .select('id, name, created_at, updated_at, deleted_at')
    .in('id', rows.map(row => row.player_id))
    .is('deleted_at', null)
  if (playerError) throw playerError
  const playerById = new Map((players ?? []).map(player => [player.id, player]))
  return rows
    .flatMap(row => {
      const player = playerById.get(row.player_id)
      return player ? [{ player, group_player: row }] : []
    })
    .sort((a, b) => a.group_player.created_at.localeCompare(b.group_player.created_at)
      || a.player.id.localeCompare(b.player.id))
})

export const getPlayers = cache(async (groupId: string): Promise<Player[]> => {
  return (await getGroupPlayers(groupId)).map(row => row.player)
})

// Session pickers share group-local activity ordering. Imported sessions fall
// back to their recorded date; other player lists keep their existing order.
export async function getPlayersWithActivity(groupId: string, excludeSessionId?: string): Promise<Player[]> {
  const { data, error } = await db.rpc('chipindex_directory', { g: groupId, excluded: excludeSessionId ?? null })
  if (error) throw error
  return data ?? []
}

export async function getAllPlayers(): Promise<Player[]> {
  const { data, error } = await db
    .from('player')
    .select('id, name, created_at, updated_at, deleted_at')
    .is('deleted_at', null)
    .order('created_at')
    .order('id')
  if (error) throw error
  return data ?? []
}
