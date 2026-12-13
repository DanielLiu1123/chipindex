import { DomainError } from '@/shared/errors/domain-error'

export function requireUniquePlayerIds(playerIds: string[]): void {
  if (new Set(playerIds).size !== playerIds.length) throw new DomainError('invalid_input', 'Duplicate player_id')
}
