import { leaderboardRangeError, presetLeaderboardRange, type LeaderboardFilter } from './leaderboard-range'

export interface LeaderboardFilters {
  filter: LeaderboardFilter
  hideLowActivity: boolean
}

type Query = Pick<URLSearchParams, 'get'>

export function isRelativePeriod(period: string | null) {
  return period === 'month' || period === 'last-month' || period === 'year'
}

// Only determine whether a series is needed on the server. Resolve relative
// dates in the browser, including when the server's timezone differs.
export function needsLeaderboardHistory(query: Query): boolean {
  return isRelativePeriod(query.get('period')) || readLeaderboardFilters(query).filter.period !== 'all'
}

export function readLeaderboardFilters(query: Query, now = new Date()): LeaderboardFilters {
  const period = query.get('period')
  let filter: LeaderboardFilter = { period: 'all' }
  if (isRelativePeriod(period)) {
    filter = { period, range: presetLeaderboardRange(period, now) }
  } else if (period === 'custom') {
    const range = { start: query.get('start') ?? '', end: query.get('end') ?? '' }
    if (!leaderboardRangeError(range)) filter = { period, range }
  }
  return { filter, hideLowActivity: query.get('active') !== '0' }
}

export function updateLeaderboardFilterQuery(search: string, patch: Partial<LeaderboardFilters>): URLSearchParams {
  const query = new URLSearchParams(search)
  if (patch.filter !== undefined) {
    for (const key of ['period', 'start', 'end']) query.delete(key)
    const { filter } = patch
    if (filter.period !== 'all') query.set('period', filter.period)
    if (filter.period === 'custom') {
      query.set('start', filter.range.start)
      query.set('end', filter.range.end)
    }
  }
  if (patch.hideLowActivity !== undefined) {
    query.delete('active')
    if (!patch.hideLowActivity) query.set('active', '0')
  }
  return query
}
