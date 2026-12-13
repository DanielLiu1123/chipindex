import 'server-only'
import { db } from '@/shared/db/connection'
import type { BatchBuyInCommand } from '@/features/chips/contracts/buy-in'
import type {
  BuyInCommand,
  CashOutParticipantCommand,
  SessionMetaCommand,
  SettleSessionCommand,
  UpdateSessionCommand,
  VersionedCommand,
} from '@/features/sessions/contracts/commands'
import type { PlayerIdCommand } from '@/features/groups/contracts/commands'
import type { Database, Json, Tables } from '@/shared/db/database.types'
import { DomainError, type DomainErrorCode } from '@/shared/errors/domain-error'

type Opening = Omit<SessionMetaCommand, 'request_id'> & {
  status: 'OPEN' | 'SETTLED'
  buy_in_unit: number
  opening: Array<{ player_id: string; amount: number; final_chips?: number }>
}

// The RPC transports JSON. Keep the SQL operation, body and result paired here.
type Commands = {
  create: [Opening, Tables<'session'>]
  edit: [Omit<UpdateSessionCommand, keyof VersionedCommand>, { id: string; diff?: number }]
  settle: [Omit<SettleSessionCommand, keyof VersionedCommand>, { id: string; diff: number }]
  delete: [Record<string, never>, void]
  buy: [BatchBuyInCommand, { count: number }]
  join: [BatchBuyInCommand, { count: number }]
  single: [BuyInCommand, Tables<'buy_in'>]
  add: [PlayerIdCommand, Tables<'session_participant'>]
  remove: [PlayerIdCommand, void]
  undo: [PlayerIdCommand, void]
  revoke: [{ id: string }, void]
  cash: [CashOutParticipantCommand, CashOutParticipantCommand & { settled_at: string }]
}

const errors: Record<string, DomainErrorCode> = {
  CI400: 'invalid_input', CI404: 'not_found', CI409: 'conflict',
  CI403: 'rule_violation', CI422: 'unbalanced',
}

export async function sessionCommand<K extends keyof Commands>(
  groupId: string, sessionId: string | null, op: K, payload: Commands[K][0],
  options: VersionedCommand = {},
): Promise<Commands[K][1]> {
  const args: Database['public']['Functions']['chipindex_command']['Args'] = {
    g: groupId, s: sessionId, op, body: payload as Json,
    request_id_in: options.request_id ?? null,
    expected_revision: options.expected_revision ?? null,
  }
  const { data, error } = await db.rpc('chipindex_command', args)
  if (error) {
    const code = errors[error.code]
    if (code) throw new DomainError(code, error.message, code === 'unbalanced' ? JSON.parse(error.details) : undefined)
    if (error.code === '23505') throw new DomainError('conflict', 'Conflicting record. Refresh and try again.')
    if (['22P02', '22003', '23514', '22008'].includes(error.code))
      throw new DomainError('invalid_input', 'Invalid identifier, date or chip amount')
    throw new Error('Database operation failed', { cause: error })
  }
  return data as Commands[K][1]
}
