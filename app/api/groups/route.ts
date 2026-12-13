import { withAuth } from '@/features/auth/with-auth'
import { getGroups } from '@/features/groups/queries'
import { createGroup } from '@/features/groups/group-mutations'
import { parseNameCommand } from '@/features/groups/commands'
import { readCommand } from '@/shared/http/input'

export const GET = withAuth(async () => Response.json(await getGroups()))

export const POST = withAuth(async req => {
  const { name } = await readCommand(req, parseNameCommand)
  return Response.json(await createGroup(name), { status: 201 })
})
