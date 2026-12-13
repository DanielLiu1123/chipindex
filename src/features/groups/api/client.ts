import type { PlayerIdCommand, NameCommand } from '@/features/groups/contracts/commands'
import type { Group, GroupPlayer, Player } from '@/features/groups/domain/types'
import { request } from '@/shared/http/request'

// Keep the create-player wire shape at one seam. Callers that only need the
// player id no longer need to know that the route also returns group_player.
export function createPlayerInGroup(groupId: string, name: string): Promise<{
  player: Player
  group_player: GroupPlayer
}> {
  return request('POST', `/api/groups/${groupId}/players`, { name } satisfies NameCommand)
}

export const listGroups = () => request<Group[]>('GET', '/api/groups')

export const createGroup = (name: string) =>
  request<Group>('POST', '/api/groups', { name } satisfies NameCommand)

export const renameGroup = (groupId: string, name: string) =>
  request<Group>('PATCH', `/api/groups/${groupId}`, { name } satisfies NameCommand)

export const listPlayers = (groupId: string) =>
  request<Player[]>('GET', `/api/groups/${groupId}/players`)

export const renamePlayer = (groupId: string, playerId: string, name: string) =>
  request<Player>('PATCH', `/api/groups/${groupId}/players/${playerId}`, { name } satisfies NameCommand)

export const addGroupPlayer = (groupId: string, playerId: string) =>
  request<GroupPlayer>('POST', `/api/groups/${groupId}/group-players`, { player_id: playerId } satisfies PlayerIdCommand)

export const deleteGroupPlayer = (groupId: string, playerId: string) =>
  request<GroupPlayer>('DELETE', `/api/groups/${groupId}/group-players`, { player_id: playerId } satisfies PlayerIdCommand)
