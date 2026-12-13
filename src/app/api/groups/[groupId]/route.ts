import { withAuth } from '@/features/auth/server/with-auth'
import { DomainError } from '@/shared/errors/domain-error'
import { getGroup } from '@/features/groups/server/queries'
import { renameGroup } from '@/features/groups/server/mutations'
import { parseNameCommand } from '@/features/groups/contracts/commands'
import { readCommand } from '@/shared/http/input'

type Ctx = { params: Promise<{ groupId: string }> }

export const GET = withAuth(async (_req, { params }: Ctx) => {
  const { groupId } = await params
  const group = await getGroup(groupId)
  if (!group) throw new DomainError('not_found', 'Group not found')
  return Response.json(group)
})

export const PATCH = withAuth(async (req, { params }: Ctx) => {
  const { groupId } = await params
  const { name } = await readCommand(req, parseNameCommand)
  return Response.json(await renameGroup(groupId, name))
})
