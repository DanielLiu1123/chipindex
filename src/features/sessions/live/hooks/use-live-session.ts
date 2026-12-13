'use client'

import { newRequestId } from '@/shared/http/request-id'
import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ApiClientError } from '@/shared/http/request'
import {
  readLiveSnapshot,
  updateSession,
  cashOutSessionParticipant,
  removeSessionParticipant,
  revokeBuyIn,
  settleSession,
  undoSessionParticipantCashOut,
} from '@/features/sessions/api/client'
import { errorMessage } from '@/shared/errors/error-message'
import { activeFinalEntries } from '@/features/sessions/live/live-session'
import type { LiveParticipant, LiveSessionData, LiveSnapshot } from '@/features/sessions/domain/types'
import type { BatchBuyInCommand } from '@/features/chips/contracts/buy-in'

type Panel =
  | { kind: 'none' | 'buy-in' | 'add-players' }
  | { kind: 'rate'; requestId: string; revision?: number }
  | { kind: 'remove' | 'cash-out'; participant: LiveParticipant }
  | { kind: 'settle'; difference: number | null; revision?: number }

// One owner for session commands, their pending lifetime and refresh behavior.
// Buy-in request IDs/retries remain owned by usePlayerAction inside its dialog.
export function useLiveSession(groupId: string, initial: LiveSessionData) {
  // New server props supersede local snapshots from the previous render.
  const [latest, setLatest] = useState<{ base: LiveSessionData; data: LiveSnapshot }>()
  const snapshot = latest?.base === initial ? latest.data : undefined
  const session = snapshot?.session ?? initial
  const router = useRouter()
  const [settlementId] = useState(newRequestId)
  const [panel, setPanel] = useState<Panel>({ kind: 'none' })
  const [finals, setFinals] = useState<Record<string, string>>({})
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const [refreshing, startTransition] = useTransition()
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<BatchBuyInCommand | null>(null)

  function open(next: Panel) {
    if (busy.current || refreshing) return
    setError('')
    setPanel(next)
  }
  function close() {
    open({ kind: 'none' })
  }

  async function run(
    command: () => Promise<unknown>,
    success: () => void | Promise<void>,
    failure = (reason: unknown) => setError(errorMessage(reason)),
  ) {
    if (busy.current || refreshing) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await command()
      await success()
    } catch (reason) {
      failure(reason)
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  const refresh = () => startTransition(() => router.refresh())
  function applySnapshot(data: LiveSnapshot | null | undefined) {
    if (data && data.session.id === initial.id) setLatest({ base: initial, data })
    else refresh()
  }

  // Existing mutation endpoints with empty responses keep their wire format.
  async function finish() {
    const result = await readLiveSnapshot(groupId, session.id).catch(() => null)
    applySnapshot(result?.snapshot)
    setPanel({ kind: 'none' })
  }

  function confirmCashOut(finalChips: number) {
    if (panel.kind !== 'cash-out') return
    return run(
      () =>
        cashOutSessionParticipant(groupId, session.id, {
          player_id: panel.participant.player_id,
          final_chips: finalChips,
        }),
      finish,
    )
  }
  function confirmRemove() {
    if (panel.kind !== 'remove') return
    // Confirmation owns its displayed failure, but this module still locks all commands.
    return run(
      () =>
        removeSessionParticipant(
          groupId,
          session.id,
          panel.participant.player_id,
        ),
      finish,
      (reason) => {
        throw reason
      },
    )
  }
  function confirmSettlement(force: boolean) {
    if (panel.kind !== 'settle') return
    const entries = activeFinalEntries(session.participants, finals)
    return run(
      () => settleSession(groupId, session.id, {
        finals: entries, force, request_id: settlementId, expected_revision: panel.revision,
      }),
      () => {
        setPanel({ kind: 'none' })
        router.push(`/groups/${groupId}/sessions/${session.id}`)
        refresh()
      },
      (reason) => {
        if (
          reason instanceof ApiClientError &&
          reason.payload.code === 'unbalanced' &&
          typeof reason.payload.diff === 'number'
        ) {
          const difference = reason.payload.diff
          setPanel((current) =>
            current.kind === 'settle' ? { ...current, difference } : current,
          )
        } else setError(errorMessage(reason))
      },
    )
  }
  return {
    session,
    events: snapshot?.events,
    panel,
    finals,
    pending: pending || refreshing,
    error,
    receipt,
    close,
    openRate: () => open({ kind: 'rate', requestId: newRequestId(), revision: session.revision }),
    confirmRate: (exchangeRate: number) => {
      if (panel.kind !== 'rate') return
      return run(() => updateSession(groupId, session.id, {
        exchange_rate: exchangeRate, request_id: panel.requestId, expected_revision: panel.revision,
      }), finish)
    },
    openBuyIn: () => open({ kind: 'buy-in' }),
    openAddPlayers: () => open({ kind: 'add-players' }),
    openCashOut: (participant: LiveParticipant) =>
      open({ kind: 'cash-out', participant }),
    openRemove: (participant: LiveParticipant) =>
      open({ kind: 'remove', participant }),
    openSettlement: () => open({ kind: 'settle', difference: null, revision: session.revision }),
    changeFinal: (playerId: string, value: string) => {
      if (busy.current || refreshing || panel.kind !== 'settle') return
      setFinals((current) => ({ ...current, [playerId]: value }))
      setPanel({ ...panel, difference: null })
    },
    confirmCashOut,
    confirmRemove,
    confirmSettlement,
    revokeBuyIn: (id: string) =>
      run(() => revokeBuyIn(groupId, session.id, id), finish),
    undoCashOut: (id: string) =>
      run(
        () => undoSessionParticipantCashOut(groupId, session.id, id),
        finish,
      ),
    buyInSaved: (command: BatchBuyInCommand, data: LiveSnapshot | null) => {
      if (panel.kind === 'buy-in') setReceipt(command)
      applySnapshot(data)
    },
    dismissReceipt: () => setReceipt(null),
  }
}
