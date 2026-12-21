import test from 'node:test'
import assert from 'node:assert/strict'
import { summarize } from '../src/progress.ts'

test('Пропуски не равны нулю', () => {
  const s = summarize([1, 0, undefined, 2, undefined, 0, 1].map(newSpots => ({ newSpots })))
  assert.deepEqual([s.minimum, s.recorded, s.clearDays, s.weeklyRate], [4, 5, 2, null])
  assert.equal(summarize([{}]).minimum, null)
})
test('Короткий вечер засчитывается, пустая дата исключается', () => {
  const s = summarize([{evening:'full'}, {evening:'short'}, {evening:'partial'}, {evening:'skipped'}, {}, {}, {}])
  assert.deepEqual([s.completion, s.evenings, s.days], [0.5, 4, 7])
})
test('4+ даёт только нижнюю границу', () => {
  const s = summarize([{newSpots:'4+'}, {newSpots:2}])
  assert.deepEqual([s.minimum, s.exact, s.weeklyRate], [6, false, null])
})
test('При покрытии 80% доступна недельная частота', () => {
  assert.equal(summarize([{newSpots:1},{newSpots:2},{newSpots:1},{newSpots:0},{}]).weeklyRate, 7)
})
