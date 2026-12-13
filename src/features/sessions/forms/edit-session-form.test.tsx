// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import EditSessionForm from './EditSessionForm'
import { ApiClientError } from '@/shared/http/request'
import { updateSession } from '@/features/sessions/api/client'
import type { Player } from '@/features/groups/domain/types'
import type { SessionForEdit } from '@/features/sessions/domain/types'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/features/sessions/api/client', async original => ({ ...(await original<typeof import('@/features/sessions/api/client')>()), updateSession: vi.fn() }))
afterEach(() => { cleanup(); vi.clearAllMocks() })
const players: Player[] = ['Alice', 'Bob'].map(id => ({ id, name: id, created_at: '', updated_at: '', deleted_at: null }))
const session: SessionForEdit = { date: '2026-11-07', exchange_rate: 40, description: null, status: 'SETTLED', ended_at: '2026-11-07T14:00:00Z', participants: [{ player_id: 'Alice', name: 'Alice', final_chips: 2000, buy_ins: [{ id: 'buy1', amount: 2000, created_at: '2026-11-07T12:00:00.123Z' }] }] }
const mount = () => render(<EditSessionForm groupId="g" sessionId="s" session={session} initialPlayers={players} />)

it('expands from the player row without toggling when editing final chips, and preserves original timestamps', async () => {
  mount()
  fireEvent.click(screen.getByText('Alice'))
  const toggle = screen.getByRole('button', { name: 'Buy-ins for Alice' })
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(screen.getByLabelText('final chips for Alice'))
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  expect(screen.getAllByLabelText('final chips for Alice')).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'SAVE CHANGES' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalled())
  expect(vi.mocked(updateSession).mock.calls[0][2].participants![0].buy_ins[0]).toEqual(session.participants![0].buy_ins[0])
})

it('adds players without chips and lets users record buy-ins after expanding', async () => {
  mount()
  fireEvent.click(screen.getByRole('button', { name: '+ PLAYER' }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).queryByRole('spinbutton')).toBeNull()
  fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Bob' }))
  fireEvent.click(within(dialog).getByRole('button', { name: /^ADD$/ }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect((screen.getByLabelText('final chips for Bob') as HTMLInputElement).value).toBe('')
  fireEvent.click(screen.getByText('Bob'))
  expect(screen.queryByLabelText('buy-in chips for Bob')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^ADD$/ }))
  fireEvent.change(screen.getByLabelText('buy-in chips for Bob'), { target: { value: '1000' } })
  fireEvent.change(screen.getByLabelText('final chips for Bob'), { target: { value: '1000' } })
  fireEvent.click(screen.getByRole('button', { name: 'SAVE CHANGES' }))
  await waitFor(() => expect(updateSession).toHaveBeenCalled())
  expect(vi.mocked(updateSession).mock.calls[0][2].participants![1]).toMatchObject({ player_id: 'Bob', final_chips: 1000, buy_ins: [{ amount: 1000 }] })
})

it('rejects invalid calendar dates before saving', () => {
  mount()
  fireEvent.click(screen.getByText('Alice'))
  fireEvent.change(screen.getByLabelText('buy-in time for Alice'), { target: { value: '2026-02-30 12:00:00' } })
  fireEvent.click(screen.getByRole('button', { name: 'SAVE CHANGES' }))
  expect(updateSession).not.toHaveBeenCalled()
  expect(screen.getByRole('alert').textContent).toContain('valid time')
})

it('opens the date/time picker from the icon and keeps both parts when editing', () => {
  mount()
  fireEvent.click(screen.getByText('Alice'))
  const input = screen.getByLabelText('buy-in time for Alice') as HTMLInputElement
  const originalTime = input.value.slice(11)
  fireEvent.click(screen.getByRole('button', { name: 'Choose buy-in time for Alice' }))
  fireEvent.click(screen.getByRole('button', { name: '2026-11-08' }))
  expect(input.value).toBe(`2026-11-08 ${originalTime}`)
  fireEvent.change(screen.getByLabelText('Time for buy-in time for Alice'), { target: { value: '21:15:32' } })
  expect(input.value).toBe('2026-11-08 21:15:32')
  fireEvent.click(screen.getByRole('button', { name: 'DONE' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps the surviving buy-in input mounted when an earlier entry is removed', () => {
  mount()
  fireEvent.click(screen.getByText('Alice'))
  fireEvent.click(screen.getByRole('button', { name: 'ADD' }))
  const survivingInput = screen.getAllByLabelText('buy-in time for Alice')[1]
  fireEvent.change(survivingInput, { target: { value: '2026-11-08 21:15:32' } })
  fireEvent.click(screen.getByRole('button', { name: 'remove buy-in 1 for Alice' }))
  expect(screen.getByLabelText('buy-in time for Alice')).toBe(survivingInput)
  expect((survivingInput as HTMLInputElement).value).toBe('2026-11-08 21:15:32')
})

it('retains the force-save command after a lost response until chip inputs change', async () => {
  const update = vi.mocked(updateSession)
  update.mockRejectedValueOnce(new ApiClientError(422, { code: 'unbalanced', diff: 1 }))
    .mockRejectedValueOnce(new Error('Response lost'))
    .mockRejectedValueOnce(new Error('Retry failed'))
  mount()
  const chips = screen.getByLabelText('final chips for Alice')
  fireEvent.change(chips, { target: { value: '2001' } })
  fireEvent.click(screen.getByText('SAVE CHANGES'))
  fireEvent.click(await screen.findByText('FORCE SAVE →'))
  await screen.findByText('Response lost')
  fireEvent.click(screen.getByText('FORCE SAVE →'))
  await screen.findByText('Retry failed')
  expect(update.mock.calls[2]).toEqual(update.mock.calls[1])
  expect(update.mock.calls[2][2]).toMatchObject({ force: true, request_id: expect.any(String) })
  fireEvent.change(chips, { target: { value: '2000' } })
  expect(screen.queryByText('FORCE SAVE →')).toBeNull()
})
