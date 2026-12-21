import {
  eveningInfo,
  events,
  gap,
  get,
  goals,
  placeholder,
  shift,
  stages,
  symptoms,
  type Diary,
  type Skin,
  type Spot,
} from './model.ts'
import { summarize } from './progress.ts'
export function durations(spots: Spot[], start: string, end: string, stage: 0 | 1) {
  const complete: number[] = []
  let open = 0
  for (const s of spots) {
    const log = events(s).filter(([date]) => date <= end)
    const from = log.find(([, value]) => value === stages[stage])?.[0]
    if (!from || from < start || (!stage && s.unknown)) continue
    const to = log.find(([date, value]) => date > from && stages.indexOf(value) > stage)?.[0]
    if (to) complete.push(gap(from, to))
    else open++
  }
  complete.sort((a, b) => a - b)
  const n = complete.length
  return {
    median: n ? (complete[Math.floor((n - 1) / 2)] + complete[Math.floor(n / 2)]) / 2 : null,
    n,
    open,
  }
}
export const range = (d: Diary, start: string, n: number): Skin[] =>
  Array.from({ length: n }, (_, i) => {
    const date = shift(start, i)
    const row = d.days[date]
    return row ? { ...row.skin, evening: eveningInfo(d, date).status } : {}
  })
export const round = (n: number) => Math.round(n * 10) / 10
export function comparison(now: ReturnType<typeof summarize>, past: ReturnType<typeof summarize>) {
  if (now.weeklyRate === null || past.weeklyRate === null) return null
  const delta = now.weeklyRate - past.weeklyRate
  return {
    delta: round(delta),
    percent: past.weeklyRate ? round((delta * 100) / past.weeklyRate) : null,
  }
}
export function cycleWeeks(d: Diary, end: string) {
  if (!d.cycle) return []
  const dates = d.cycles.filter((x) => x <= end).sort()
  return dates.flatMap((x, i) => {
    if (i && gap(dates[i - 1], x) < 7) return []
    const s = summarize(range(d, shift(x, -7), 7))
    return s.weeklyRate === null ? [] : [{ date: x, rate: round(s.weeklyRate), n: s.recorded }]
  })
}

export type CareEvent = { date: string; title: string; detail: string }
export function skinAssessment(d: Diary, start: string, end: string) {
  const dates = Object.keys(d.days)
    .filter((date) => date >= start && date <= end && d.days[date].skin?.feel?.length)
    .sort()
  const frequency = symptoms
    .map((name, i) => ({
      name,
      count: dates.filter((date) => d.days[date].skin!.feel!.includes(i)).length,
    }))
    .filter((s) => s.count)
    .sort((a, b) => b.count - a.count)
  return {
    recorded: dates.length,
    comfort: dates.filter((date) => d.days[date].skin!.feel!.includes(0)).length,
    frequency,
    latest: dates.at(-1),
    days: gap(start, end) + 1,
  }
}
export function productAssessment(d: Diary, id: string, end: string, start?: string) {
  const uses = Object.entries(d.days)
    .filter(
      ([date, row]) =>
        date <= end && [row.am, row.pm].some((s) => s?.marks.some((m) => m.id === id && m.done)),
    )
    .map(([date]) => date)
    .sort()
  const selected = uses.filter((date) => !start || date >= start)
  const observed = new Set(
    selected
      .flatMap((date) => [date, shift(date, 1), shift(date, 2)])
      .filter((date) => date <= end && d.days[date]?.skin?.feel?.length),
  )
  const reactions = [...observed].filter((date) => d.days[date].skin!.feel!.some((i) => i > 0))
  const comfortable = [...observed].filter((date) => d.days[date].skin!.feel!.includes(0))
  const first = uses[0]
  const after = first && gap(first, end) >= 13 ? summarize(range(d, first, 14)) : undefined
  const before = first ? summarize(range(d, shift(first, -14), 14)) : undefined
  const diff = after && before ? comparison(after, before) : null
  const feedback = d.programs
    .flatMap((p) => p.introductions ?? [])
    .filter((i) => i.id === id)
    .flatMap((i) => i.feedback ?? [])
    .filter((f) => f.date <= end && (!start || f.date >= start))
  return {
    first,
    last: uses.at(-1),
    uses: selected.length,
    observed: observed.size,
    reactions,
    comfortable,
    feedback,
    diff,
    before: before?.recorded ?? 0,
    after: after?.recorded ?? 0,
    windowComplete: !!after,
  }
}
export function careEvents(d: Diary, start: string, end: string): CareEvent[] {
  const result: CareEvent[] = []
  function add(date: string, title: string, detail: string) {
    if (date >= start && date <= end) result.push({ date, title, detail })
  }
  for (const program of d.programs) add(program.start, 'Программа ухода', goals[program.goal])
  for (const p of d.products)
    for (const change of p.changes ?? [])
      add(change.date, 'Статус средства', p.name + ' · ' + change.status)
  for (const date of new Set(d.plans.filter((p) => !p.programId).map((p) => p.start)))
    add(date, 'Изменение ручного плана', 'Открыть уход за дату')
  const seen = new Set<string>()
  for (const date of Object.keys(d.days).sort()) {
    if (date > end) break
    const row = d.days[date]
    const applied = [
      ...new Set(
        [row.am, row.pm].flatMap((s) => (s?.marks ?? []).filter((m) => m.done).map((m) => m.id)),
      ),
    ].filter((id) => !placeholder(id))
    const first = applied.filter((id) => !seen.has(id))
    for (const id of applied) seen.add(id)
    if (first.length)
      add(date, 'Первое записанное применение', first.map((id) => get(d, id).name).join(' · '))
    if (applied.length) add(date, 'Факт ухода', applied.map((id) => get(d, id).name).join(' · '))
    if (row.skin?.feel?.length)
      add(date, 'Самочувствие кожи', row.skin.feel.map((i) => symptoms[i]).join(' · '))
  }
  return result.sort((a, b) => b.date.localeCompare(a.date))
}
