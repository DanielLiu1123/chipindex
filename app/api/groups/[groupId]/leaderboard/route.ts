import { withAuth } from '@/lib/http'
import { getLeaderboardHistory } from '@/lib/queries'

export const GET = withAuth(async (_req, { params }: { params: Promise<{ groupId: string }> }) => {
  const { groupId } = await params
  return Response.json(await getLeaderboardHistory(groupId), { headers: { 'Cache-Control': 'private, no-store' } })
})
