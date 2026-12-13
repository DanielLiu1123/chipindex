import { withAuth } from '@/features/auth/server/with-auth'
import { DomainError } from '@/shared/errors/domain-error'
import { getGroup, getPlayers } from '@/features/groups/server/queries'
import { createPlayer } from '@/features/groups/server/mutations'
import { parseNameCommand } from '@/features/groups/contracts/commands'
import { readCommand } from '@/shared/http/input'

type Ctx = { params: Promise<{ groupId: string }> }

export const GET = withAuth(async (_req, { params }: Ctx) => {
  const { groupId } = await params
  if (!await getGroup(groupId)) throw new DomainError('not_found', 'Group not found')
  return Response.json(await getPlayers(groupId))
})

export const POST = withAuth(async (req, { params }: Ctx) => {
  const { groupId } = await params
  const { name } = await readCommand(req, parseNameCommand)
  return Response.json(await createPlayer(name, groupId), { status: 201 })
})
