import { withAuth } from '@/lib/http'
import { settleSession } from '@/lib/live-session-mutations'
import { parseSettleSessionCommand, readCommand } from '@/lib/commands'

export const POST = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const command = await readCommand(req, parseSettleSessionCommand)
  return Response.json(await settleSession(groupId, id, command))
})
