import { Skeleton } from '@/shared/ui/primitives/skeleton'
import { TableSkeleton } from '@/shared/ui/PageSkeleton'

export function LeaderboardSkeleton() {
  return <TableSkeleton label="Loading leaderboard" columns={7}>
    <Skeleton className="h-8 w-28" />
    <div className="flex items-center gap-2">
      <Skeleton className="h-5 w-8" /><Skeleton className="h-4 w-40" />
    </div>
  </TableSkeleton>
}
