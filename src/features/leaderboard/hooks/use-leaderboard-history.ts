'use client'

import { useEffect, useState } from 'react'
import { leaderboardHistory } from '@/features/leaderboard/api/client'
import type { LeaderboardData } from '@/features/leaderboard/domain/types'

interface Source {
  groupId: string
  standings: LeaderboardData['standings']
  sessions?: LeaderboardData['sessions']
}

type RequestState =
  | { status: 'loading' }
  | { status: 'failed' }
  | ({ status: 'ready' } & LeaderboardData)

type History = Exclude<RequestState, { status: 'failed' }>
  | { status: 'idle' }
  | { status: 'failed'; retry: () => void }

export function useLeaderboardHistory({ groupId, standings, sessions }: Source, required: boolean): History {
  const [request, setRequest] = useState<{
    groupId: string
    source: Source['standings']
    state: RequestState
  }>()
  const current = request?.groupId === groupId && request.source === standings ? request.state : undefined
  // Finish an in-flight request across view switches. New server props invalidate it.
  const load = !sessions && (current ? current.status === 'loading' : required)

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    const save = (state: RequestState) => {
      if (!controller.signal.aborted) setRequest({ groupId, source: standings, state })
    }
    save({ status: 'loading' })
    leaderboardHistory(groupId, controller.signal).then(
      data => save({ status: 'ready', ...data }),
      () => save({ status: 'failed' }),
    )
    return () => controller.abort()
  }, [groupId, standings, load])

  if (sessions) return { status: 'ready', standings, sessions }
  if (current?.status === 'ready') return current
  if (!required) return { status: 'idle' }
  if (current?.status === 'failed') return { status: 'failed', retry: () => setRequest(undefined) }
  return { status: 'loading' }
}
