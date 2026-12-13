import { db } from './db'
import type { Json } from './database.types'
import { DomainError, type DomainErrorCode } from './domain-error'

type Operation = 'create' | 'edit' | 'delete' | 'buy' | 'join' | 'single' | 'add'
  | 'remove' | 'cash' | 'undo' | 'revoke' | 'settle'

const errors: Record<string, DomainErrorCode> = {
  CI400: 'invalid_input', CI404: 'not_found', CI409: 'conflict',
  CI403: 'rule_violation', CI422: 'unbalanced',
}

export async function sessionCommand<T = unknown>(
  groupId: string, sessionId: string | null, op: Operation, payload: object,
  options: { request_id?: string; expected_revision?: number } = {},
): Promise<T> {
  const { data, error } = await db.rpc('chipindex_command', {
    g: groupId, s: sessionId, op, body: payload as Json,
    request_id_in: options.request_id ?? null,
    expected_revision: options.expected_revision ?? null,
  })
  if (error) {
    const code = errors[error.code]
    if (code) throw new DomainError(code, error.message, code === 'unbalanced' ? JSON.parse(error.details) : undefined)
    if (error.code === '23505') throw new DomainError('conflict', 'Conflicting record. Refresh and try again.')
    if (['22P02', '22003', '23514', '22008'].includes(error.code))
      throw new DomainError('invalid_input', 'Invalid identifier, date or chip amount')
    throw new Error('Database operation failed', { cause: error })
  }
  return data as T
}
