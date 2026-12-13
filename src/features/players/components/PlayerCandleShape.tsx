import { createElement } from 'react'
import type { KeyboardEvent } from 'react'
import type { BarShapeProps } from 'recharts'
import {
  candleDirection,
  isActivationKey,
  projectCandleGeometry,
} from '@/features/players/domain/candle-geometry'
import type { HistoryPoint } from '@/features/players/domain/history'

type Mode = 'chips' | 'cny'

interface PlayerCandleShapeProps extends BarShapeProps {
  ariaLabel?: string
  labelAnchor?: 'start' | 'middle' | 'end'
  mode: Mode
  showBest: boolean
  showWorst: boolean
  onActivate: (sessionId: string) => void
}

const COLORS = {
  up: 'var(--profit)',
  down: 'var(--loss)',
  flat: 'var(--muted-foreground)',
} as const

interface ShapePayload {
  date: string
  session_id: string
  chips: number
  candle: HistoryPoint['chips_candle']
}

function readShapePayload(value: unknown, mode: Mode): ShapePayload | null {
  if (typeof value !== 'object' || value === null) return null

  const candidate = value as Record<string, unknown>
  if (
    typeof candidate.date !== 'string'
    || typeof candidate.session_id !== 'string'
    || candidate.session_id.length === 0
    || typeof candidate.chips !== 'number'
    || !Number.isFinite(candidate.chips)
  ) return null

  const candle = candidate[mode === 'cny' ? 'cny_candle' : 'chips_candle']
  if (typeof candle !== 'object' || candle === null) return null

  return {
    date: candidate.date,
    session_id: candidate.session_id,
    chips: candidate.chips,
    candle: candle as HistoryPoint['chips_candle'],
  }
}

export default function PlayerCandleShape(props: PlayerCandleShapeProps) {
  const payload = readShapePayload(props.payload, props.mode)
  if (!payload) return null

  const candle = payload.candle
  const geometry = projectCandleGeometry({
    x: Number(props.x),
    y: Number(props.y),
    width: Number(props.width),
    height: Number(props.height),
  }, candle)
  if (!geometry) return null

  const color = COLORS[candleDirection(payload.chips)]
  const labelAnchor = props.labelAnchor ?? 'middle'
  const bodyTop = Math.min(geometry.openY, geometry.closeY)
  const bodyBottom = Math.max(geometry.openY, geometry.closeY)
  const bodyHeight = Math.max(1, bodyBottom - bodyTop)
  const renderedBodyBottom = geometry.isDoji ? bodyBottom : bodyTop + bodyHeight
  const wickStrokeWidth = props.isActive ? 2 : 1.5
  const activate = () => props.onActivate(payload.session_id)
  const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (!isActivationKey(event.key)) return
    event.preventDefault()
    event.stopPropagation()
    activate()
  }

  const body = geometry.isDoji
    ? createElement('line', {
        x1: geometry.bodyLeft,
        x2: geometry.bodyLeft + geometry.bodyWidth,
        y1: geometry.openY,
        y2: geometry.openY,
        stroke: color,
        strokeWidth: 2,
      })

    : createElement('rect', {
        x: geometry.bodyLeft,
        y: bodyTop,
        width: geometry.bodyWidth,
        height: bodyHeight,
        fill: color,
        stroke: color,
        strokeWidth: 1.5,
      })

  const upperWick = geometry.wickTop < bodyTop
    ? createElement('line', {
        x1: geometry.centerX,
        x2: geometry.centerX,
        y1: geometry.wickTop,
        y2: bodyTop,
        stroke: color,
        strokeWidth: wickStrokeWidth,
      })
    : null

  const lowerWick = geometry.wickBottom > renderedBodyBottom
    ? createElement('line', {
        x1: geometry.centerX,
        x2: geometry.centerX,
        y1: renderedBodyBottom,
        y2: geometry.wickBottom,
        stroke: color,
        strokeWidth: wickStrokeWidth,
      })
    : null

  const bestLabel = props.showBest
    ? createElement('text', {
        x: geometry.centerX,
        y: bodyTop - 10,
        textAnchor: labelAnchor,
        fill: 'var(--profit)',
        fontSize: 9,
        fontFamily: 'var(--font-sans)',
      }, 'BEST')
    : null

  const worstLabel = props.showWorst
    ? createElement('text', {
        x: geometry.centerX,
        y: bodyTop + bodyHeight + 14,
        textAnchor: labelAnchor,
        fill: 'var(--loss)',
        fontSize: 9,
        fontFamily: 'var(--font-sans)',
      }, 'WORST')
    : null

  return createElement(
    'g',
    {
      role: 'button',
      tabIndex: 0,
      'aria-label': props.ariaLabel ?? `${payload.date} session`,
      onClick: activate,
      onKeyDown,
      style: { cursor: 'pointer' },
    },
    createElement('rect', {
      x: geometry.hitX,
      y: geometry.hitY,
      width: geometry.hitWidth,
      height: geometry.hitHeight,
      fill: 'transparent',
      pointerEvents: 'all',
    }),
    upperWick,
    lowerWick,
    body,
    bestLabel,
    worstLabel,
  )
}
