import { TableSkeleton } from '@/shared/ui/PageSkeleton'

export default function SessionsSkeleton() {
  return <TableSkeleton label="Loading sessions" columns={6} />
}
