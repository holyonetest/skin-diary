import test from 'node:test'
import assert from 'node:assert/strict'
import {
  active,
  initial,
  local,
  shift,
  get,
  routine,
  changeMark,
  schema,
  blank,
  saveProduct,
} from '../src/model.ts'
import {
  startAdaptive,
  syncAdaptive,
  migrateAdaptive,
  blockReason,
  setIncluded,
} from '../src/adaptive.ts'
import { applyProgram, defaultDraft } from '../src/program.ts'
import { validate, pack, unpack } from '../src/storage.ts'
const today = local()
const apply = (d, date, period, id, done = true) => {
  const state = routine(d, date, period).state
  changeMark(state, id, done, get(d, id).version)
  ;(d.days[date] ??= {})[period ? 'pm' : 'am'] = state
  syncAdaptive(d, date)
}
const add = (d, program, product, date = today) => {
  saveProduct(d, product, date)
  program.available.push(product.id)
  syncAdaptive(d, date)
}

test('ежедневный пересчёт без отметок сохраняет чередование и не создаёт фактов', () => {
  const d = initial()
  startAdaptive(d, today, d.products.filter((p) => p.kind !== 11).map((p) => p.id))
  const plan = (date) => [0, 1].map((period) => [...routine(d, date, period).shown])
  const dates = Array.from({ length: 28 }, (_, n) => shift(today, n))
  const expected = dates.map(plan)
  for (const [i, date] of dates.entries()) {
    syncAdaptive(d, date)
    assert.deepEqual(plan(date), expected[i], date)
  }
  assert.equal(Object.keys(d.days).length, 0)
})

test('все имеющиеся проверенные средства сразу распределяются по ролям и дням, без знакомств', () => {
  const d = initial(),
    program = startAdaptive(
      d,
      today,
      d.products.map((p) => p.id),
    )
  assert.equal(program.introductions, undefined)
  assert.ok(routine(d, today, 0).shown.includes('P01'))
  assert.deepEqual(routine(d, today, 1).shown, ['P01', 'P12', 'P05'])
  const week = Array.from({ length: 14 }, (_, i) => [
    routine(d, shift(today, i), 0).shown,
    routine(d, shift(today, i), 1).shown,
  ]).flat(2)
  for (const id of ['P07', 'P08', 'P09', 'P11', 'P16', 'P17']) assert.ok(week.includes(id), id)
  assert.ok(!week.includes('P13'))
  assert.ok(week.includes('P12'))
  apply(d, today, 0, 'P01')
  assert.ok(routine(d, today, 0).shown.includes('P06'))
  setIncluded(d, ['P06'], false, today)
  syncAdaptive(d, today)
  assert.ok(!routine(d, today, 0).shown.includes('P06'))
  assert.ok(routine(d, today, 0).state.marks.some((m) => m.id === 'P01' && m.done))
  apply(d, today, 1, 'P12', false)
  assert.ok(!routine(d, shift(today, 1), 1).shown.some((id) => active(get(d, id))))
  assert.equal(routine(d, today, 1).state.marks[0].done, false)
  validate(schema.parse(d), {})
})

test('новый базовый крем сразу замещает старый, а закончившийся исключается без потери факта', () => {
  const d = initial(),
    id = crypto.randomUUID(),
    program = startAdaptive(d, today, ['P01', 'P05'])
  add(d, program, {
    ...blank(id),
    name: 'Тестовый крем',
    kind: 7,
    version: 'v1',
    instruction: 'Ежедневно',
    weeklyLimit: 7,
  })
  assert.ok(routine(d, today, 0).shown.includes(id))
  assert.ok(!routine(d, today, 0).shown.includes('P05'))
  apply(d, today, 0, id)
  saveProduct(d, { ...get(d, id), status: 'Закончились' }, today)
  syncAdaptive(d, today)
  assert.ok(routine(d, today, 1).shown.includes('P05'))
  assert.ok(routine(d, today, 0).state.marks.some((m) => m.id === id && m.done))
})

test('активы распределены до трёх раз в неделю с интервалами и приоритетом Celimax', () => {
  const d = initial(),
    program = startAdaptive(
      d,
      today,
      d.products.map((p) => p.id),
    ),
    id = crypto.randomUUID()
  assert.equal(blockReason(d, program, get(d, 'P12'), today), '')
  add(d, program, {
    ...blank(id),
    name: 'Тестовый SPF',
    kind: 10,
    instruction: 'Ежедневно',
    weeklyLimit: 7,
  })
  assert.ok(routine(d, today, 0).shown.includes(id))
  const ids = []
  const dates = new Map()
  for (let i = 0; i < 42; i++) {
    const am = routine(d, shift(today, i), 0).shown,
      pm = routine(d, shift(today, i), 1).shown
    const activeIds = pm.filter((id) => active(get(d, id)))
    assert.ok(!am.some((id) => active(get(d, id))))
    assert.equal(activeIds.length, [0, 2, 4].includes(i % 7) ? 1 : 0)
    if (activeIds.length) {
      const activeId = activeIds[0]
      ids.push(activeId)
      dates.set(activeId, [...(dates.get(activeId) ?? []), i])
    }
  }
  assert.ok(ids.filter((id) => id === 'P12').length >= 4)
  assert.ok(ids.filter((id) => id === 'P03').length >= 4)
  for (const id of ['P04', 'P14', 'P15', 'P18']) assert.ok(ids.includes(id))
  for (const [id, occurrences] of dates) {
    const maxGap = ['P03', 'P12'].includes(id) ? 10 : 19
    assert.ok(
      occurrences.slice(1).every((day, i) => day - occurrences[i] <= maxGap),
      id,
    )
  }
  apply(d, today, 1, 'P12')
  d.days[shift(today, 1)] = { skin: { feel: [5] } }
  syncAdaptive(d, shift(today, 1))
  assert.ok(!routine(d, shift(today, 7), 1).shown.some((id) => active(get(d, id))))
  d.careResumedOn = shift(today, 2)
  syncAdaptive(d, shift(today, 2))
  assert.ok(routine(d, shift(today, 7), 1).shown.some((id) => active(get(d, id))))
  assert.deepEqual(d.days[shift(today, 1)].skin.feel, [5])
  validate(schema.parse(d), {})
})

