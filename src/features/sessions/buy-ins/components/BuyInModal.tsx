'use client'

import PlayerSelectionModal from '@/features/groups/directory/components/PlayerSelectionModal'
import { addBatchBuyIn, addBatchSessionParticipants } from '@/features/sessions/api/client'
import type { LiveSnapshot } from '@/features/sessions/domain/types'
import type { BatchBuyInCommand } from '@/features/chips/contracts/buy-in'
import type { SelectablePlayer } from '@/features/groups/directory/selection'

interface Props {
  open: boolean
  groupId: string
  sessionId: string
  participants: SelectablePlayer[]
  unit: number
  mode?: 'buy-in' | 'join'
  onCreatePlayer?: (name: string) => Promise<SelectablePlayer>
  onClose: () => void
  onSaved: (command: BatchBuyInCommand, snapshot: LiveSnapshot | null) => void
}

// Session persistence is an adapter to the shared picker, not a group/draft mode.
export default function BuyInModal({ groupId, sessionId, unit, mode = 'buy-in', onSaved, ...picker }: Props) {
  const record = mode === 'join' ? addBatchSessionParticipants : addBatchBuyIn
  async function save(command: BatchBuyInCommand) {
    const result = await record(groupId, sessionId, command)
    onSaved(command, result?.snapshot ?? null)
  }
  return <PlayerSelectionModal {...picker} picker={mode === 'join' ? 'available' : 'session'}
    action={{ kind: 'buy-in', unit, record: save }} />
}
