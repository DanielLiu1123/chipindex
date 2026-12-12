import { notFound } from 'next/navigation'
import { getGroup, getLeaderboardHistory, getStandings } from '@/lib/queries'
import LeaderboardView from '@/components/LeaderboardView'

export default async function GroupLeaderboardPage({ params, searchParams }: {
  params: Promise<{ groupId: string }>
  searchParams: Promise<{ period?: string }>
}) {
  const [{ groupId }, { period }] = await Promise.all([params, searchParams])
  const [group, standings, history] = await Promise.all([
    getGroup(groupId),
    getStandings(groupId),
    period ? getLeaderboardHistory(groupId) : undefined,
  ])
  if (!group) notFound()
  return <LeaderboardView key={groupId} groupId={groupId}
    standings={standings} sessions={history} />
}
