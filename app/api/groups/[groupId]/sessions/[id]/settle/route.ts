import { withAuth } from '@/features/auth/with-auth'
import { settleSession } from '@/features/sessions/live/live-session-mutations'
import { parseSettleSessionCommand } from '@/features/sessions/commands'
import { readCommand } from '@/shared/http/input'

export const POST = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const command = await readCommand(req, parseSettleSessionCommand)
  return Response.json(await settleSession(groupId, id, command))
})