test('миграция старой программы сохраняет исходные отметки, исключает просьбы о знакомстве', () => {
  const d = initial()
  applyProgram(d, { ...defaultDraft(d, today), mode: 'rotation' }, today)
  const state = routine(d, today, 0).state
  changeMark(state, 'P01', true)
  d.days[today] = { am: state }
  assert.ok(migrateAdaptive(d, today))
  assert.equal(migrateAdaptive(d, today), false)
  assert.deepEqual(d.days[today].am, state)
  assert.ok(routine(d, today, 1).shown.includes('P12'))
  validate(schema.parse(d), {})
})

test('новая покупка сразу участвует в программе, ретиналь в составе автоматически считается активом', () => {
  const d = initial(),
    program = startAdaptive(d, today, ['P01', 'P05']),
    id = crypto.randomUUID()
  add(d, program, {
    ...blank(id),
    name: 'Тестовая сыворотка',
    kind: 4,
    version: 'v1',
    inci: 'Aqua, Glycerin',
    instruction: 'По инструкции',
    weeklyLimit: 2,
  })
  assert.ok(routine(d, today, 1).shown.includes(id))
  saveProduct(d, { ...get(d, id), version: 'v2', inci: 'Aqua, Retinal', retinoid: false }, today)
  syncAdaptive(d, today)
  assert.equal(get(d, id).retinoid, true)
  assert.ok(routine(d, today, 1).shown.includes(id))
  assert.equal(blockReason(d, program, get(d, id), today), '')
  validate(schema.parse(d), {})
})

test('массовое добавление 30 средств и быстрое исключение сохраняют историю, паузу и отсутствие упаковки', async () => {
  const d = initial(),
    program = startAdaptive(d, today, ['P01', 'P05'])
  const ids = []
  for (let i = 0; i < 30; i++) {
    const id = crypto.randomUUID()
    ids.push(id)
    saveProduct(
      d,
      {
        ...blank(id),
        name: `Тестовое средство ${i}`,
        kind: 4,
        version: 'v1',
        instruction: 'По инструкции',
        weeklyLimit: 2,
      },
      today,
    )
  }
  saveProduct(d, { ...get(d, ids[0]), status: 'Отложены' }, today)
  saveProduct(d, { ...get(d, ids[1]), status: 'Закончились', remaining: 0 }, today)
  setIncluded(d, [...ids, 'P13'], true, today)
  syncAdaptive(d, today)
  assert.equal(program.available.length, 30)
  assert.ok(!program.available.includes('P13'))
  assert.ok(!program.available.includes(ids[0]) && !program.available.includes(ids[1]))
  apply(d, today, 0, 'P01')
  setIncluded(d, [ids[2], ids[3]], false, today)
  setIncluded(d, [ids[2]], true, today, true)
  syncAdaptive(d, today)
  assert.ok(program.available.includes(ids[2]) && !program.available.includes(ids[3]))
  setIncluded(d, [ids[0]], true, today, true)
  syncAdaptive(d, today)
  assert.ok(program.available.includes(ids[0]) && get(d, ids[0]).status === 'В уходе')
  assert.ok(routine(d, today, 0).state.marks.some((m) => m.id === 'P01' && m.done))
  const restored = await unpack(await pack(d, 'Тестовый пароль', false, false), 'Тестовый пароль')
  assert.deepEqual(restored.diary.programs.at(-1), d.programs.at(-1))
  validate(schema.parse(restored.diary), {})
})

test('старый начатый уход не требует повторной проверки новинки после обновления', () => {
  const d = initial()
  const start = shift(today, -10)
  const draft = {
    ...defaultDraft(d, start),
    available: ['P01', 'P05', 'P08'],
    familiar: ['P01', 'P05'],
    mode: 'rotation',
  }
  const old = applyProgram(d, draft, start)
  const intro = old.introductions.find((i) => i.id === 'P08')
  assert.equal(intro.first, today)
  const previous = routine(d, today, 1)
  assert.ok(previous.pending.includes('P08'))
  changeMark(previous.state, 'P01', true)
  d.days[today] = { pm: previous.state }
  assert.ok(migrateAdaptive(d, today))
  const migrated = routine(d, today, 1)
  assert.ok(migrated.shown.includes('P08'))
  assert.equal(migrated.pending.length, 0)
  assert.ok(migrated.state.marks.some((m) => m.id === 'P01' && m.done))
  assert.ok(old.introductions.some((i) => i.id === 'P08' && !i.approved))
  validate(schema.parse(d), {})
})
