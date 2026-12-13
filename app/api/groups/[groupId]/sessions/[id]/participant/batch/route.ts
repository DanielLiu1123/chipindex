import { batchBuyInHandler } from '@/features/sessions/buy-ins/batch-buy-in-handler'
import { addBatchParticipants } from '@/features/sessions/buy-ins/buy-in-mutations'

export const POST = batchBuyInHandler(addBatchParticipants)
