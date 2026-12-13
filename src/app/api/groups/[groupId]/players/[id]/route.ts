import { withAuth } from '@/features/auth/server/with-auth'
import { renamePlayer } from '@/features/groups/server/mutations'
import { parseNameCommand } from '@/features/groups/contracts/commands'
import { readCommand } from '@/shared/http/input'

export const PATCH = withAuth(async (req, { params }: { params: Promise<{ groupId: string; id: string }> }) => {
  const { groupId, id } = await params
  const { name } = await readCommand(req, parseNameCommand)
  return Response.json(await renamePlayer(groupId, id, name))
})
