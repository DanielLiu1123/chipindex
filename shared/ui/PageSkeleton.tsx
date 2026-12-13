import type { ReactNode } from 'react'
import { Skeleton } from '@/shared/ui/primitives/skeleton'

export function LoadingSkeleton({ label, children, className = 'space-y-6' }: {
  label: string
  children: ReactNode
  className?: string
}) {
  return <div role="status" aria-label={label}>
    <div aria-hidden="true" className={className}>{children}</div>
    <span className="sr-only">{label}</span>
  </div>
}

export function TableSkeleton({ label, columns, children }: {
  label: string
  columns: number
  children?: ReactNode
}) {
  return <LoadingSkeleton label={label}>
    <div className="flex items-center justify-between gap-4">
      <Skeleton className="h-8 w-36" /><Skeleton className="h-8 w-32" />
    </div>
    {children}
    <div>
      {Array.from({ length: 7 }, (_, row) => <div key={row} className="grid gap-3 border-b py-5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: columns }, (_, column) => <Skeleton key={column} className={row === 0 ? 'h-3 w-3/4' : 'h-4 w-full'} />)}
      </div>)}
    </div>
  </LoadingSkeleton>
}
