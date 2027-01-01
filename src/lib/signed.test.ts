import { describe, expect, it } from 'vitest'
import { parseSignedDraft } from './signed'

describe('parseSignedDraft', () => {
  it.each([
    ['13', 13],
    ['125', 125],
    ['0', 0],
    ['-13', -13],
    ['13-', -13],
    ['0-13', -13],
    ['013', 13],
  ])('reads %s as %d', (raw, expected) => {
    expect(parseSignedDraft(raw)).toBe(expected)
  })

  it.each(['', '-', '0-', '-0'])('waits for more input after "%s"', (raw) => {
    expect(parseSignedDraft(raw)).toBeNull()
  })
})
