import { getOpenSnapshot } from '@/features/sessions/server/queries'
import { withAuth } from '@/features/auth/server/with-auth'
import { updateSession, softDeleteSession } from '@/features/sessions/server/mutations'
import { parseUpdateSessionCommand } from '@/features/sessions/contracts/schemas'
import { readCommand } from '@/shared/http/input'

type Ctx = { params: Promise<{ groupId: string; id: string }> }

export const GET = withAuth(async (_req, { params }: Ctx) => {
  const { groupId, id } = await params
  const snapshot = await getOpenSnapshot(groupId, id)
  return Response.json({ snapshot }, {
    headers: { 'Cache-Control': 'private, no-store' },
  })
})

export const PUT = withAuth(async (req, { params }: Ctx) => {
  const { groupId, id } = await params
  const command = await readCommand(req, parseUpdateSessionCommand)
  return Response.json(await updateSession(groupId, id, command))
})

export const DELETE = withAuth(async (_req, { params }: Ctx) => {
  const { groupId, id } = await params
  await softDeleteSession(groupId, id)
  return new Response(null, { status: 204 })
})
