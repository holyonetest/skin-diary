// Одна запись на местную дату. Передавать дни по порядку, включая пустые.
export type Observation = {
  evening?: 'full' | 'short' | 'partial' | 'skipped'
  newSpots?: number | '4+'
}

export function summarize(days: readonly Observation[]) {
  let recorded = 0, minimum = 0, clearDays = 0, exact = true
  let evenings = 0, full = 0, short = 0
  for (const { evening, newSpots } of days) {
    if (evening !== undefined) {
      evenings++
      if (evening === 'full') full++
      if (evening === 'short') short++
    }
    if (newSpots === undefined) continue
    const count = newSpots === '4+' ? 4 : newSpots
    if (!Number.isSafeInteger(count) || count < 0) throw new RangeError('Некорректное число воспалений')
    recorded++
    minimum += count
    if (newSpots === '4+') exact = false
    if (count === 0) clearDays++
  }
  return {
    days: days.length, recorded, minimum: recorded ? minimum : null, exact, clearDays,
    weeklyRate: exact && recorded && recorded >= days.length * 0.8 ? minimum * 7 / recorded : null,
    evenings, full, short, completion: evenings ? (full + short) / evenings : null,
  }
}
