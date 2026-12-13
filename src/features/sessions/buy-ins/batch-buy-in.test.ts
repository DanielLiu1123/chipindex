import { describe, expect, it } from 'vitest'
import { parseBatchBuyInCommand } from '@/features/sessions/contracts/schemas'

const command = {
  entries: [
    { id: '10000000-0000-4000-8000-000000000001', player_id: 'p1' },
    { id: '10000000-0000-4000-8000-000000000002', player_id: 'p2' },
  ],
  amount: 2000,
}
describe('batch buy-in validation', () => {
  it('accepts a multi-player request with stable record IDs', () => {
    expect(parseBatchBuyInCommand(command)).toEqual(command)
  })
  it('accepts the maximum stored amount and rejects batches above the shared player limit', () => {
    expect(parseBatchBuyInCommand({ ...command, amount: 2147483647 }).amount).toBe(2147483647)
    const entries = Array.from({ length: 101 }, (_, i) => ({
      id: `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`, player_id: `p${i}`,
    }))
    expect(() => parseBatchBuyInCommand({ entries, amount: 2000 })).toThrow('100 participants')
  })
  it('normalizes record UUIDs before checking for duplicates', () => {
    const id = 'abcdef00-0000-4000-8000-000000000001'
    expect(parseBatchBuyInCommand({ ...command, entries: [{ id: id.toUpperCase(), player_id: 'p1' }] }).entries[0].id).toBe(id)
    expect(() => parseBatchBuyInCommand({ ...command, entries: [{ id, player_id: 'p1' }, { id: id.toUpperCase(), player_id: 'p2' }] })).toThrow('Duplicate buy-in id')
  })
  it.each([
    { ...command, entries: [] },
    { ...command, entries: [command.entries[0], command.entries[0]] },
    { ...command, entries: [command.entries[0], { ...command.entries[1], player_id: 'p1' }] },
    { ...command, entries: [{ id: 'invalid', player_id: 'p1' }] },
    { ...command, amount: 0 }, { ...command, amount: 1.5 }, { ...command, amount: '2000' },
    { ...command, amount: 2147483648 },
  ])('rejects invalid batches before writing', value => {
    expect(() => parseBatchBuyInCommand(value)).toThrow()
  })
})
