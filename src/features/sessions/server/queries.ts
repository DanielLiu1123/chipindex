import 'server-only'
import { sessionEventLog } from '@/features/sessions/history/event-log'
import { BUY_IN_UNIT, exchangeRate } from '@/features/chips/domain/rules'
import { db } from '@/shared/db/connection'
import { buyinSum, netChips } from '@/features/chips/domain/settlement'
import { DEFAULT_SESSION_PAGE_SIZE, MAX_SESSION_PAGE_SIZE } from '@/features/sessions/pagination/pagination'
import { groupByPlayer } from '@/features/sessions/domain/results'
import type {
  SessionStatus,
  SessionPageData,
  LiveSessionData,
  LiveSnapshot,
  SessionForEdit,
  EditParticipant,
  SessionDetail,
  SessionsPage,
  SessionRow,
} from '@/features/sessions/domain/types'
import { throwIfQueryError } from '@/shared/db/read'

async function countSessionsByStatus(groupId: string, status: SessionStatus): Promise<number> {
  const { count, error } = await db
    .from('session')
    .select('id', { count: 'exact', head: true })
    .eq('group_id', groupId)
    .is('deleted_at', null)
    .eq('status', status)
  throwIfQueryError(error)
  return count ?? 0
}

async function fetchSessionSlice(
  groupId: string,
  status: SessionStatus,
  from: number,
  limit: number,
): Promise<SessionRow[]> {
  if (limit <= 0) return []
  const { data, error } = await db.from('chipindex_session_list')
    .select('id, date, description, exchange_rate, status, player_count, winners')
    .eq('group_id', groupId)
    .eq('status', status)
    .gte('position', from + 1)
    .lte('position', from + limit)
    .order('position')
  throwIfQueryError(error)
  return (data ?? []).map(session => ({
    ...session,
    exchange_rate: exchangeRate(session.exchange_rate),
    status,
  }))
}

export async function getSessionsPage(groupId: string, requestedPage = 1, requestedPageSize = DEFAULT_SESSION_PAGE_SIZE): Promise<SessionsPage> {
  const pageSize = Number.isSafeInteger(requestedPageSize) && requestedPageSize > 0
    ? Math.min(requestedPageSize, MAX_SESSION_PAGE_SIZE)
    : DEFAULT_SESSION_PAGE_SIZE
  const validRequestedPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const [openCount, settledCount] = await Promise.all([
    countSessionsByStatus(groupId, 'OPEN'),
    countSessionsByStatus(groupId, 'SETTLED'),
  ])
  const total = openCount + settledCount
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(validRequestedPage, totalPages)
  const from = (page - 1) * pageSize
  const openLimit = Math.max(0, Math.min(pageSize, openCount - from))
  const settledFrom = Math.max(0, from - openCount)
  const settledLimit = Math.max(0, Math.min(pageSize - openLimit, settledCount - settledFrom))
  const [openRows, settledRows] = await Promise.all([
    fetchSessionSlice(groupId, 'OPEN', from, openLimit),
    fetchSessionSlice(groupId, 'SETTLED', settledFrom, settledLimit),
  ])

  return {
    sessions: [...openRows, ...settledRows],
    page,
    page_size: pageSize,
    total,
    total_pages: totalPages,
  }
}

// ── session detail ─────────────────────────────────────────────

function sessionStatus(value: string): SessionStatus {
  if (value === 'OPEN' || value === 'SETTLED') return value
  throw new Error(`Unknown session status: ${value}`)
}

type SessionAggregateSource = NonNullable<Awaited<ReturnType<typeof loadSessionAggregate>>>

