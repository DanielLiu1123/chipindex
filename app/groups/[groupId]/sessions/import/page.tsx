import { notFound } from 'next/navigation'
import SessionForm from '@/components/SessionForm'
import { getGroup, getPlayersWithActivity } from '@/lib/queries'

export default async function ImportSessionPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params
  const [group, players] = await Promise.all([getGroup(groupId), getPlayersWithActivity(groupId)])
  if (!group) notFound()
  return <SessionForm groupId={groupId} initialPlayers={players} />
}
