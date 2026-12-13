import { batchBuyInHandler } from '@/features/sessions/buy-ins/server/batch-handler'
import { addBatchBuyin } from '@/features/sessions/buy-ins/server/mutations'

export const POST = batchBuyInHandler(addBatchBuyin)
