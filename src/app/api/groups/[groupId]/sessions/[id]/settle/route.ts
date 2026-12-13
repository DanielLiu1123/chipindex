import { withAuth } from '@/features/auth/server/with-auth'
import { settleSession } from '@/features/sessions/live/server/mutations'
import { parseSettleSessionCommand } from '@/features/sessions/contracts/schemas'
import { readCommand } from '@/shared/http/input'

export const POST = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const command = await readCommand(req, parseSettleSessionCommand)
  return Response.json(await settleSession(groupId, id, command))
})
