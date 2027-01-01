import { TOTAL_ROUNDS } from '@/lib/score'

/**
 * Which round this phone was looking at. It is view state, not score data, so it
 * stays out of IndexedDB and never syncs. Storage can be blocked or full, and
 * neither may break the game.
 */

const key = (gameId: string) => `quiddler:round:${gameId}`

export function loadRound(gameId: string): number {
  try {
    const round = Number(localStorage.getItem(key(gameId)))
    return Number.isInteger(round) && round >= 1 && round <= TOTAL_ROUNDS ? round : 1
  } catch {
    return 1
  }
}

export function saveRound(gameId: string, round: number): void {
  try {
    localStorage.setItem(key(gameId), String(round))
  } catch {
    // The round is a convenience. Starting at round 1 next time is acceptable.
  }
}
