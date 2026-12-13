import { orderPlayersByRecentParticipation } from './player-activity'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const dbMocks = vi.hoisted(() => ({
  from: vi.fn(),
  chains: [] as Array<{
    table: string
    select: ReturnType<typeof vi.fn>
    is: ReturnType<typeof vi.fn>
    eq: ReturnType<typeof vi.fn>
    lte: ReturnType<typeof vi.fn>
    gte: ReturnType<typeof vi.fn>
    neq: ReturnType<typeof vi.fn>
    in: ReturnType<typeof vi.fn>
    order: ReturnType<typeof vi.fn>
    range: ReturnType<typeof vi.fn>
    single: ReturnType<typeof vi.fn>
    maybeSingle: ReturnType<typeof vi.fn>
  }>,
}))

vi.mock('./db', () => ({
  db: { from: dbMocks.from },
}))

import {
  getAllPlayers,
  getGroupPlayers,
  getPlayersWithActivity,
  getStandings,
  getLeaderboardData,
  getPlayerDetail,
  getSessionForEdit,
  getSessionPageData,
  getOpenSnapshot,
  getSessionsPage,
} from './queries'

type QueryResponse = { data: unknown; error?: unknown; count?: number | null }
type QueryChain = (typeof dbMocks.chains)[number]
type QueryResponder = QueryResponse | ((query: QueryChain) => QueryResponse)

function mockQueryResponses(responses: Record<string, QueryResponder[]>) {
  dbMocks.from.mockImplementation((table: string) => {
    const responder = responses[table]?.shift()
    if (!responder) throw new Error(`No mock response configured for ${table}`)

    const chain = {
      table,
      select: vi.fn(),
      is: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
      gte: vi.fn(),
      neq: vi.fn(),
      in: vi.fn(),
      order: vi.fn(),
      range: vi.fn(),
      single: vi.fn(),
      maybeSingle: vi.fn(),
      then: (
        onFulfilled: (value: QueryResponse) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) => Promise.resolve(
        typeof responder === 'function' ? responder(chain) : responder,
      ).then(onFulfilled, onRejected),
    }
    chain.select.mockReturnValue(chain)
    chain.is.mockReturnValue(chain)
    chain.eq.mockReturnValue(chain)
    chain.lte.mockReturnValue(chain)
    chain.gte.mockReturnValue(chain)
    chain.neq.mockReturnValue(chain)
    chain.in.mockReturnValue(chain)
    chain.order.mockReturnValue(chain)
    chain.range.mockReturnValue(chain)
    chain.single.mockReturnValue(chain)
    chain.maybeSingle.mockReturnValue(chain)
    dbMocks.chains.push(chain)
    return chain
  })
}

beforeEach(() => {
  dbMocks.from.mockReset()
  dbMocks.chains.length = 0
})

describe('live-session player activity ordering', () => {
  it('excludes the open session from the directory reused after removal', async () => {
    mockQueryResponses({ group_player: [{ data: [] }], session_participant: [{ data: [] }] })
    await getPlayersWithActivity('g1', 'live')
    const history = dbMocks.chains.find(chain => chain.table === 'session_participant')
    expect(history?.neq).toHaveBeenCalledExactlyOnceWith('session_id', 'live')
  })

  it('puts new group members first and uses the latest participation across all history pages', async () => {
    const ids = ['old', 'active', 'new-old', 'imported', 'new-recent']
    mockQueryResponses({
      group_player: [{ data: ids.map((player_id, index) => ({ player_id, created_at: `2026-08-0${index + 1}T00:00:00Z` })) }],
      player: [{ data: ids.map(id => ({ id, name: id })) }],
      session_participant: [
        { data: Array.from({ length: 1000 }, () => ({ player_id: 'active', session: { date: '2026-08-01', started_at: null } })) },
        { data: [
          { player_id: 'old', session: { date: '2026-09-01', started_at: null } },
          { player_id: 'active', session: { date: '2026-09-05', started_at: '2026-09-05T12:00:00Z' } },
          { player_id: 'imported', session: { date: '2026-09-04', started_at: null } },
        ] },
      ],
    })
    expect(orderPlayersByRecentParticipation(await getPlayersWithActivity('g1')).map(player => player.id))
      .toEqual(['new-recent', 'new-old', 'active', 'imported', 'old'])
    const historyQueries = dbMocks.chains.filter(chain => chain.table === 'session_participant')
    expect(historyQueries).toHaveLength(2)
    historyQueries.forEach(query => {
      expect(query.neq).not.toHaveBeenCalled()
      expect(query.eq).toHaveBeenCalledWith('session.group_id', 'g1')
      expect(query.is).toHaveBeenCalledWith('session.deleted_at', null)
      expect(query.is).toHaveBeenCalledWith('deleted_at', null)
    })
    expect(historyQueries[1].range).toHaveBeenCalledWith(1000, 1999)
  })
})

