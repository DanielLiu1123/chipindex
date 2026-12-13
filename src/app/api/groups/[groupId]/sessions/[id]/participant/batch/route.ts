import { batchBuyInHandler } from '@/features/sessions/buy-ins/server/batch-handler'
import { addBatchParticipants } from '@/features/sessions/buy-ins/server/mutations'

export const POST = batchBuyInHandler(addBatchParticipants)
