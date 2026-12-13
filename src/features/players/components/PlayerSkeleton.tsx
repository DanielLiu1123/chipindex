import { Skeleton } from '@/shared/ui/primitives/skeleton'
import { LoadingSkeleton } from '@/shared/ui/PageSkeleton'

export function PlayerSkeleton() {
  return <LoadingSkeleton label="Loading player profile">
    <Skeleton className="h-4 w-28" />
    <Skeleton className="h-8 w-40" />
    <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
      {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-14" />)}
    </div>
    <Skeleton className="h-64 w-full" />
    {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
  </LoadingSkeleton>
}
