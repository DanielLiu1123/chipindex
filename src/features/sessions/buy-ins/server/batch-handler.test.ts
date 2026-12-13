import { afterEach, expect, it, vi } from 'vitest'
import { batchBuyInHandler } from './batch-handler'
import { DomainError } from '@/shared/errors/domain-error'
import { getOpenSnapshot } from '@/features/sessions/server/queries'

vi.mock('@/features/auth/server/auth', () => ({ isAuthenticated: async () => true }))
vi.mock('@/features/sessions/server/queries', () => ({ getOpenSnapshot: vi.fn() }))

function submit(record: Parameters<typeof batchBuyInHandler>[0]) {
  const request = new Request('https://example.com/batch', {
    method: 'POST',
    body: JSON.stringify({ entries: [{ id: crypto.randomUUID(), player_id: 'a' }], amount: 100 }),
  })
  return batchBuyInHandler(record)(request, { params: Promise.resolve({ groupId: 'g', id: 's' }) })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

it('preserves a successful write when the snapshot read fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(getOpenSnapshot).mockRejectedValueOnce(new Error('offline'))
  const record = vi.fn(async () => ({ count: 1 }))
  const response = await submit(record)
  expect(response.status).toBe(201)
  expect(await response.json()).toEqual({ count: 1, snapshot: null })
  expect(record).toHaveBeenCalledOnce()
  expect(getOpenSnapshot).toHaveBeenCalledExactlyOnceWith('g', 's')
})

it('returns the original write failure without loading a snapshot', async () => {
  const response = await submit(async () => { throw new DomainError('conflict', 'settled') })
  expect(response.status).toBe(409)
  expect(getOpenSnapshot).not.toHaveBeenCalled()
})
