import type { LeaderboardData } from '@/features/leaderboard/domain/types'
import { request } from '@/shared/http/request'

export const leaderboardHistory = (groupId: string, signal: AbortSignal) =>
  request<LeaderboardData>('GET', `/api/groups/${groupId}/leaderboard`, undefined, signal)
