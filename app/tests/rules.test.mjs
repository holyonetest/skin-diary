import test from 'node:test'
import assert from 'node:assert/strict'
import {
  changeMark,
  conflict,
  get,
  initial,
  local,
  original,
  reason,
  retire,
  setCollectionStatus,
  routine,
  setPlan,
  shift,
  onMap,
} from '../src/model.ts'
import { summarize } from '../src/progress.ts'
import { comparison, cycleWeeks, durations } from '../src/metrics.ts'
import { pack, unpack, validate } from '../src/storage.ts'
const date = local(),
  tomorrow = shift(date, 1)
test('18 кодов, пять ретиноидов, никакой выдуманной защиты', () => {
  const d = initial()
  assert.equal(original.length, 18)
  assert.deepEqual(
    original.filter((p) => p.retinoid).map((p) => p.id),
    ['P03', 'P12', 'P14', 'P15', 'P18'],
  )
  assert.deepEqual(routine(d, date, 0).shown, ['wash', 'cream'])
  assert.ok(reason(d, date, 0, get(d, 'P13'), []))
  assert.equal(conflict(get(d, 'P03'), [get(d, 'P06')]), '')
  for (const [a, b] of [
    ['P03', 'P04'],
    ['P02', 'P07'],
    ['P03', 'P16'],
    ['P15', 'P06'],
    ['P18', 'P12'],
  ]) {
    assert.ok(conflict(get(d, a), [get(d, b)]))
    assert.ok(conflict(get(d, b), [get(d, a)]))
  }
})
test('короткий режим и пропуски сохраняют факты без долгов', () => {
  const d = initial()
  setPlan(d, date, 1, true, ['P01', 'P03', 'P05'])
  const s = routine(d, date, 1).state
  d.days[date] = { pm: s }
  changeMark(s, 'P01', true)
  changeMark(s, 'P03', false)
  s.short = true
  assert.deepEqual(routine(d, date, 1).shown, ['P01', 'P05'])
  assert.equal(routine(d, date, 1).done, 1)
  assert.equal(routine(d, date, 1).extras[0].done, false)
  assert.ok(!routine(d, tomorrow, 1).shown.includes('P03'))
})
test('конфликт с фактом P18, истечение срока и изменения прошлой записи', () => {
  const d = initial()
  setPlan(d, date, 1, true, ['P03'])
  const s = routine(d, date, 1).state
  d.days[date] = { pm: s }
  changeMark(s, 'P18', true)
  const r = routine(d, date, 1)
  assert.deepEqual(r.shown, [])
  assert.match(r.notes.join(), /В этом тонере есть ретиналь/)
  setPlan(d, tomorrow, 1, true, ['P03', 'P01'])
  get(d, 'P01').expiry = date
  assert.deepEqual(routine(d, tomorrow, 1).shown, ['P03'])
  d.days[shift(date, -1)] = { skin: { feel: [6] } }
  assert.deepEqual(routine(d, tomorrow, 1).shown, [])
  assert.equal(routine(d, date, 1).actual[0].id, 'P18')
})
test('закончившееся средство исчезает с полки плана без изменения истории', () => {
  const d = initial()
  setPlan(d, date, 0, false, ['P01', 'P05'])
  setPlan(d, tomorrow, 0, true, ['P01', 'P02'])
  const s = routine(d, date, 0).state
  changeMark(s, 'P01', true)
  d.days[date] = { am: s }
  get(d, 'P01').status = 'Закончились'
  retire(d, 'P01', date)
  assert.equal(routine(d, date, 0).actual[0].id, 'P01')
  assert.deepEqual(routine(d, tomorrow, 0).shown, ['P02'])
  assert.deepEqual(routine(d, shift(date, 2), 0).shown, ['P05'])
})
test('массовый статус убирает средства из плана, сохраняет отметки и не меняет чужие статусы', () => {
  const d = initial()
  setPlan(d, date, 0, false, ['P01', 'P02', 'P05'])
  setPlan(d, tomorrow, 1, true, ['P01', 'P05'])
  get(d, 'P02').status = 'Новые'
  const s = routine(d, date, 0).state
  changeMark(s, 'P01', true)
  d.days[date] = { am: s }
  assert.deepEqual(setCollectionStatus(d, ['P01', 'P05'], 'Отложены', date), { changed: 2, blocked: [] })
  assert.equal(get(d, 'P01').status, 'Отложены')
  assert.equal(get(d, 'P05').status, 'Отложены')
  assert.equal(get(d, 'P02').status, 'Новые')
  assert.equal(routine(d, date, 0).actual[0].id, 'P01')
  assert.deepEqual(routine(d, tomorrow, 0).shown, ['P02'])
  assert.deepEqual(routine(d, tomorrow, 1).shown, [])
  assert.deepEqual(setCollectionStatus(d, ['P01', 'P05'], 'Отложены', date), { changed: 0, blocked: [] })
  assert.equal(get(d, 'P01').changes.length, 1)
  get(d, 'P05').remaining = 0
  get(d, 'P02').expiry = shift(date, -1)
  assert.deepEqual(setCollectionStatus(d, ['P01', 'P02', 'P05'], 'В уходе', date), {
    changed: 1,
    blocked: ['P02', 'P05'],
  })
  assert.equal(get(d, 'P01').status, 'В уходе')
  assert.equal(get(d, 'P05').status, 'Отложены')
})
test('11 дней воспаления, 37 дней следа, неизвестное начало и незавершённое наблюдение', () => {
  const d = initial()
  const events = { '2026-01-01': 'Воспаление', '2026-01-12': 'Плоский след', '2026-02-18': 'Исчезло' }
  d.spots = [
    { events, unknown: false },
    { events, unknown: true },
    { events: { '2026-01-04': 'Воспаление' }, unknown: false },
  ]
  assert.deepEqual(durations(d.spots, '2026-01-01', '2026-02-18', 0), { median: 11, n: 1, open: 1 })
  assert.deepEqual(durations(d.spots.slice(0, 1), '2026-01-01', '2026-02-18', 1), {
    median: 37,
    n: 1,
    open: 0,
  })
  assert.equal(onMap(d, '2026-01-01'), 1)
  assert.equal(onMap(d, '2026-01-12'), 0)
})
test('нулевая база, оценка снизу и покрытие цикла', () => {
  const week = (n) => summarize(Array.from({ length: 7 }, (_, i) => ({ newSpots: i ? 0 : n })))
  assert.deepEqual(comparison(week(3), week(0)), { delta: 3, percent: null })
  assert.equal(comparison(week('4+'), week(1)), null)
  const d = initial()
  d.cycles = [date]
  for (let i = 1; i <= 6; i++) d.days[shift(date, -i)] = { skin: { newSpots: 1 } }
  assert.deepEqual(cycleWeeks(d, date), [])
  d.cycle = true
  assert.deepEqual(cycleWeeks(d, date), [{ date, n: 6, rate: 7 }])
})
test('копия без фото и цикла, повреждение, разорванные связи', async () => {
  const d = initial(),
    pass = 'Example password'
  d.cycle = true
  d.cycles = [date]
  d.photos = [{ date, id: crypto.randomUUID(), angle: 0 }]
  d.days[date] = { skin: { newSpots: 0 } }
  const encoded = await pack(d, pass, false, false)
  const restored = (await unpack(encoded, pass)).diary
  assert.equal(restored.days[date].skin.newSpots, 0)
  assert.deepEqual(restored.cycles, [])
  assert.deepEqual(restored.photos, [])
  assert.equal(restored.cycle, false)
  assert.equal(d.photos.length, 1)
  assert.throws(() => validate(d, {}))
  await assert.rejects(unpack(encoded.slice(0, -10), pass))
})
