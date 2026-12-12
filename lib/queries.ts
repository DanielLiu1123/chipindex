import { sessionEventLog } from './session-event-log'
import { DEFAULT_EXCHANGE_RATE, BUY_IN_UNIT } from './session-rules'
import { cache } from 'react'
import { db } from './db'
import { buyinSum, netChips } from './settlement'
import { MAX_SESSION_PAGE_SIZE } from './session-pagination'
import { groupByPlayer } from './session-results'
import { rankPlayers, type PlayerStats } from './stats'
import type { LeaderboardData } from './contracts'
import type {
  Group, GroupPlayer, Player, SessionStatus, SessionPageData, PlayerDetail,
  PlayerHistoryEntry, LiveSessionData, LiveSnapshot, SessionForEdit, EditParticipant,
  SessionDetail, SessionsPage, SessionRow, LeaderboardSessionRow,
} from './domain-types'

const RESULT_PAGE_SIZE = 1000

function throwIfQueryError(error: unknown): void {
  if (error) throw error
}

function exchangeRate(value: number | null): number {
  return value ?? DEFAULT_EXCHANGE_RATE
}

async function fetchAllResultRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error?: unknown }>,
): Promise<T[]> {
  const rows: T[] = []

  while (true) {
    const from = rows.length
    const { data, error } = await fetchPage(from, from + RESULT_PAGE_SIZE - 1)
    if (error) throw error

    const page = data ?? []
    rows.push(...page)
    if (page.length < RESULT_PAGE_SIZE) return rows
  }
}

// cache() dedupes the player fetch within a single request, so pages that
// need both the player list and a name map hit the table once.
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
  const [members, history] = await Promise.all([
    getGroupPlayers(groupId),
    fetchAllResultRows<{ player_id: string; session: { date: string; started_at: string | null } }>((from, to) => {
      const query = db.from('session_participant')
        .select('player_id, session!inner(date, started_at)')
        .eq('session.group_id', groupId)
        .is('session.deleted_at', null)
        .is('deleted_at', null)
      // The live picker reuses this directory after a participant is removed.
      if (excludeSessionId) query.neq('session_id', excludeSessionId)
      return query.order('id', { ascending: true }).range(from, to)
    }),
  ])
  const activity = new Map<string, { latest_started_at: string | null; latest_import_date: string | null }>()
  for (const row of history) {
    const current = activity.get(row.player_id) ?? { latest_started_at: null, latest_import_date: null }
    if (row.session.started_at) {
      if (!current.latest_started_at || Date.parse(row.session.started_at) > Date.parse(current.latest_started_at)) current.latest_started_at = row.session.started_at
    } else if (!current.latest_import_date || row.session.date > current.latest_import_date) current.latest_import_date = row.session.date
    activity.set(row.player_id, current)
  }
  // Return facts, not a server-timezone-dependent ordering. The directory sorts
  // mixed instants and imported calendar dates after browser hydration.
  return members.map(row => ({ ...row.player, recent_activity: {
    ...(activity.get(row.player.id) ?? { latest_started_at: null, latest_import_date: null }),
    joined_at: row.group_player.created_at,
  } }))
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

export async function getStandings(groupId: string): Promise<PlayerStats[]> {
  const rows = await fetchAllResultRows((from, to) => db.from('chipindex_standings')
    .select('id, name, created_at, updated_at, deleted_at, total_chips, total_yuan, sessions_played, wins, pog_count')
    .eq('group_id', groupId).order('created_at').order('id').range(from, to))
  return rankPlayers(rows.map(({ total_chips, total_yuan, sessions_played, wins, pog_count, ...player }) =>
    ({ player, total_chips, total_yuan, sessions_played, wins, pog_count })))
}

export async function getLeaderboardData(groupId: string): Promise<LeaderboardData> {
  const [standings, sessions] = await Promise.all([getStandings(groupId), getLeaderboardHistory(groupId)])
  return { standings, sessions }
}

export async function getLeaderboardHistory(groupId: string): Promise<LeaderboardSessionRow[]> {
  const rows = await fetchAllResultRows((from, to) => db.from('chipindex_sessions')
    .select('id, date, exchange_rate, ended_at, session_entries')
    .eq('group_id', groupId).eq('status', 'SETTLED')
    .order('date').order('id').range(from, to))
  return rows.map(row => ({ ...row, exchange_rate: exchangeRate(row.exchange_rate) }))
}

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
  const query = db
    .from('chipindex_sessions')
    .select('id, date, description, exchange_rate, status, player_count, winners')
    .eq('group_id', groupId)
    .eq('status', status)

  const orderedQuery = status === 'OPEN'
    ? query.order('started_at', { ascending: false }).order('id', { ascending: false })
    : query
      .order('date', { ascending: false })
      .order('ended_at', { ascending: false, nullsFirst: false })
      .order('id', { ascending: false })
  const { data, error } = await orderedQuery.range(from, from + limit - 1)
  throwIfQueryError(error)
  return (data ?? []).map(session => ({
    ...session,
    exchange_rate: exchangeRate(session.exchange_rate),
    status,
  }))
}

export async function getSessionsPage(groupId: string, requestedPage = 1, requestedPageSize = 10): Promise<SessionsPage> {
  const pageSize = Number.isSafeInteger(requestedPageSize) && requestedPageSize > 0
    ? Math.min(requestedPageSize, MAX_SESSION_PAGE_SIZE)
    : 10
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
  const { data, error } = await db.from('chipindex_snapshot')
    .select('id, created_at, date, description, exchange_rate, buy_in_unit, started_at, ended_at, status, participants, buy_ins')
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

export async function getPlayerDetail(groupId: string, id: string): Promise<PlayerDetail | null> {
  // Rank before filtering by player so ties include opponents, without
  // transferring anyone else's buy-ins or constructing a session ID list.
  const [player, membership, results] = await Promise.all([
    db.from('player').select('id, name').eq('id', id).is('deleted_at', null).maybeSingle(),
    db.from('group_player').select('*').eq('group_id', groupId).eq('player_id', id).is('deleted_at', null).maybeSingle(),
    fetchAllResultRows((from, to) => db.from('chipindex_results')
      .select('session_id, date, description, exchange_rate, ended_at, chips, final_chips, total_buyin, buy_in_count, is_pog')
      .eq('group_id', groupId).eq('status', 'SETTLED').eq('player_id', id)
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
