import { Skeleton } from '@/shared/ui/primitives/skeleton'
import { LoadingSkeleton } from '@/shared/ui/PageSkeleton'

export function SessionFormSkeleton() {
  return <LoadingSkeleton label="Loading session form">
    <Skeleton className="h-4 w-28" />
    <Skeleton className="h-5 w-36" />
    <div className="grid gap-4 sm:grid-cols-2">
      {Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-9 w-full" /></div>)}
    </div>
    <Skeleton className="h-24 w-full" />
    <Skeleton className="h-9 w-28" />
  </LoadingSkeleton>
}
