import { withAuth } from '@/features/auth/with-auth'
import { addBuyin } from '@/features/sessions/buy-ins/buy-in-mutations'
import { parseBuyInCommand } from '@/features/sessions/commands'
import { readCommand } from '@/shared/http/input'

export const POST = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const { player_id, amount } = await readCommand(req, parseBuyInCommand)
  return Response.json(await addBuyin(groupId, id, player_id, amount), { status: 201 })
})
