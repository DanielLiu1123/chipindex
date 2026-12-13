'use client'

import ValueUnitControl from '@/features/chips/components/ValueUnitControl'
import { useState } from 'react'
import ChipValue from '@/features/chips/components/ChipValue'
import PlayerChart from './PlayerChart'
import PlayerNameEditor from './PlayerNameEditor'
import type { HistoryPoint } from '@/features/players/domain/history'

export default function PlayerStatsChart({
  groupId,
  id,
  initialName,
  data,
  totalCny,
  totalChips,
  sessions,
  wins,
  pogCount,
}: {
  groupId: string
  id: string
  initialName: string
  data: HistoryPoint[]
  totalCny: number
  totalChips: number
  sessions: number
  wins: number
  pogCount: number
}) {
  const [mode, setMode] = useState<'chips' | 'cny'>('cny')

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-4 mb-8">
        <PlayerNameEditor groupId={groupId} id={id} initialName={initialName} />
        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground items-baseline">
          <span>{sessions} sessions</span>
          <span>{wins} wins</span>
          <span>{pogCount} pog</span>
          {mode === 'cny' ? (
            <ChipValue chips={totalCny} prefix="¥" className="text-sm" />
          ) : (
            <ChipValue chips={totalChips} className="text-sm" />
          )}
        </div>
      </div>

      {data.length > 0 && (
        <div className="surface mb-10">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 mx-2">
            <p className="text-xs text-muted-foreground tracking-normal">
              {mode === 'cny' ? 'CUMULATIVE CNY' : 'CUMULATIVE CHIPS'}
            </p>
            <ValueUnitControl value={mode} onValueChange={setMode} />
          </div>
          <PlayerChart groupId={groupId} data={data} mode={mode} />
        </div>
      )}
    </>
  )
}
