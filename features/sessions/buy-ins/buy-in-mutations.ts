import type { BatchBuyInCommand } from '@/features/chips/contracts'
import { sessionCommand } from '@/features/sessions/session-command'

export function addBatchBuyin(groupId: string, id: string, command: BatchBuyInCommand) {
  return sessionCommand(groupId, id, 'buy', command)
}

export function addBatchParticipants(groupId: string, id: string, command: BatchBuyInCommand) {
  return sessionCommand(groupId, id, 'join', command)
}

export function addParticipant(groupId: string, id: string, player_id: string) {
  return sessionCommand(groupId, id, 'add', { player_id })
}

export function addBuyin(groupId: string, id: string, player_id: string, amount: number) {
  return sessionCommand(groupId, id, 'single', { player_id, amount })
}
