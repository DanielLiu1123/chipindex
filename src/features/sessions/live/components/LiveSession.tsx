'use client'

import { Alert, AlertDescription } from '@/shared/ui/primitives/alert'

import SessionEventLog from '@/features/sessions/history/components/SessionEventLog'
import { Button } from '@/shared/ui/primitives/button'
import styles from './LiveSession.module.css'

import { useState } from 'react'
import ConfirmModal from '@/shared/ui/ConfirmModal'
import SessionRateModal from './SessionRateModal'
import CashOutModal from './CashOutModal'
import BuyInModal from '@/features/sessions/buy-ins/components/BuyInModal'
import BuyInNotice from '@/features/sessions/buy-ins/components/BuyInNotice'
import PlayerActionButton from '@/features/groups/directory/components/PlayerActionButton'
import LiveParticipantList from './LiveParticipantList'
import LiveSettlementPanel from './LiveSettlementPanel'
import type { LiveSessionData, SessionEvent } from '@/features/sessions/domain/types'
import type { Player } from '@/features/groups/domain/types'
import { summarizeLiveSession } from '@/features/sessions/live/live-session'
import { usePlayerDirectory } from '@/features/groups/directory/hooks/use-player-directory'
import { useLiveSession } from '@/features/sessions/live/hooks/use-live-session'

export default function LiveSession({
  groupId,
  session: initial,
  allPlayers,
  events = [],
}: {
  groupId: string
  session: LiveSessionData
  events?: SessionEvent[]
  allPlayers: Player[]
}) {
  const flow = useLiveSession(groupId, initial)
  const { session, panel, finals, pending, error } = flow
  const settling = panel.kind === 'settle'
  const confirmRemove = panel.kind === 'remove' ? panel.participant : null
  const cashOut = panel.kind === 'cash-out' ? panel.participant : null
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  const unit = session.buy_in_unit
  const { pot } = summarizeLiveSession(
    session.participants,
    finals,
  )
  const directory = usePlayerDirectory({
    groupId,
    players: allPlayers,
    excludedIds: session.participants.map((player) => player.player_id),
    excludedMessage: 'This player is already in the session.',
  })

  function toggleExpand(player_id: string) {
    setExpanded((s) => {
      const next = new Set(s)
      if (next.has(player_id)) next.delete(player_id)
      else next.add(player_id)
      return next
    })
  }

  return (
    <>
      <BuyInNotice
        command={flow.receipt}
        participants={session.participants}
        onDismiss={flow.dismissReceipt}
      />
      <BuyInModal
        open={panel.kind === 'buy-in'}
        groupId={groupId}
        sessionId={session.id}
        participants={session.participants}
        unit={unit}
        onClose={flow.close}
        onSaved={flow.buyInSaved}
      />
      <BuyInModal
        open={panel.kind === 'add-players'}
        groupId={groupId}
        sessionId={session.id}
        mode="join"
        participants={directory.participants}
        unit={unit}
        onClose={flow.close}
        onSaved={flow.buyInSaved}
        onCreatePlayer={directory.create}
      />
      <ConfirmModal
        open={confirmRemove !== null}
        title={confirmRemove ? `Remove ${confirmRemove.name}?` : ''}
        description={
          confirmRemove
            ? `This will delete ${confirmRemove.settled_at !== null ? `their ${confirmRemove.final_chips?.toLocaleString() ?? 0}-chip cash-out result and ` : ''}${confirmRemove.buy_ins.length} buy-in(s) (${confirmRemove.total_buyin.toLocaleString()} chips).`
            : undefined
        }
        confirmLabel="REMOVE"
        onConfirm={flow.confirmRemove}
        onCancel={flow.close}
      />
      {panel.kind === 'rate' && (
        <SessionRateModal
          rate={session.exchange_rate}
          pending={pending}
          error={error}
          onConfirm={flow.confirmRate}
          onCancel={flow.close}
        />
      )}
      <CashOutModal
        participant={cashOut}
        pending={pending}
        error={error}
        onConfirm={flow.confirmCashOut}
        onCancel={flow.close}
      />

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="inline-block w-2 h-2 rounded-full bg-live motion-safe:animate-pulse" />
        <span className="text-xs text-live tracking-normal">LIVE</span>
        <span className="text-foreground">{session.date}</span>
        {session.description && (
          <span className="text-sm text-muted-foreground">
            · {session.description}
          </span>
        )}
        <SessionEventLog events={flow.events ?? events} />
      </div>
      <div className="mb-6 flex items-baseline justify-between gap-2">
        <button
          type="button"
          onClick={flow.openRate}
          disabled={pending || settling}
          aria-haspopup="dialog"
          className="cursor-pointer rounded-sm py-1 text-xs font-normal tracking-normal text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        >
          {session.exchange_rate} chips = 1 CNY
        </button>
        <div className="flex shrink-0 items-baseline gap-1 sm:gap-2">
          <span className="text-xs text-muted-foreground tracking-normal">
            TOTAL BUY-IN
          </span>
          <span className="text-primary text-2xl font-medium tracking-tight">{pot.toLocaleString()}</span>
        </div>
      </div>

      {error && panel.kind !== 'cash-out' && panel.kind !== 'rate' && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {panel.kind === 'settle' ? (
        <LiveSettlementPanel
          participants={session.participants}
          finals={finals}
          pending={pending}
          settleError={
            panel.difference !== null
              ? { diff: panel.difference }
              : null
          }
          onFinalChange={flow.changeFinal}
          onSubmit={(force) => {
            void flow.confirmSettlement(force)
          }}
          onCancel={flow.close}
        />
      ) : (
        <>
          <div className={styles.toolbar}>
            <PlayerActionButton
              action="add-player"
              onClick={flow.openAddPlayers}
              disabled={pending}
            />
            <PlayerActionButton
              action="buy-in"
              onClick={flow.openBuyIn}
              disabled={
                pending ||
                !session.participants.some((p) => p.settled_at === null)
              }
            />
            <Button
              variant="outline"
              type="button"
              onClick={flow.openSettlement}
              disabled={pending || session.participants.length === 0}
              className="sm:ml-auto"
            >
              SETTLE
            </Button>
          </div>

          <div className="flex flex-col gap-1 mb-6">
            <LiveParticipantList
              participants={session.participants}
              expanded={expanded}
              pending={pending}
              interactive
              onToggle={toggleExpand}
              onRevokeBuyIn={(buyInId) => {
                void flow.revokeBuyIn(buyInId)
              }}
              onCashOut={flow.openCashOut}
              onUndoCashOut={(playerId) => {
                void flow.undoCashOut(playerId)
              }}
              onRemove={flow.openRemove}
            />
          </div>
        </>
      )}
    </>
  )
}