describe('query failures', () => {
  it('does not disguise a sessions query failure as an empty list', async () => {
    const error = new Error('database unavailable')
    mockQueryResponses({ session: [{ data: null, error }, { data: null, count: 0 }] })

    await expect(getSessionsPage('g1')).rejects.toBe(error)
  })
})

describe('getSessionsPage', () => {
  it('does not request an OPEN range beyond the available rows', async () => {
    const rangeError = {
      code: 'PGRST103',
      message: 'Requested range not satisfiable',
    }
    mockQueryResponses({
      session: [
        query => query.range.mock.calls.length > 0
          ? { data: null, count: null, error: rangeError }
          : { data: null, count: 0 },
        { data: null, count: 15 },
      ],
      chipindex_session_list: [
        {
          data: [{
            winners: [{ player_id: 'alice', name: 'Alice' }], player_count: 1,
            id: 's11',
            date: '2026-08-01',
            description: null,
            exchange_rate: 40,
            status: 'SETTLED',
            started_at: null,
          }],
        },
      ],
    })

    await expect(getSessionsPage('g1', 2)).resolves.toMatchObject({
      page: 2,
      total: 15,
      sessions: [{ id: 's11' }],
    })
  })

  it('paginates settled sessions after pinned open sessions', async () => {
    mockQueryResponses({
      session: [
        { data: null, count: 2 },
        { data: null, count: 25 },
      ],
      chipindex_session_list: [
        {
          data: [{
            winners: [{ player_id: 'alice', name: 'Alice' }], player_count: 1,
            id: 's11',
            date: '2026-08-01',
            description: null,
            exchange_rate: 40,
            status: 'SETTLED',
            started_at: null,
          }],
        },
      ],
    })

    const result = await getSessionsPage('g1', 2)

    const [openCountQuery, settledCountQuery, settledQuery] = dbMocks.chains
    expect(openCountQuery.eq).toHaveBeenCalledWith('status', 'OPEN')
    expect(openCountQuery.range).not.toHaveBeenCalled()
    expect(settledCountQuery.eq).toHaveBeenCalledWith('status', 'SETTLED')
    expect(settledCountQuery.range).not.toHaveBeenCalled()
    expect(settledQuery.gte).toHaveBeenCalledWith('position', 9)
    expect(settledQuery.lte).toHaveBeenCalledWith('position', 18)
    expect(settledQuery.order).toHaveBeenCalledWith('position')
    expect(result).toMatchObject({
      page: 2,
      page_size: 10,
      total: 27,
      total_pages: 3,
      sessions: [{ id: 's11', winners: [{ name: 'Alice', player_id: 'alice' }] }],
    })
  })

  it('passes through all tied winners without loading individual buy-ins', async () => {
    const winners = [{ name: 'Z', player_id: 'player-a' }, { name: 'A', player_id: 'player-b' }]
    mockQueryResponses({
      session: [{ data: null, count: 0 }, { data: null, count: 1 }],
      chipindex_session_list: [{ data: [{ id: 's1', winners, player_count: 2 }] }],
    })
    expect((await getSessionsPage('g1')).sessions[0].winners).toEqual(winners)
    expect(dbMocks.chains).toHaveLength(3)
  })
})

