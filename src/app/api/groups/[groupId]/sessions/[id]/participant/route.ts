import { withAuth } from '@/features/auth/server/with-auth'
import { addParticipant } from '@/features/sessions/buy-ins/server/mutations'
import { removeParticipant } from '@/features/sessions/live/server/mutations'
import { parsePlayerIdCommand } from '@/features/groups/contracts/commands'
import { readCommand } from '@/shared/http/input'

type Ctx = { params: Promise<{ groupId: string; id: string }> }

export const POST = withAuth(async (req, { params }: Ctx) => {
  const { groupId, id } = await params
  const { player_id } = await readCommand(req, parsePlayerIdCommand)
  return Response.json(await addParticipant(groupId, id, player_id), { status: 201 })
})

export const DELETE = withAuth(async (req, { params }: Ctx) => {
  const { groupId, id } = await params
  const { player_id } = await readCommand(req, parsePlayerIdCommand)
  await removeParticipant(groupId, id, player_id)
  return new Response(null, { status: 204 })
})
