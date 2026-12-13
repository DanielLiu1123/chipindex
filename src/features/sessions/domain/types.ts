import type { Player } from '@/features/groups/domain/types'

export type SessionStatus = 'OPEN' | 'SETTLED'

export interface LiveSessionData {
  revision?: number
  id: string
  date: string
  description: string | null
  exchange_rate: number
  buy_in_unit: number
  started_at: string | null
  status: SessionStatus
  participants: LiveParticipant[]
}

export interface LiveParticipant {
  player_id: string
  name: string
  total_buyin: number
  buy_ins: LiveBuyIn[]
  final_chips: number | null
  settled_at: string | null
}

export interface LiveBuyIn {
  id: string
  player_id: string
  amount: number
  created_at: string
}

export interface SessionForEdit {
  revision?: number
  date: string
  exchange_rate: number
  description: string | null
  status: SessionStatus
  ended_at: string | null
  participants: EditParticipant[]
}

export interface EditParticipant {
  player_id: string
  name: string
  final_chips: number | null
  buy_ins: EditBuyIn[]
}

export interface EditBuyIn { id: string; amount: number; created_at: string }

export interface SessionDetail {
  id: string
  date: string
  description: string | null
  exchange_rate: number
  status: SessionStatus
  started_at: string | null
  ended_at: string | null
  session_entries: SessionDetailEntry[]
}

export interface SessionDetailEntry {
  id: string
  player_id: string
  chips: number
  final_chips: number | null
  total_buyin: number
  buy_ins: { amount: number; created_at: string }[]
  settled_at: string | null
  players: { name: string } | null
}

export interface SessionsPage {
  sessions: SessionRow[]
  page: number
  page_size: number
  total: number
  total_pages: number
}

export interface SessionRow {
  id: string
  date: string
  description: string | null
  exchange_rate: number
  status: 'OPEN' | 'SETTLED'
  player_count: number
  winners: Array<{ name: string; player_id: string }>
}

export type EventPlayer = Pick<Player, 'id' | 'name'>
export type OpeningPlayer = EventPlayer & { amount?: number }

export type SessionEvent = { id: string; time: string } & (
  | { opening: OpeningPlayer[] }
  | { text: string; player?: EventPlayer }
)

export interface LiveSnapshot {
  status: 'OPEN'
  events: SessionEvent[]
  session: LiveSessionData
}

export type SessionPageData =
  | LiveSnapshot
  | { status: 'SETTLED'; events: SessionEvent[]; session: SessionDetail }
