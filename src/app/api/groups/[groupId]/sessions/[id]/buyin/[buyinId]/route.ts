import { withAuth } from '@/features/auth/server/with-auth'
import { revokeBuyin } from '@/features/sessions/live/server/mutations'

export const DELETE = withAuth(async (_req, { params }: { params: Promise<{ groupId: string; id: string; buyinId: string }> }) => {
  const { groupId, id, buyinId } = await params
  await revokeBuyin(groupId, id, buyinId)
  return new Response(null, { status: 204 })
})