describe('player ordering', () => {
  it('orders group players by group join time, then player id', async () => {
    mockQueryResponses({
      group_player: [{ data: [
        { id: 'membership-a', group_id: 'g1', player_id: 'player-b', created_at: '2026-08-02', updated_at: '2026-08-02', deleted_at: null },
        { id: 'membership-z', group_id: 'g1', player_id: 'player-a', created_at: '2026-08-02', updated_at: '2026-08-02', deleted_at: null },
        { id: 'membership-old', group_id: 'g1', player_id: 'old-player', created_at: '2026-08-01', updated_at: '2026-08-01', deleted_at: null },
      ] }],
      player: [{ data: [
        { id: 'player-b', name: 'A', created_at: '2026-01-01', updated_at: '2026-01-01', deleted_at: null },
        { id: 'player-a', name: 'Z', created_at: '2026-01-03', updated_at: '2026-01-03', deleted_at: null },
        { id: 'old-player', name: 'Old', created_at: '2026-01-04', updated_at: '2026-01-04', deleted_at: null },
      ] }],
    })

    const rows = await getGroupPlayers('g1')

    expect(rows.map(row => row.player.id)).toEqual(['old-player', 'player-a', 'player-b'])
  })

  it('requests all players by creation time, then player id', async () => {
    mockQueryResponses({ player: [{ data: [] }] })

    await getAllPlayers()

    expect(dbMocks.chains[0].order.mock.calls).toEqual([
      ['created_at'],
      ['id'],
    ])
  })
})

describe('leaderboard reads', () => {
  it('loads totals without history and handles players with zero games', async () => {
    mockQueryResponses({ chipindex_standings: [{ data: [
      { id: 'alice', total_yuan: 1.2551, sessions_played: 4, wins: 1 },
      { id: 'new', total_yuan: 0, sessions_played: 0, wins: 0 },
    ] }] })
    expect(await getStandings('g1')).toMatchObject([
      { player: { id: 'alice' }, total_yuan: 1.26, win_rate: 0.25 },
      { player: { id: 'new' }, win_rate: 0 },
    ])
    expect(dbMocks.chains).toHaveLength(1)
    expect(dbMocks.chains[0].eq).toHaveBeenCalledWith('group_id', 'g1')
  })

  it('loads totals and more than one page of history from a single snapshot', async () => {
    const sessions = Array.from({ length: 1001 }, (_, id) => ({ id, exchange_rate: null, session_entries: [] }))
    const standings = [{ id: 'alice', total_chips: 40, total_yuan: 1, sessions_played: 2, wins: 1, pog_count: 1 }]
    mockQueryResponses({ chipindex_history: [{ data: { standings, sessions } }] })
    const data = await getLeaderboardData('g1')
    expect(data.sessions).toHaveLength(1001)
    expect(data.sessions[0].exchange_rate).toBe(40)
    expect(data.standings[0]).toMatchObject({ player: { id: 'alice' }, win_rate: 0.5 })
    expect(dbMocks.chains).toHaveLength(1)
    expect(dbMocks.chains[0].eq).toHaveBeenCalledWith('group_id', 'g1')
  })
})

