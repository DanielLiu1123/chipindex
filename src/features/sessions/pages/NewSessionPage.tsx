import { notFound } from 'next/navigation'
import NewSessionForm from '@/features/sessions/forms/NewSessionForm'
import { getGroup, getPlayersWithActivity } from '@/features/groups/server/queries'

export default async function NewSessionPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params
  const [group, players] = await Promise.all([getGroup(groupId), getPlayersWithActivity(groupId)])
  if (!group) notFound()
  return <NewSessionForm groupId={groupId} initialPlayers={players} />
}