async function loadSessionAggregate(groupId: string, id: string) {
  const { data, error } = await db.from('chipindex_versioned_snapshot')
    .select('id, created_at, date, description, exchange_rate, buy_in_unit, started_at, ended_at, status, revision, participants, buy_ins')
    .eq('group_id', groupId).eq('id', id).maybeSingle()
  throwIfQueryError(error)
  if (!data) return null
  const { participants, buy_ins, ...session } = data
  return {
    session: { ...session, exchange_rate: exchangeRate(session.exchange_rate), status: sessionStatus(session.status) },
    participants,
    buy_ins,
    names: new Map(participants.map(p => [p.player_id, p.name ?? p.player_id])),
  }
}

function sessionDetailFromAggregate(source: SessionAggregateSource): SessionDetail {
  const flowByPlayer = groupByPlayer(source.buy_ins)
  const session_entries = source.participants.map(participant => {
    const flow = flowByPlayer.get(participant.player_id) ?? []
    const total_buyin = buyinSum(flow)
    return {
      id: participant.id,
      player_id: participant.player_id,
      chips: netChips(participant.final_chips, total_buyin),
      final_chips: participant.final_chips,
      total_buyin,
      buy_ins: flow.map(buyIn => ({ id: buyIn.id, amount: buyIn.amount, created_at: buyIn.created_at })),
      settled_at: participant.settled_at,
      players: { name: source.names.get(participant.player_id) ?? participant.player_id },
    }
  }).sort((a, b) => b.chips - a.chips || a.player_id.localeCompare(b.player_id))
  const { buy_in_unit: _buyInUnit, ...session } = source.session
  return { ...session, session_entries }
}

// For loading the edit form: returns each player's buy-in flow + final chips (net is derived on the client)

export async function getSessionForEdit(groupId: string, id: string): Promise<SessionForEdit | null> {
  const source = await loadSessionAggregate(groupId, id)
  if (!source) return null
  const flowByPlayer = groupByPlayer(source.buy_ins)
  const participants: EditParticipant[] = source.participants.map(participant => ({
    player_id: participant.player_id,
    name: source.names.get(participant.player_id) ?? participant.player_id,
    final_chips: participant.final_chips,
    buy_ins: (flowByPlayer.get(participant.player_id) ?? []).map(buyIn => ({ id: buyIn.id, amount: buyIn.amount, created_at: buyIn.created_at })),
  }))
  const { id: _id, buy_in_unit: _buyInUnit, started_at: _startedAt, ...session } = source.session
  return { ...session, participants }
}

// ── live session (OPEN) ────────────────────────────────────────

function liveSessionFromAggregate(source: SessionAggregateSource): LiveSessionData {
  const flowByPlayer = groupByPlayer(source.buy_ins)
  const participants = [...source.participants].sort((a, b) =>
    a.created_at.localeCompare(b.created_at)
    || a.player_id.localeCompare(b.player_id))
  return {
    ...source.session,
    buy_in_unit: source.session.buy_in_unit ?? BUY_IN_UNIT,
    participants: participants.map(participant => {
      const buy_ins = flowByPlayer.get(participant.player_id) ?? []
      return {
        player_id: participant.player_id,
        name: source.names.get(participant.player_id) ?? participant.player_id,
        total_buyin: buyinSum(buy_ins),
        buy_ins,
        final_chips: participant.final_chips,
        settled_at: participant.settled_at,
      }
    }),
  }
}

function openSnapshot(source: SessionAggregateSource): LiveSnapshot {
  return { status: 'OPEN', events: sessionEventLog(source), session: liveSessionFromAggregate(source) }
}

export async function getSessionPageData(groupId: string, id: string): Promise<SessionPageData | null> {
  const source = await loadSessionAggregate(groupId, id)
  if (!source) return null
  return source.session.status === 'OPEN'
    ? openSnapshot(source)
    : { status: 'SETTLED', events: sessionEventLog(source), session: sessionDetailFromAggregate(source) }
}

export async function getOpenSnapshot(groupId: string, id: string): Promise<LiveSnapshot | null> {
  const source = await loadSessionAggregate(groupId, id)
  return source?.session.status === 'OPEN' ? openSnapshot(source) : null
}
