import 'server-only'
import { DEFAULT_EXCHANGE_RATE, BUY_IN_UNIT } from '@/features/chips/domain/rules'
import { DomainError } from '@/shared/errors/domain-error'
import { synthFromNet } from '@/features/sessions/domain/synth'
import { requireUniquePlayerIds } from '@/features/sessions/domain/guards'
import { sessionCommand } from './command'
import type { UpdateSessionCommand, ImportEntry, SessionMetaCommand, StartingPlayer } from '@/features/sessions/contracts/commands'

function create(groupId: string, meta: SessionMetaCommand, status: 'OPEN' | 'SETTLED',
  opening: Array<{ player_id: string; amount: number; final_chips?: number }>) {
  if (!opening.length) throw new DomainError('invalid_input', 'At least one player required')
  requireUniquePlayerIds(opening.map(row => row.player_id))
  const { request_id, ...fields } = meta
  return sessionCommand(groupId, null, 'create', {
    ...fields, exchange_rate: meta.exchange_rate ?? DEFAULT_EXCHANGE_RATE, buy_in_unit: BUY_IN_UNIT, status, opening,
  }, { request_id })
}

export async function importSession(groupId: string, meta: SessionMetaCommand, entries: ImportEntry[]) {
  return create(groupId, meta, 'SETTLED', entries.map(entry =>
    ({ player_id: entry.player_id, ...synthFromNet(entry.chips) })))
}

export async function startSession(groupId: string, meta: SessionMetaCommand, players: StartingPlayer[]) {
  return create(groupId, meta, 'OPEN', players.map(({ player_id, initial_buyin }) => {
    if (!Number.isSafeInteger(initial_buyin) || initial_buyin <= 0)
      throw new DomainError('invalid_input', 'initial_buyin must be a positive integer')
    return { player_id, amount: initial_buyin }
  }))
}

export async function updateSession(groupId: string, id: string, command: UpdateSessionCommand) {
  const { request_id, expected_revision, ...body } = command
  if (body.participants) {
    requireUniquePlayerIds(body.participants.map(row => row.player_id))
    const ids = body.participants.flatMap(row =>
      row.buy_ins.flatMap(buy => buy.id === undefined ? [] : [buy.id.toLowerCase()]))
    if (new Set(ids).size !== ids.length) throw new DomainError('invalid_input', 'Duplicate buy-in id')
  }
  return sessionCommand(groupId, id, 'edit', body, { request_id, expected_revision })
}

export async function softDeleteSession(groupId: string, id: string) {
  await sessionCommand(groupId, id, 'delete', {})
}
