'use client'

import { Button } from '@/shared/ui/primitives/button'
import ResponsiveActions from '@/shared/table/ResponsiveActions'
import actionStyles from '@/shared/table/ResponsiveActions.module.css'
import LeaderboardTable from './LeaderboardTable'
import { Switch } from '@/shared/ui/primitives/switch'
import { Label } from '@/shared/ui/primitives/label'
import { SegmentedControl } from '@/shared/ui/primitives/segmented-control'
import ValueUnitControl from '@/features/chips/components/ValueUnitControl'
import { Table2, ChartNoAxesCombined, Plus } from 'lucide-react'
import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useLeaderboardHistory } from '@/features/leaderboard/hooks/use-leaderboard-history'
import { filterLowActivityPlayers } from '@/features/leaderboard/domain/stats'
import dynamic from 'next/dynamic'
import {
  leaderboardStatsForRange,
  buildChartData,
  defaultLeaderboardSort,
} from '@/features/leaderboard/domain/ranking'
import LeaderboardDateFilter from './LeaderboardDateFilter'
import { useSearchParams } from 'next/navigation'
import { isRelativePeriod, readLeaderboardFilters, updateLeaderboardFilterQuery, type LeaderboardFilters } from '@/features/leaderboard/domain/filter-query'
import type { LeaderboardSessionRow, PlayerStats } from '@/features/leaderboard/domain/types'
import { useBrowserReady } from '@/shared/hooks/use-browser-ready'
import { LeaderboardSkeleton } from './LeaderboardSkeleton'

const LeaderboardChart = dynamic(() => import('./LeaderboardChart'), {
  loading: () => <div className="h-[360px]" role="status" aria-label="Loading chart" />,
})

interface Props {
  groupId: string
  standings: PlayerStats[]
  sessions?: LeaderboardSessionRow[]
}

export default function LeaderboardView(props: Props) {
  const searchParams = useSearchParams()
  const ready = useBrowserReady()
  const filters = useMemo(() => {
    const period = searchParams.get('period')
    // Relative dates must never be resolved using the server's local timezone.
    if (!ready && isRelativePeriod(period)) return null
    return readLeaderboardFilters(searchParams)
  }, [searchParams, ready])

  return filters
    ? <LeaderboardContent {...props} filters={filters} />
    : <LeaderboardSkeleton />
}

function LeaderboardContent(props: Props & { filters: LeaderboardFilters }) {
  const { groupId, filters } = props
  const [view, setView] = useState<'table' | 'chart'>('table')
  const [chartMode, setChartMode] = useState<'chips' | 'cny'>('cny')
  const [sort, setSort] = useState(defaultLeaderboardSort)
  const { filter, hideLowActivity } = filters

  const history = useLeaderboardHistory(props, view === 'chart' || filter.period !== 'all')
  const { standings, sessions } = history.status === 'ready' ? history : props
  const players = useMemo(() => standings.map(row => row.player), [standings])

  function updateFilters(patch: Partial<LeaderboardFilters>) {
    const url = new URL(window.location.href)
    url.search = updateLeaderboardFilterQuery(url.search, patch).toString()
    window.history.replaceState(null, '', url)
  }
  const range = filter.period === 'all' ? null : filter.range
  const start = range?.start
  const end = range?.end
  const ranged = useMemo(
    () => sessions && start && end
      ? leaderboardStatsForRange(players, sessions, { start, end })
      : { stats: standings, sessions: sessions ?? [] },
    [players, sessions, standings, start, end],
  )
  const stats = useMemo(
    () => hideLowActivity ? filterLowActivityPlayers(ranged.stats).visibleStats : ranged.stats,
    [ranged.stats, hideLowActivity],
  )
  const emptyRange = history.status === 'ready' && range !== null && ranged.sessions.length === 0

  const chartData = useMemo(
    () => view === 'chart' && ranged.sessions.length >= 2 ? buildChartData(ranged.sessions, stats, chartMode) : null,
    [view, ranged.sessions, stats, chartMode],
  )

  function renderResults() {
    if (history.status === 'failed') {
      return <Button variant="outline" onClick={history.retry}>Retry loading history</Button>
    }
    if (emptyRange) {
      return <p className="py-12 text-center text-xs text-muted-foreground tracking-normal">NO SESSIONS</p>
    }
    if (view === 'table') {
      return history.status === 'loading'
        ? <LeaderboardSkeleton />
        : <LeaderboardTable groupId={groupId} stats={stats} sort={sort} onSort={setSort} />
    }

    // Mount the dynamic component while the data loads to avoid a waterfall.
    return (
      <div className="surface">
        <div className="flex justify-end px-2 mb-4">
          <ValueUnitControl value={chartMode} onValueChange={setChartMode} />
        </div>
        {history.status === 'ready' && !chartData ? (
          <p className="text-muted-foreground text-xs tracking-normal px-2">
            NEED AT LEAST 2 SESSIONS TO SHOW CHART.
          </p>
        ) : (
          <LeaderboardChart
            key={`${start ?? ''}:${end ?? ''}:${hideLowActivity}`}
            data={chartData}
            players={stats.map(stat => stat.player)}
            mode={chartMode}
          />
        )}
      </div>
    )
  }

  return (
    <>
      <ResponsiveActions className="mb-3">
        <SegmentedControl
          className={actionStyles.segmented}
          value={view}
          onValueChange={setView}
          label="Leaderboard view"
          options={[
            { value: 'table', label: 'Table', icon: <Table2 aria-hidden="true" /> },
            { value: 'chart', label: 'Chart', icon: <ChartNoAxesCombined aria-hidden="true" /> },
          ]}
        />
        <Button asChild className={actionStyles.action}>
          <Link href={`/groups/${groupId}/sessions/new`}><Plus aria-hidden="true" className="size-3.5" /><span>NEW SESSION</span></Link>
        </Button>
      </ResponsiveActions>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <LeaderboardDateFilter filter={filter} onChange={filter => updateFilters({ filter })} />
        <Label className="ml-auto min-h-9 gap-1.5 text-xs">
          <Switch
            checked={hideLowActivity}
            onCheckedChange={hideLowActivity => updateFilters({ hideLowActivity })}
            size="compact"
            aria-label="Active only"
          />
          Active only
        </Label>
      </div>

      {renderResults()}
    </>
  )
}
