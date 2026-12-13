import 'server-only'
import { sessionCommand } from '@/features/sessions/server/command'
import type { SettleSessionCommand } from '@/features/sessions/contracts/commands'
import { requireUniquePlayerIds } from '@/features/sessions/domain/guards'

export async function removeParticipant(groupId: string, id: string, player_id: string) {
  await sessionCommand(groupId, id, 'remove', { player_id })
}

export function cashOutParticipant(groupId: string, id: string, player_id: string, final_chips: number) {
  return sessionCommand(groupId, id, 'cash', { player_id, final_chips })
}

export async function undoParticipantCashOut(groupId: string, id: string, player_id: string) {
  await sessionCommand(groupId, id, 'undo', { player_id })
}

export async function revokeBuyin(groupId: string, id: string, buyinId: string) {
  await sessionCommand(groupId, id, 'revoke', { id: buyinId })
}

export async function settleSession(groupId: string, id: string, command: SettleSessionCommand) {
  const { request_id, expected_revision, finals, force } = command
  requireUniquePlayerIds(finals.map(entry => entry.player_id))
  return sessionCommand(groupId, id, 'settle',
    { finals, force }, { request_id, expected_revision })
}
