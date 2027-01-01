/**
 * Card reference tables.
 *
 * Point values are DERIVED from `CARDS` rather than restated. The old app kept
 * a second hand-written copy of the values in its reference text, and that copy
 * drifted: five values were wrong, including E, which had its card count in the
 * points column. Deriving the display removes the possibility.
 */

import { CARDS, CardCode, DOUBLE_CARDS, SINGLE_LETTERS } from './cards'
import { TOTAL_ROUNDS, cardsDealtInRound } from './score'

export interface ValueGroup {
  points: number
  cards: { code: CardCode; copies: number }[]
}

/** Single letters grouped by point value, ascending. For the reference table. */
export function lettersByValue(): ValueGroup[] {
  const groups = new Map<number, ValueGroup>()

  for (const code of SINGLE_LETTERS) {
    const { points, copies } = CARDS[code]
    if (!groups.has(points)) groups.set(points, { points, cards: [] })
    groups.get(points)!.cards.push({ code, copies })
  }

  return [...groups.values()].sort((a, b) => a.points - b.points)
}

/** The five two-letter cards, ascending by value. */
export function doubleCardReference(): { code: CardCode; points: number; copies: number }[] {
  return DOUBLE_CARDS.map((code) => ({
    code,
    points: CARDS[code].points,
    copies: CARDS[code].copies,
  })).sort((a, b) => a.points - b.points)
}

/** Cards dealt per round, for the round header. Round 1 deals 3, round 8 deals 10. */
export function roundSchedule(): { round: number; cards: number }[] {
  return Array.from({ length: TOTAL_ROUNDS }, (_, i) => ({
    round: i + 1,
    cards: cardsDealtInRound(i + 1),
  }))
}
