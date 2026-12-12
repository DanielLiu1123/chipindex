import { getOpenSnapshot } from '@/lib/queries'
import { withAuth } from '@/lib/http'
import { addBatchParticipants } from '@/lib/buy-in-mutations'
import { parseBatchBuyInCommand, readCommand } from '@/lib/commands'

export const POST = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const command = await readCommand(req, parseBatchBuyInCommand)
  const result = await addBatchParticipants(groupId, id, command)
  const snapshot = await getOpenSnapshot(groupId, id)
  return Response.json({ ...result, snapshot }, { status: 201 })
})
