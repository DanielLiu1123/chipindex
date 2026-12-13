'use client'
import { localDateTime, localTime } from '@/shared/utils/browser-time'
import { useBrowserReady } from '@/shared/hooks/use-browser-ready'
export default function BrowserTime({ value, includeDate = false }: { value: string; includeDate?: boolean }) {
  const ready = useBrowserReady()
  return <time dateTime={value}>{ready ? (includeDate ? localDateTime(value) : localTime(value)) : '—'}</time>
}
