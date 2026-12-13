import { db } from './db'
import { DomainError } from './domain-error'

export const now = () => new Date().toISOString()

export function ensure(error: { message: string } | null): void {
  if (error) throw new Error('Database operation failed', { cause: error })
}

export async function requireGroup(groupId: string): Promise<void> {
  const { data, error } = await db.from('group').select('id').eq('id', groupId).is('deleted_at', null).maybeSingle()
  ensure(error)
  if (!data) throw new DomainError('not_found', 'Group not found')
}

export async function requirePlayer(playerId: string): Promise<void> {
  const { data, error } = await db.from('player').select('id').eq('id', playerId).is('deleted_at', null).maybeSingle()
  ensure(error)
  if (!data) throw new DomainError('not_found', 'Player not found')
}

export function requireUniquePlayerIds(playerIds: string[]): void {
  if (new Set(playerIds).size !== playerIds.length) throw new DomainError('invalid_input', 'Duplicate player_id')
}
