import { DomainError } from './domain-error'
import { MAX_BATCH_PLAYERS, MAX_BUY_IN_AMOUNT } from './buy-in-policy'
import type {
  BatchBuyInCommand,
  BuyInCommand,
  CashOutParticipantCommand,
  CreateSessionCommand,
  EditedParticipant,
  FinalEntry,
  GroupPlayerCommand,
  NameCommand,
  PasswordCommand,
  SessionMetaCommand,
  SettleSessionCommand,
  UpdateSessionCommand,
} from './contracts'

type JsonObject = Record<string, unknown>

function invalid(message: string): never {
  throw new DomainError('invalid_input', message)
}

function object(value: unknown, field = 'body'): JsonObject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${field} must be an object`)
  return value as JsonObject
}

function string(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) invalid(`${field} must be a non-empty string`)
  return value
}

function number(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) invalid(`${field} must be a finite number`)
  return value
}

function integer(value: unknown, field: string, minimum?: number): number {
  const parsed = number(value, field)
  if (!Number.isInteger(parsed) || (minimum !== undefined && parsed < minimum)) {
    invalid(`${field} must be an integer${minimum !== undefined ? ` >= ${minimum}` : ''}`)
  }
  return parsed
}

function array(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) invalid(`${field} must be an array`)
  return value
}

function boolean(value: unknown, field: string, fallback = false): boolean {
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') invalid(`${field} must be a boolean`)
  return value
}

function date(value: unknown): string {
  const parsed = string(value, 'date')
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(parsed)
  if (!match) invalid('date must use YYYY-MM-DD')
  const [, year, month, day] = match
  const timestamp = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (timestamp.toISOString().slice(0, 10) !== parsed) invalid('date must be a valid calendar date')
  return parsed
}

function description(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') invalid('description must be a string or null')
  return value
}

function optionalTimestamp(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) invalid(`${field} must be an ISO timestamp`)
  return value
}

function exchangeRate(value: unknown): number {
  const rate = number(value, 'exchange_rate')
  if (rate <= 0) invalid('exchange_rate must be greater than 0')
  return rate
}

function requestId(body: JsonObject) {
  if (body.request_id === undefined) return {}
  const id = string(body.request_id, 'request_id')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    invalid('request_id must be a UUID v4')
  return { request_id: id }
}

function version(body: JsonObject) {
  return {
    ...requestId(body),
    ...(body.expected_revision === undefined ? {} : {
      expected_revision: integer(body.expected_revision, 'expected_revision', 0),
    }),
  }
}

function sessionMeta(body: JsonObject): SessionMetaCommand {
  return {
    date: date(body.date),
    exchange_rate: exchangeRate(body.exchange_rate),
    description: description(body.description),
  }
}

export async function readCommand<T>(request: Request, parse: (value: unknown) => T): Promise<T> {
  let value: unknown
  try {
    value = await request.json()
  } catch {
    invalid('Invalid JSON body')
  }
  return parse(value)
}

export function parseNameCommand(value: unknown): NameCommand {
  const body = object(value)
  return { name: string(body.name, 'name') }
}

export function parsePasswordCommand(value: unknown): PasswordCommand {
  const body = object(value)
  return { password: string(body.password, 'password') }
}

export function parseGroupPlayerCommand(value: unknown): GroupPlayerCommand {
  const body = object(value)
  return { player_id: string(body.player_id, 'player_id') }
}

export function parseCreateSessionCommand(value: unknown): CreateSessionCommand {
  const body = object(value)
  const meta = { ...sessionMeta(body), ...requestId(body) }
  if (body.status === 'OPEN') {
    return {
      ...meta,
      status: 'OPEN',
      players: array(body.players, 'players').map((value, index) => {
        const player = object(value, `players[${index}]`)
        return {
          player_id: string(player.player_id, `players[${index}].player_id`),
          initial_buyin: integer(player.initial_buyin, `players[${index}].initial_buyin`, 1),
        }
      }),
    }
  }
  if (body.status === 'SETTLED') {
    return {
      ...meta,
      status: 'SETTLED',
      entries: array(body.entries, 'entries').map((value, index) => {
        const entry = object(value, `entries[${index}]`)
        return {
          player_id: string(entry.player_id, `entries[${index}].player_id`),
          chips: integer(entry.chips, `entries[${index}].chips`),
        }
      }),
    }
  }
  invalid('status must be OPEN or SETTLED')
}

function parseEditedParticipant(value: unknown, index: number): EditedParticipant {
  const participant = object(value, `participants[${index}]`)
  return {
    player_id: string(participant.player_id, `participants[${index}].player_id`),
    final_chips: integer(participant.final_chips, `participants[${index}].final_chips`, 0),
    buy_ins: array(participant.buy_ins, `participants[${index}].buy_ins`).map((value, buyInIndex) => {
      const buyIn = object(value, `participants[${index}].buy_ins[${buyInIndex}]`)
      const createdAt = optionalTimestamp(buyIn.created_at, `participants[${index}].buy_ins[${buyInIndex}].created_at`)
      return {
        ...(buyIn.id === undefined ? {} : { id: string(buyIn.id, `participants[${index}].buy_ins[${buyInIndex}].id`) }),
        amount: integer(buyIn.amount, `participants[${index}].buy_ins[${buyInIndex}].amount`, 1),
        ...(createdAt === undefined ? {} : { created_at: createdAt }),
      }
    }),
  }
}

export function parseUpdateSessionCommand(value: unknown): UpdateSessionCommand {
  const body = object(value)
  return {
    exchange_rate: exchangeRate(body.exchange_rate),
    ...(body.date === undefined ? {} : { date: date(body.date) }),
    ...(body.description === undefined ? {} : { description: description(body.description) }),
    ...(body.participants === undefined ? {} : {
      participants: array(body.participants, 'participants').map(parseEditedParticipant),
    }),
    ...version(body),
    force: boolean(body.force, 'force'),
  }
}

export function parseBuyInCommand(value: unknown): BuyInCommand {
  const body = object(value)
  return {
    player_id: string(body.player_id, 'player_id'),
    amount: integer(body.amount, 'amount', 1),
  }
}

export function parseBatchBuyInCommand(value: unknown): BatchBuyInCommand {
  const body = object(value)
  const entries = array(body.entries, 'entries').map((value, index) => {
    const entry = object(value, `entries[${index}]`)
    const id = string(entry.id, `entries[${index}].id`)
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) invalid('id must be a UUID v4')
    return { id: id.toLowerCase(), player_id: string(entry.player_id, `entries[${index}].player_id`) }
  })
  if (entries.length === 0 || entries.length > MAX_BATCH_PLAYERS) invalid(`Select between 1 and ${MAX_BATCH_PLAYERS} participants`)
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) invalid('Duplicate buy-in id')
  if (new Set(entries.map(entry => entry.player_id)).size !== entries.length) invalid('Duplicate player_id')
  const amount = integer(body.amount, 'amount', 1)
  if (!Number.isSafeInteger(amount * entries.length) || amount > MAX_BUY_IN_AMOUNT) invalid('amount is too large')
  return { entries, amount }
}

export function parseCashOutParticipantCommand(value: unknown): CashOutParticipantCommand {
  const body = object(value)
  return {
    player_id: string(body.player_id, 'player_id'),
    final_chips: integer(body.final_chips, 'final_chips', 0),
  }
}

function parseFinalEntry(value: unknown, index: number): FinalEntry {
  const final = object(value, `finals[${index}]`)
  return {
    player_id: string(final.player_id, `finals[${index}].player_id`),
    final_chips: integer(final.final_chips, `finals[${index}].final_chips`, 0),
  }
}

export function parseSettleSessionCommand(value: unknown): SettleSessionCommand {
  const body = object(value)
  return {
    finals: array(body.finals, 'finals').map(parseFinalEntry),
    ...version(body),
    force: boolean(body.force, 'force'),
  }
}
