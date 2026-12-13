import type { BatchBuyInCommand } from '@/features/chips/contracts/buy-in'
import type {
  BatchBuyInResponse,
  CashOutParticipantCommand,
  ImportSessionCommand,
  SettleSessionCommand,
  StartSessionCommand,
  UpdateSessionCommand,
} from '@/features/sessions/contracts/commands'
import type { PlayerIdCommand } from '@/features/groups/contracts/commands'
import type { LiveSnapshot } from '@/features/sessions/domain/types'
import { request } from '@/shared/http/request'

export const importSession = (groupId: string, command: ImportSessionCommand) =>
  request<{ id: string }>('POST', `/api/groups/${groupId}/sessions`, command)

export const startSession = (groupId: string, command: StartSessionCommand) =>
  request<{ id: string }>('POST', `/api/groups/${groupId}/sessions`, command)

export const updateSession = (groupId: string, sessionId: string, command: UpdateSessionCommand) =>
  request<{ id: string; diff?: number }>('PUT', `/api/groups/${groupId}/sessions/${sessionId}`, command)

export const deleteSession = (groupId: string, sessionId: string) =>
  request<void>('DELETE', `/api/groups/${groupId}/sessions/${sessionId}`)

export const addBatchBuyIn = (groupId: string, sessionId: string, command: BatchBuyInCommand) =>
  request<BatchBuyInResponse>('POST', `/api/groups/${groupId}/sessions/${sessionId}/buyin/batch`, command)

export const addBatchSessionParticipants = (groupId: string, sessionId: string, command: BatchBuyInCommand) =>
  request<BatchBuyInResponse>('POST', `/api/groups/${groupId}/sessions/${sessionId}/participant/batch`, command)

export const readLiveSnapshot = (groupId: string, sessionId: string) =>
  request<{ snapshot: LiveSnapshot | null }>('GET', `/api/groups/${groupId}/sessions/${sessionId}`)

export const revokeBuyIn = (groupId: string, sessionId: string, buyInId: string) =>
  request<void>('DELETE', `/api/groups/${groupId}/sessions/${sessionId}/buyin/${buyInId}`)

export const removeSessionParticipant = (groupId: string, sessionId: string, playerId: string) =>
  request<void>('DELETE', `/api/groups/${groupId}/sessions/${sessionId}/participant`, { player_id: playerId } satisfies PlayerIdCommand)

export const cashOutSessionParticipant = (groupId: string, sessionId: string, command: CashOutParticipantCommand) =>
  request('POST', `/api/groups/${groupId}/sessions/${sessionId}/participant/cashout`, command)

export const undoSessionParticipantCashOut = (groupId: string, sessionId: string, playerId: string) =>
  request<void>('DELETE', `/api/groups/${groupId}/sessions/${sessionId}/participant/cashout`, { player_id: playerId } satisfies PlayerIdCommand)

export const settleSession = (groupId: string, sessionId: string, command: SettleSessionCommand) =>
  request<{ id: string; diff: number }>('POST', `/api/groups/${groupId}/sessions/${sessionId}/settle`, command)
