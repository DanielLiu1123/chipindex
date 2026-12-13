import { notFound } from 'next/navigation'
import ImportSessionForm from '@/features/sessions/forms/ImportSessionForm'
import { getGroup, getPlayersWithActivity } from '@/features/groups/server/queries'

export default async function ImportSessionPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params
  const [group, players] = await Promise.all([getGroup(groupId), getPlayersWithActivity(groupId)])
  if (!group) notFound()
  return <ImportSessionForm groupId={groupId} initialPlayers={players} />
}
