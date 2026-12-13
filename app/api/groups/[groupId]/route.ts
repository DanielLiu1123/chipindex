import { withAuth } from '@/features/auth/with-auth'
import { DomainError } from '@/shared/domain-error'
import { getGroup } from '@/features/groups/queries'
import { renameGroup } from '@/features/groups/group-mutations'
import { parseNameCommand } from '@/features/groups/commands'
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
