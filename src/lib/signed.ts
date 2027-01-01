/**
 * Reads a whole number from a half typed field. A minus sign makes the number
 * negative wherever it landed, because the caret may sit after the old value.
 *
 * Returns null while there is nothing to commit: no digits yet, or a signed
 * zero, which has to stay on screen so the next digit keeps its sign.
 */
export function parseSignedDraft(raw: string): number | null {
  const digits = raw.replace(/\D/g, '')
  if (digits === '') return null

  const magnitude = Number(digits)
  if (!raw.includes('-')) return magnitude
  return magnitude === 0 ? null : -magnitude
}
