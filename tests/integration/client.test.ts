import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  updateSession,
  addBatchBuyIn,
  addBatchSessionParticipants,
  cashOutSessionParticipant,
  startSession,
  undoSessionParticipantCashOut,
} from '@/features/sessions/api/client'
import { createPlayerInGroup } from '@/features/groups/api/client'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('batch player commands', () => {
  it.each([
    [addBatchBuyIn, 'buyin'],
    [addBatchSessionParticipants, 'participant'],
  ] as const)('preserves stable record IDs and amounts at the %s adapter', async (record, path) => {
    const command = { entries: [{ id: '10000000-0000-4000-8000-000000000001', player_id: 'p1' }], amount: 3500 }
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, json: async () => ({ count: 1 }) })
    vi.stubGlobal('fetch', fetchMock)
    await expect(record('g1', 's1', command)).resolves.toEqual({ count: 1 })
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(`/api/groups/g1/sessions/s1/${path}/batch`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
    })
  })
})

describe('startSession', () => {
  it('owns the method, path, request and response contract', async () => {
    const payload = { id: 's1' }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: () => Promise.resolve(payload),
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(startSession('g1', {
      status: 'OPEN',
      date: '2026-08-14',
      exchange_rate: 40,
      description: null,
      players: [{ player_id: 'p1', initial_buyin: 2000 }],
    })).resolves.toEqual(payload)
    expect(fetchMock).toHaveBeenCalledWith('/api/groups/g1/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'OPEN',
        date: '2026-08-14',
        exchange_rate: 40,
        description: null,
        players: [{ player_id: 'p1', initial_buyin: 2000 }],
      }),
    })
  })
})

describe('createPlayerInGroup', () => {
  it('preserves the composite player and group_player response contract', async () => {
    const payload = {
      player: { id: 'p1', name: 'Alice', created_at: '2026-08-14T00:00:00Z' },
      group_player: {
        id: 'gp1',
        group_id: 'g1',
        player_id: 'p1',
        created_at: '2026-08-14T00:00:00Z',
        updated_at: '2026-08-14T00:00:00Z',
        deleted_at: null,
      },
    }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: () => Promise.resolve(payload),
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(createPlayerInGroup('g1', 'Alice')).resolves.toEqual(payload)
    expect(fetchMock).toHaveBeenCalledWith('/api/groups/g1/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alice' }),
    })
  })
})

describe('participant cash out', () => {
  it('owns the cash-out and undo route contracts', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ player_id: 'p1' }) })
      .mockResolvedValueOnce({ ok: true, status: 204, json: () => Promise.resolve({}) })
    vi.stubGlobal('fetch', fetchMock)

    await cashOutSessionParticipant('g1', 's1', { player_id: 'p1', final_chips: 5600 })
    await undoSessionParticipantCashOut('g1', 's1', 'p1')

    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/groups/g1/sessions/s1/participant/cashout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_id: 'p1', final_chips: 5600 }),
    })
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/groups/g1/sessions/s1/participant/cashout', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ player_id: 'p1' }),
    })
  })
})

describe('client failure policy', () => {
  it('masks unexpected server internals', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'secret table and constraint' }) }))
    await expect(startSession('g1', {} as never)).rejects.toMatchObject({ status: 500, message: 'Something went wrong. Please try again.' })
  })
  it('retains expected domain details and reports network failures consistently', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 422, json: async () => ({ error: 'unbalanced', code: 'unbalanced', diff: 100 }) }))
    await expect(startSession('g1', {} as never)).rejects.toMatchObject({ status: 422, message: 'unbalanced', payload: { diff: 100 } })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(startSession('g1', {} as never)).rejects.toMatchObject({ status: 0, message: 'Unable to connect. Please try again.' })
  })
  it('rejects malformed successful responses rather than returning an empty object', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => { throw new SyntaxError('HTML response') } }))
    await expect(startSession('g1', {} as never)).rejects.toMatchObject({ status: 502 })
  })
})

it('uses the existing edit API for rate-only changes', async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: 's1' }) })
  vi.stubGlobal('fetch', fetchMock)
  await updateSession('g1', 's1', { exchange_rate: 20.5 })
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/api/groups/g1/sessions/s1', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exchange_rate: 20.5 }),
  })
})
