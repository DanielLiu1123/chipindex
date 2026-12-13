import SessionEventLog from '@/features/sessions/history/components/SessionEventLog'
import ResponsiveActions from '@/shared/table/ResponsiveActions'
import headerStyles from '@/shared/table/ResponsiveActions.module.css'
import Link from 'next/link'
import { Pencil } from 'lucide-react'
import { Button } from '@/shared/ui/primitives/button'
import { notFound } from 'next/navigation'
import SessionEntriesTable from '@/features/sessions/history/components/SessionEntriesTable'
import LiveSession from '@/features/sessions/live/components/LiveSession'
import CopySessionSummaryButton from '@/features/sessions/history/components/CopySessionSummaryButton'
import { getGroup, getPlayersWithActivity } from '@/features/groups/server/queries'
import { getSessionPageData } from '@/features/sessions/server/queries'
import type { SessionSummaryData } from '@/features/sessions/history/summary'

export default async function SessionDetailPage({ params }: { params: Promise<{ groupId: string; id: string }> }) {
  const { groupId, id } = await params
  const [data, group] = await Promise.all([getSessionPageData(groupId, id), getGroup(groupId)])
  if (!data || !group) notFound()
  if (data.status === 'OPEN') {
    const players = await getPlayersWithActivity(groupId, id)
    return <LiveSession groupId={groupId} session={data.session} allPlayers={players} events={data.events} />
  }

  const settled = data.session
  const summary: SessionSummaryData = {
    group_name: group.name,
    date: settled.date,
    exchange_rate: settled.exchange_rate,
    ...(settled.started_at === null
      ? { started_at: null, ended_at: null }
      : { started_at: settled.started_at, ended_at: settled.ended_at }),
    participants: settled.session_entries.map(entry => ({
      player_id: entry.player_id,
      name: entry.players?.name ?? entry.player_id,
      final_chips: entry.final_chips,
      buy_ins: entry.buy_ins,
    })),
  }
  const entries = [...settled.session_entries]
    .sort((a, b) => b.chips - a.chips || a.player_id.localeCompare(b.player_id))
  const total = entries.reduce((sum, entry) => sum + entry.chips, 0)
  return <>
    <div className="mb-4 flex items-center justify-between gap-2">
      <h1 className="text-2xl font-medium tracking-tight text-foreground">{settled.date}</h1>
      <SessionEventLog events={data.events} />
    </div>
    <ResponsiveActions className="mb-2">
      <span className="shrink-0 text-xs text-muted-foreground">{settled.exchange_rate} chips = 1 CNY</span>
      <div className={headerStyles.actions}>
        <CopySessionSummaryButton summary={summary} className={headerStyles.action} />
        <Button asChild variant="outline" className={`${headerStyles.action} rounded-[8px]`}>
          <Link href={`/groups/${groupId}/sessions/${id}/edit`} aria-label="Edit session" title="Edit session">
            <Pencil aria-hidden="true" className="size-3.5" strokeWidth={1.6} />
            <span>EDIT</span>
          </Link>
        </Button>
      </div>
    </ResponsiveActions>
    <div className="mb-6">{settled.description && <p className="text-sm text-muted-foreground mt-1">{settled.description}</p>}</div>
    <SessionEntriesTable groupId={groupId} entries={entries} exchangeRate={settled.exchange_rate} total={total} />
  </>
}
