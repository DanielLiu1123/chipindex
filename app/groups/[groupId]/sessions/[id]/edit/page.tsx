import { notFound, redirect } from 'next/navigation'
import EditSessionForm from '@/components/EditSessionForm'
import { getSessionForEdit, getPlayersWithActivity } from '@/lib/queries'

export default async function EditSessionPage({ params }: { params: Promise<{ groupId: string; id: string }> }) {
  const { groupId, id } = await params
  const [session, players] = await Promise.all([getSessionForEdit(groupId, id), getPlayersWithActivity(groupId)])
  if (!session) notFound()
  if (session.status === 'OPEN') redirect(`/groups/${groupId}/sessions/${id}`)
  return <EditSessionForm groupId={groupId} sessionId={id} session={session} initialPlayers={players} />
}
