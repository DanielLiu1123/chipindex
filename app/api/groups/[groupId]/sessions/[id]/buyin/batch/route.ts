import { batchBuyInHandler } from '@/features/sessions/buy-ins/batch-buy-in-handler'
import { addBatchBuyin } from '@/features/sessions/buy-ins/buy-in-mutations'

export const POST = batchBuyInHandler(addBatchBuyin)
