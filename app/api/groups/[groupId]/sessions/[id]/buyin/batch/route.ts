import { batchBuyInHandler } from '@/lib/batch-buy-in-handler'
import { addBatchBuyin } from '@/lib/buy-in-mutations'

export const POST = batchBuyInHandler(addBatchBuyin)
