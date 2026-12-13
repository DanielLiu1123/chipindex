import { withAuth } from '@/features/auth/server/with-auth'
import { createGroupPlayer, deleteGroupPlayer } from '@/features/groups/server/mutations'
import { parsePlayerIdCommand } from '@/features/groups/contracts/commands'
import { readCommand } from '@/shared/http/input'

type Ctx = { params: Promise<{ groupId: string }> }

export const POST = withAuth(async (req, { params }: Ctx) => {
  const { groupId } = await params
  const { player_id } = await readCommand(req, parsePlayerIdCommand)
  return Response.json(await createGroupPlayer(groupId, player_id), { status: 201 })
})

export const DELETE = withAuth(async (req, { params }: Ctx) => {
  const { groupId } = await params
  const { player_id } = await readCommand(req, parsePlayerIdCommand)
  return Response.json(await deleteGroupPlayer(groupId, player_id))
})
