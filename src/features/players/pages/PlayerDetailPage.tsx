import { Suspense } from 'react'
import { PlayerSkeleton } from '@/features/players/components/PlayerSkeleton'
import { notFound, redirect } from 'next/navigation'
import PlayerStatsChart from '@/features/players/components/PlayerStatsChart'
import PlayerSessionHistory from '@/features/players/components/PlayerSessionHistory'
import { readSessionPageQuery, sessionPageHref, type SessionPageQuery } from '@/features/sessions/pagination/pagination'
import { getPlayerDetail } from '@/features/players/server/queries'
import { computePlayerHistory } from '@/features/players/domain/history'

interface PageProps {
  params: Promise<{ groupId: string; id: string }>
  searchParams: Promise<SessionPageQuery>
}

async function PlayerDetailPage({ params, query }: {
  params: PageProps['params']
  query: SessionPageQuery
}) {
  const { groupId, id } = await params
  const { requestedPage, requestedPageSize: pageSize, isCanonical } = readSessionPageQuery(query)
  const player = await getPlayerDetail(groupId, id)
  if (!player) notFound()
  const { history, totalCny, totalChips, wins, pogCount } = computePlayerHistory(player)
  const totalPages = Math.max(1, Math.ceil(history.length / pageSize))
  const page = Math.min(requestedPage, totalPages)
  const historyPath = `/groups/${groupId}/players/${id}`
  if (!isCanonical(page, pageSize)) {
    redirect(sessionPageHref(historyPath, page, pageSize))
  }
  // Compute cumulative values over the full history before paging the table.
  // The chart and headline statistics continue to describe all sessions.
  const rows = [...history].reverse().slice((page - 1) * pageSize, page * pageSize)
  return <>
    <PlayerStatsChart groupId={groupId} id={id} initialName={player.name} data={history} totalCny={totalCny}
      totalChips={totalChips} sessions={history.length} wins={wins} pogCount={pogCount} />
    <p className="text-xs text-muted-foreground tracking-normal mb-4">SESSION HISTORY</p>
    <PlayerSessionHistory groupId={groupId} rows={rows} sessionsPath={historyPath} page={page} pageSize={pageSize} totalPages={totalPages} />
  </>
}

// Keep the revealed profile mounted during pagination transitions.
export default async function Page(props: PageProps) {
  const query = await props.searchParams
  return <Suspense fallback={<PlayerSkeleton />}>
    <PlayerDetailPage params={props.params} query={query} />
  </Suspense>
}
