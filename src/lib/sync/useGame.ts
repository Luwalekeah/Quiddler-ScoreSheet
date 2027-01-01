'use client'

/**
 * The only hook the UI touches for a single game's data. Hydrates from
 * IndexedDB immediately, pulls from Postgres in the background, and keeps
 * a realtime channel open for the lifetime of the screen. See
 * .pipeline/spec.md section 3, "Read and hydrate path".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PlayerRoundEntry } from '../score'
import { entryKey, loadGame, type LocalEntry, type LocalGame } from '../local/idb'
import { withTimeout } from '../local/timeout'
import {
  addPlayerLocal,
  finishGameLocal,
  hydrate,
  pull,
  reopenGameLocal,
  subscribeStatus,
  upsertEntryLocal,
  type SyncStatus,
} from './engine'
import { subscribeGame } from './realtime'

export interface UseGameResult {
  game: LocalGame | undefined
  loading: boolean
  /** True only when this device has never opened this game and is offline. */
  unavailableOffline: boolean
  /** True when this phone's storage could not be read: blocked or not answering. */
  storageFailed: boolean
  /** True when the last change could not be written to this phone. */
  saveFailed: boolean
  syncStatus: SyncStatus
  pendingCount: number
  upsertEntry: (
    roundNumber: number,
    gamePlayerId: string,
    patch: PlayerRoundEntry,
  ) => Promise<void>
  addPlayer: (displayName: string, userId: string | null) => Promise<void>
  finishGame: () => Promise<void>
  reopenGame: () => Promise<void>
  refresh: () => Promise<void>
}

export function useGame(gameId: string | undefined): UseGameResult {
  const [saved, setGame] = useState<LocalGame | undefined>(undefined)
  /** Entries on screen that are not written yet, by entry key. */
  const [unsaved, setUnsaved] = useState<Record<string, LocalEntry>>({})
  const [saveFailed, setSaveFailed] = useState(false)
  const lastWrite = useRef<Promise<void>>(Promise.resolve())
  const game = useMemo(
    () => saved && { ...saved, entries: { ...saved.entries, ...unsaved } },
    [saved, unsaved],
  )
  const [loading, setLoading] = useState(true)
  const [unavailableOffline, setUnavailableOffline] = useState(false)
  const [storageFailed, setStorageFailed] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced')
  const [pendingCount, setPendingCount] = useState(0)
  const roundIdByNumber = useRef<Map<number, string>>(new Map())

  // First paint never waits on the network: hydrate, render, then pull.
  useEffect(() => {
    if (!gameId) return
    let cancelled = false

    void (async () => {
      let local: LocalGame | undefined
      try {
        local = await withTimeout(hydrate(gameId))
      } catch {
        if (!cancelled) {
          setStorageFailed(true)
          setLoading(false)
        }
        return
      }
      if (cancelled) return
      setGame(local)
      setLoading(false)

      try {
        const merged = await pull(gameId)
        if (!cancelled) {
          setGame(merged)
          setUnavailableOffline(false)
        }
      } catch {
        if (!cancelled && !local) setUnavailableOffline(true)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [gameId])

  useEffect(() => {
    if (!gameId) return
    return subscribeGame(gameId, () => {
      void loadGame(gameId).then((refreshed) => {
        if (refreshed) setGame(refreshed)
      })
    })
  }, [gameId])

  useEffect(
    () =>
      subscribeStatus((s, pending) => {
        setSyncStatus(s)
        setPendingCount(pending)
      }),
    [],
  )

  useEffect(() => {
    roundIdByNumber.current = new Map((game?.rounds ?? []).map((r) => [r.round_number, r.id]))
  }, [game?.rounds])

  // One write at a time. Each reads the saved game before changing it, so two
  // at once would drop the first change. Failure is reported, not thrown.
  const save = useCallback((write: () => Promise<LocalGame>): Promise<void> => {
    const next = lastWrite.current
      .then(() => withTimeout(write()))
      .then(
        (updated) => {
          setGame(updated)
          setSaveFailed(false)
        },
        () => setSaveFailed(true),
      )
    lastWrite.current = next
    return next
  }, [])

  const upsertEntry = useCallback(
    async (roundNumber: number, gamePlayerId: string, patch: PlayerRoundEntry) => {
      if (!gameId) return
      const roundId = roundIdByNumber.current.get(roundNumber)
      if (!roundId) return

      // Show the change before it is written. The inputs are controlled by this
      // state, so a key typed before the write lands would otherwise be lost.
      const key = entryKey(roundNumber, gamePlayerId)
      const shown: LocalEntry = {
        ...patch,
        gamePlayerId,
        roundNumber,
        updatedAt: new Date().toISOString(),
        clientId: '',
      }
      setUnsaved((current) => ({ ...current, [key]: shown }))

      await save(() => upsertEntryLocal(gameId, roundId, roundNumber, gamePlayerId, patch))

      // A newer edit of this entry may still be waiting. Keep that one.
      setUnsaved((current) => {
        if (current[key] !== shown) return current
        const rest = { ...current }
        delete rest[key]
        return rest
      })
    },
    [gameId, save],
  )

  const addPlayer = useCallback(
    async (displayName: string, userId: string | null) => {
      if (!gameId) return
      await save(() => addPlayerLocal(gameId, displayName, userId))
    },
    [gameId, save],
  )

  const finishGame = useCallback(async () => {
    if (!gameId) return
    await save(() => finishGameLocal(gameId))
  }, [gameId, save])

  const reopenGame = useCallback(async () => {
    if (!gameId) return
    await save(() => reopenGameLocal(gameId))
  }, [gameId, save])

  const refresh = useCallback(async () => {
    if (!gameId) return
    try {
      const merged = await pull(gameId)
      setGame(merged)
    } catch {
      // Local copy stays authoritative.
    }
  }, [gameId])

  return {
    game,
    loading,
    unavailableOffline,
    storageFailed,
    saveFailed,
    syncStatus,
    pendingCount,
    upsertEntry,
    addPlayer,
    finishGame,
    reopenGame,
    refresh,
  }
}
