'use client'

import { createElement, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bar,
  ComposedChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from 'recharts'
import { ChartContainer, ChartTooltipContent } from '@/shared/ui/primitives/chart'
import PlayerCandleShape from './PlayerCandleShape'
import type { HistoryPoint } from '@/features/players/domain/history'
import { formatAmount } from '@/features/chips/domain/format'

export default function PlayerChart({
  groupId,
  data,
  mode,
}: {
  groupId: string
  data: HistoryPoint[]
  mode: 'chips' | 'cny'
}) {
  const router = useRouter()
  const sessionKey = mode === 'cny' ? 'cny' : 'chips'

  const bestIdx = useMemo(
    () =>
      data.reduce(
        (bi, p, i) => (p[sessionKey] > data[bi][sessionKey] ? i : bi),
        0,
      ),
    [data, sessionKey],
  )
  const worstIdx = useMemo(
    () =>
      data.reduce(
        (wi, p, i) => (p[sessionKey] < data[wi][sessionKey] ? i : wi),
        0,
      ),
    [data, sessionKey],
  )
  const showExtrema = data.length > 1 && bestIdx !== worstIdx
  const dateBySessionId = useMemo(
    () => new Map(data.map((point) => [point.session_id, point.date])),
    [data],
  )
  const activateSession = useCallback(
    (sessionId: string) => {
      router.push(`/groups/${groupId}/sessions/${sessionId}`)
    },
    [groupId, router],
  )

  const candleRange = useCallback(
    (value: unknown): [number, number] => {
      const point = value as HistoryPoint
      const candle = mode === 'cny' ? point.cny_candle : point.chips_candle
      return [candle.low, candle.high]
    },
    [mode],
  )

  const renderCandle = useCallback(
    (props: BarShapeProps) => {
      const payload = props.payload as HistoryPoint | undefined
      const index = Number(props.index)

      return createElement(PlayerCandleShape, {
        ...props,
        ariaLabel: payload
          ? `${payload.date} session ${index + 1} of ${data.length}`
          : undefined,
        labelAnchor:
          index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle',
        mode,
        showBest: showExtrema && index === bestIdx,
        showWorst: showExtrema && index === worstIdx,
        onActivate: activateSession,
      })
    },
    [activateSession, bestIdx, data.length, mode, showExtrema, worstIdx],
  )

  return createElement(ChartContainer, {
    className: 'h-[220px] w-full',
    config: {
      profit: { label: 'Profit', color: 'var(--profit)' },
      loss: { label: 'Loss', color: 'var(--loss)' },
    },
    children: createElement(
      ComposedChart,
      { data, margin: { top: 18, right: 8, bottom: 12, left: 0 } },
      createElement(XAxis, {
        dataKey: 'session_id',
        interval: 'preserveStartEnd',
        tickFormatter: (sessionId: string) =>
          dateBySessionId.get(sessionId) ?? sessionId,
        tick: {
          fill: 'var(--muted-foreground)',
          fontSize: 10,
          fontFamily: 'var(--font-sans)',
        },
        axisLine: false,
        tickLine: false,
      }),
      createElement(YAxis, {
        tick: {
          fill: 'var(--muted-foreground)',
          fontSize: 10,
          fontFamily: 'var(--font-sans)',
        },
        axisLine: false,
        tickLine: false,
        width: 50,
        tickFormatter: (v: number) =>
          mode === 'cny'
            ? v >= 0
              ? `¥${formatAmount(v)}`
              : `-¥${formatAmount(Math.abs(v))}`
            : v > 0
              ? `+${v.toLocaleString()}`
              : v.toLocaleString(),
      }),
      createElement(ReferenceLine, {
        y: 0,
        stroke: 'var(--border)',
        strokeDasharray: '3 3',
      }),
      createElement(Tooltip, {
        content: ({ active, payload }) => {
          if (!active || !payload?.length) return null
          const p: HistoryPoint = payload[0].payload
          const val = mode === 'cny' ? p.cny : p.chips
          const cumVal = mode === 'cny' ? p.cumulative_cny : p.cumulative
          const sessionColor =
            p.chips > 0
              ? 'var(--profit)'
              : p.chips < 0
                ? 'var(--loss)'
                : 'var(--muted-foreground)'
          const fmtVal = (n: number, cny: boolean) =>
            cny
              ? n >= 0
                ? `+¥${formatAmount(n)}`
                : `-¥${formatAmount(Math.abs(n))}`
              : n >= 0
                ? `+${n.toLocaleString()}`
                : `${n.toLocaleString()}`
          return createElement(ChartTooltipContent, {
            active,
            payload,
            hideLabel: true,
            formatter: () =>
              createElement(
                'div',
                { className: 'leading-relaxed' },
                createElement(
                  'div',
                  {
                    style: {
                      color: 'var(--muted-foreground)',
                      marginBottom: 4,
                    },
                  },
                  p.date,
                ),
                createElement(
                  'div',
                  null,
                  `buy-ins: ${p.buy_in_count}× · ${p.total_buyin.toLocaleString()} chips`,
                ),
                createElement(
                  'div',
                  null,
                  'final: ',
                  p.final_chips === null
                    ? '—'
                    : `${p.final_chips.toLocaleString()} chips`,
                ),
                createElement(
                  'div',
                  null,
                  'session: ',
                  createElement(
                    'span',
                    { style: { color: sessionColor } },
                    fmtVal(val, mode === 'cny'),
                  ),
                ),
                createElement(
                  'div',
                  { style: { color: 'var(--muted-foreground)' } },
                  'cumulative: ',
                  fmtVal(cumVal, mode === 'cny'),
                ),
                p.description
                  ? createElement(
                      'div',
                      {
                        style: {
                          color: 'var(--muted-foreground)',
                          marginTop: 4,
                          maxWidth: 200,
                        },
                      },
                      p.description,
                    )
                  : null,
              ),
          })
        },
      }),
      createElement(Bar, {
        name: 'Session',
        dataKey: candleRange,
        shape: renderCandle,
        activeBar: false,
        isAnimationActive: false,
        maxBarSize: 24,
      }),
    ),
  })
}
