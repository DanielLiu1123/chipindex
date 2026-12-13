import { withAuth } from '@/features/auth/server/with-auth'
import { getLeaderboardData } from '@/features/leaderboard/server/queries'

export const GET = withAuth(async (_req, { params }: { params: Promise<{ groupId: string }> }) => {
  const { groupId } = await params
  return Response.json(await getLeaderboardData(groupId), { headers: { 'Cache-Control': 'private, no-store' } })
})
