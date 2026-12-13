import type { GroupPlayer } from '@/features/groups/domain/types'

export interface PlayerDetail {
  id: string
  name: string
  group_player: GroupPlayer | null
  entries: PlayerHistoryEntry[]
}

export interface PlayerHistoryEntry {
  session_id: string
  chips: number
  final_chips: number | null
  total_buyin: number
  buy_in_count: number
  sessions: PlayerHistorySession
}

export interface PlayerHistorySession {
  id: string
  date: string
  description: string | null
  exchange_rate: number
  ended_at: string | null
  is_pog: boolean
}
