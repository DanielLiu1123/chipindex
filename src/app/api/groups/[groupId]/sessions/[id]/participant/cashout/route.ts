import { parseCashOutParticipantCommand } from '@/features/sessions/contracts/schemas'
import { parsePlayerIdCommand } from '@/features/groups/contracts/commands'
import { readCommand } from '@/shared/http/input'
import { withAuth } from '@/features/auth/server/with-auth'
import { cashOutParticipant, undoParticipantCashOut } from '@/features/sessions/live/server/mutations'

type Ctx = { params: Promise<{ groupId: string; id: string }> }

export const POST = withAuth(async (req, { params }: Ctx) => {
  const { groupId, id } = await params
  const { player_id, final_chips } = await readCommand(req, parseCashOutParticipantCommand)
  return Response.json(await cashOutParticipant(groupId, id, player_id, final_chips))
})

export const DELETE = withAuth(async (req, { params }: Ctx) => {
  const { groupId, id } = await params
  const { player_id } = await readCommand(req, parsePlayerIdCommand)
  await undoParticipantCashOut(groupId, id, player_id)
  return new Response(null, { status: 204 })
})
