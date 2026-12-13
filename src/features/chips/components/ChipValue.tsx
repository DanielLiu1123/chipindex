import { formatAmount } from '@/features/chips/domain/format'

export default function ChipValue({ chips, className = '', prefix = '' }: { chips: number; className?: string; prefix?: string }) {
  const color = chips > 0 ? 'text-profit' : chips < 0 ? 'text-loss' : 'text-muted-foreground'
  return (
    <span className={`${color} ${className}`}>
      {chips > 0 ? '+' : chips < 0 ? '-' : ''}{prefix}{formatAmount(Math.abs(chips))}
    </span>
  )
}
