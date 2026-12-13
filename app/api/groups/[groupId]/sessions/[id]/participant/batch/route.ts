import { batchBuyInHandler } from '@/lib/batch-buy-in-handler'
import { addBatchParticipants } from '@/lib/buy-in-mutations'

export const POST = batchBuyInHandler(addBatchParticipants)