describe('getSessionPageData', () => {
  it('falls back to a route refresh after a committed write if the session has settled', async () => {
    mockQueryResponses({ chipindex_snapshot: [{ data: {
      id: 's1', status: 'SETTLED', participants: [], buy_ins: [],
    } }] })
    expect(await getOpenSnapshot('g1', 's1')).toBeNull()
    expect(dbMocks.chains[0].eq.mock.calls).toEqual([['group_id', 'g1'], ['id', 's1']])
  })

  it('includes buy-ins beyond the first database page in the event log', async () => {
    const start = '2026-11-25T12:00:00Z'
    const buys = Array.from({ length: 1001 }, (_, i) => ({
      id: String(i), player_id: 'alice', amount: 2000, created_at: '2026-11-25T13:00:00Z',
    }))
    mockQueryResponses({ chipindex_snapshot: [{ data: {
      id: 's1', started_at: start, ended_at: null, status: 'OPEN',
      participants: [{ player_id: 'alice', name: 'Alice', created_at: start, settled_at: null, final_chips: null }],
      buy_ins: buys,
    } }] })
    const page = await getSessionPageData('g1', 's1')
    expect(page?.events).toHaveLength(1002)
    expect(page?.events).toContainEqual({ id: '1000', player: { id: 'alice', name: 'Alice' }, time: buys[1000].created_at, text: 'Alice bought in for 2,000 chips.' })
    expect(dbMocks.chains).toHaveLength(1)
  })

  it('exposes frozen final chips and participant settlement time for an open session', async () => {
    mockQueryResponses({ chipindex_snapshot: [{ data: {
      id: 's1', date: '2026-08-19', description: null, exchange_rate: 40, buy_in_unit: 2000, started_at: null, status: 'OPEN',
      participants: [{ id: 'part-1', player_id: 'alice', final_chips: 5600, settled_at: '2026-08-19T14:36:00Z', created_at: '2026-08-19T12:00:00Z' }],
      buy_ins: [{ id: 'buy-1', player_id: 'alice', amount: 4000, created_at: '2026-08-19T12:00:00Z' }],
    } }] })

    const result = await getSessionPageData('g1', 's1')

    expect(result).toMatchObject({
      status: 'OPEN',
      session: {
        participants: [{
          player_id: 'alice',
          final_chips: 5600,
          settled_at: '2026-08-19T14:36:00Z',
        }],
      },
    })
  })

  it('orders live participants by session join time, then player id', async () => {
    mockQueryResponses({ chipindex_snapshot: [{ data: {
      id: 's1', date: '2026-08-19', description: null, exchange_rate: 40, buy_in_unit: 2000, started_at: null, status: 'OPEN',
      participants: [
        { id: 'part-new', player_id: 'new-player', final_chips: null, settled_at: null, created_at: '2026-08-03T00:00:00Z' },
        { id: 'part-b', player_id: 'same-time-b', final_chips: null, settled_at: null, created_at: '2026-08-02T00:00:00Z' },
        { id: 'part-old', player_id: 'old-player', final_chips: null, settled_at: null, created_at: '2026-08-01T00:00:00Z' },
        { id: 'part-a', player_id: 'same-time-a', final_chips: null, settled_at: null, created_at: '2026-08-02T00:00:00Z' },
      ],
      buy_ins: [],
    } }] })

    const result = await getSessionPageData('g1', 's1')

    expect(result?.status).toBe('OPEN')
    if (result?.status !== 'OPEN') throw new Error('Expected an open session')
    expect(result.session.participants.map(participant => participant.player_id)).toEqual([
      'old-player',
      'same-time-a',
      'same-time-b',
      'new-player',
    ])
  })

  it('loads a settled session once and only fetches names for its participants', async () => {
    mockQueryResponses({ chipindex_snapshot: [{ data: {
      id: 's1', date: '2026-08-08', description: null, exchange_rate: 40, buy_in_unit: 2000, started_at: '2026-08-08T09:00:00Z', ended_at: '2026-08-08T10:00:00Z', status: 'SETTLED',
      participants: [{ id: 'part-1', player_id: 'alice', name: 'Alice', final_chips: 6000, settled_at: '2026-08-08T09:45:00Z' }],
      buy_ins: [{ id: 'buy-1', player_id: 'alice', amount: 2000, created_at: '2026-08-08T06:59:27Z' }],
    } }] })

    const result = await getSessionPageData('g1', 's1')

    expect(dbMocks.chains).toHaveLength(1)
    expect(result).toMatchObject({
      status: 'SETTLED',
      session: {
        id: 's1',
        started_at: '2026-08-08T09:00:00Z',
        ended_at: '2026-08-08T10:00:00Z',
        session_entries: [{
          player_id: 'alice',
          settled_at: '2026-08-08T09:45:00Z',
          players: { name: 'Alice' },
        }],
      },
    })
  })

  it('orders settled participants by net descending, then player id', async () => {
    mockQueryResponses({ chipindex_snapshot: [{ data: {
      id: 's1', date: '2026-08-08', description: null, exchange_rate: 40, buy_in_unit: 2000, started_at: null, status: 'SETTLED',
      participants: [
        { id: 'part-low', player_id: 'low-player', final_chips: 1000, settled_at: '2026-08-08T10:00:00Z' },
        { id: 'part-b', player_id: 'same-net-b', final_chips: 4000, settled_at: '2026-08-08T10:00:00Z' },
        { id: 'part-high', player_id: 'high-player', final_chips: 6000, settled_at: '2026-08-08T10:00:00Z' },
        { id: 'part-a', player_id: 'same-net-a', final_chips: 3000, settled_at: '2026-08-08T10:00:00Z' },
      ],
      buy_ins: [
        { id: 'buy-low', player_id: 'low-player', amount: 2000, created_at: '2026-08-08T09:00:00Z' },
        { id: 'buy-b', player_id: 'same-net-b', amount: 2000, created_at: '2026-08-08T09:00:00Z' },
        { id: 'buy-high', player_id: 'high-player', amount: 2000, created_at: '2026-08-08T09:00:00Z' },
        { id: 'buy-a', player_id: 'same-net-a', amount: 1000, created_at: '2026-08-08T09:00:00Z' },
      ],
    } }] })

    const result = await getSessionPageData('g1', 's1')

    expect(result?.status).toBe('SETTLED')
    if (result?.status !== 'SETTLED') throw new Error('Expected a settled session')
    expect(result.session.session_entries.map(entry => entry.player_id)).toEqual([
      'high-player',
      'same-net-a',
      'same-net-b',
      'low-player',
    ])
  })
})

