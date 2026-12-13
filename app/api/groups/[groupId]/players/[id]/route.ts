import { withAuth } from '@/features/auth/with-auth'
import { renamePlayer } from '@/features/groups/group-mutations'
import { parseNameCommand } from '@/features/groups/commands'
import { readCommand } from '@/shared/http/input'

export const PATCH = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const { name } = await readCommand(req, parseNameCommand)
  return Response.json(await renamePlayer(groupId, id, name))
})
