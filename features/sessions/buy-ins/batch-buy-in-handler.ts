import { parseBatchBuyInCommand } from '@/features/sessions/commands'
import { readCommand } from '@/shared/http/input'
import type { BatchBuyInCommand } from '@/features/chips/contracts'
import type { BatchBuyInResponse } from '@/features/sessions/contracts'
import { withAuth } from '@/features/auth/with-auth'
import { getOpenSnapshot } from '@/features/sessions/queries'

type RecordBatch = (groupId: string, sessionId: string, command: BatchBuyInCommand) => Promise<{ count: number }>
type Context = { params: Promise<{ groupId: string; id: string }> }

export function batchBuyInHandler(record: RecordBatch) {
  return withAuth(async (req, { params }: Context) => {
    const { groupId, id } = await params
    const command = await readCommand(req, parseBatchBuyInCommand)
    const result = await record(groupId, id, command)
    // The write committed. A failed read should trigger a refresh, never a retry of the write.
    const snapshot = await getOpenSnapshot(groupId, id).catch(error => {
      console.error('Failed to load post-command session snapshot', error)
      return null
    })
    return Response.json({ ...result, snapshot } satisfies BatchBuyInResponse, { status: 201 })
  })
}
