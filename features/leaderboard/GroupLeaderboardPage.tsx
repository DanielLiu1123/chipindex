import { needsLeaderboardHistory } from './leaderboard-filter-query'
import { notFound } from 'next/navigation'
import { getGroup } from '@/features/groups/queries'
import { getLeaderboardData, getStandings } from './queries'
import LeaderboardView from './LeaderboardView'

export default async function GroupLeaderboardPage({ params, searchParams }: {
  params: Promise<{ groupId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [{ groupId }, query] = await Promise.all([params, searchParams])
  const preload = needsLeaderboardHistory({
    get(key) {
      const value = query[key]
      return (Array.isArray(value) ? value[0] : value) ?? null
    },
  })
  const [group, data] = await Promise.all([
    getGroup(groupId),
    preload ? getLeaderboardData(groupId) : getStandings(groupId).then(standings => ({ standings })),
  ])
  if (!group) notFound()
  return (
    <LeaderboardView key={groupId} groupId={groupId} {...data} />
  )
}