describe('getSessionForEdit', () => {
  it('returns editable buy-in and session end times without leaking settlement metadata', async () => {
    mockQueryResponses({ chipindex_snapshot: [{ data: {
      id: 's1', date: '2026-08-08', description: null, exchange_rate: 40, buy_in_unit: 2000,
      started_at: '2026-08-08T09:00:00Z', ended_at: '2026-08-08T10:00:00Z', status: 'SETTLED',
      participants: [{
        id: 'part-1', player_id: 'alice', final_chips: 3500,
        settled_at: '2026-08-08T09:45:00Z', created_at: '2026-08-08T09:01:00Z',
      }],
      buy_ins: [{ id: 'buy-1', player_id: 'alice', amount: 2000, created_at: '2026-08-08T09:01:00Z' }],
    } }] })

    await expect(getSessionForEdit('g1', 's1')).resolves.toMatchObject({
      ended_at: '2026-08-08T10:00:00Z',
      participants: [{
        player_id: 'alice',
        buy_ins: [{ created_at: '2026-08-08T09:01:00Z' }],
      }],
    })
  })
})

describe('getPlayerDetail', () => {
  it('loads only this player’s aggregated results in parallel with identity and membership', async () => {
    mockQueryResponses({
      player: [{ data: { id: 'alice', name: 'Alice' } }],
      group_player: [{ data: null }],
      chipindex_player_results: [{ data: [{
        session_id: 's1', final_chips: 3501, chips: 2500, total_buyin: 1001, buy_in_count: 1001,
        date: '2026-01-10', description: 'first game', exchange_rate: 40,
        ended_at: '2026-01-10T14:00:00Z', is_pog: true,
      }] }],
    })
    const detail = await getPlayerDetail('g1', 'alice')
    expect(dbMocks.chains).toHaveLength(3)
    expect(dbMocks.chains[2].eq.mock.calls).toEqual([['group_id', 'g1'], ['player_id', 'alice']])
    expect(detail?.entries[0]).toMatchObject({
      chips: 2500, total_buyin: 1001, buy_in_count: 1001,
      sessions: { id: 's1', is_pog: true, ended_at: '2026-01-10T14:00:00Z' },
    })
  })
})
