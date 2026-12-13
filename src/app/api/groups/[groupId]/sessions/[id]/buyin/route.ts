import { withAuth } from '@/features/auth/server/with-auth'
import { addBuyin } from '@/features/sessions/buy-ins/server/mutations'
import { parseBuyInCommand } from '@/features/sessions/contracts/schemas'
import { readCommand } from '@/shared/http/input'

export const POST = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const { player_id, amount } = await readCommand(req, parseBuyInCommand)
  return Response.json(await addBuyin(groupId, id, player_id, amount), { status: 201 })
})
