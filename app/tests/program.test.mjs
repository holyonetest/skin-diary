import test from 'node:test'
import assert from 'node:assert/strict'
import { CompactEncrypt } from 'jose'
import {
  blank,
  approveIntroduction,
  recordIntroductionFeedback,
  adaptationPaused,
  changeMark,
  eveningInfo,
  expires,
  get,
  initial,
  local,
  routine,
  schema,
  setPlan,
  setCollectionStatus,
  shift,
} from '../src/model.ts'
import {
  applyProgram,
  defaultDraft,
  proposeWeek,
  replacementOptions,
  rotationSchedule,
  trialCandidate,
} from '../src/program.ts'
import { careEvents, range, productAssessment, skinAssessment } from '../src/metrics.ts'
import { pack, unpack, validate } from '../src/storage.ts'

const today = local()

test('отметка использования из косметички учитывается при пересборке программы', () => {
  const d = initial()
  const draft = defaultDraft(d, today)
  draft.available = ['P01', 'P05']
  draft.familiar = ['P01', 'P05']
  applyProgram(d, { ...draft, mode: 'rotation' }, today)
  assert.deepEqual(setCollectionStatus(d, ['P02', 'P03'], 'В уходе', today), { changed: 2, blocked: [] })
  const next = defaultDraft(d, today)
  assert.ok(next.available.includes('P02'))
  assert.ok(next.familiar.includes('P02'))
  assert.ok(next.available.includes('P03'))
  assert.ok(!next.familiar.includes('P03'))
  assert.equal(next.activeChoice, undefined)
})

test('проверенное средство можно включить до даты очереди, даже если исходный план содержит только базу', () => {
  const d = initial(),
    program = applyProgram(d, { ...defaultDraft(d, today), mode: 'rotation' }, today)
  const first = program.introductions[0]
  assert.ok(approveIntroduction(d, program.id, first.id, today, true))
  assert.ok(routine(d, today, 1).shown.includes(first.id))
  assert.equal(approveIntroduction(d, program.id, program.introductions[1].id, today, true), false)
  validate(schema.parse(d), {})
})

test('выбран один активный вечер с проверенной упаковкой и фиксированной частотой', () => {
  const d = initial(),
    p = get(d, 'P12')
  const draft = {
    ...defaultDraft(d, today),
    mode: 'rotation',
    activeChoice: { id: p.id, version: p.version, ready: true, confirmed: true, frequency: 2 },
  }
  const proposal = rotationSchedule(d, draft, today)
  assert.deepEqual(
    proposal.periods
      .filter((x) => x.ids.includes(p.id))
      .slice(0, 2)
      .map((x) => [x.date, x.period]),
    [
      [today, 1],
      [shift(today, 3), 1],
    ],
  )
  for (const period of proposal.periods.filter((x) => x.ids.includes(p.id)))
    assert.deepEqual(period.ids, ['P01', 'P12', 'P05'])
  const program = applyProgram(d, draft, today)
  assert.ok(routine(d, today, 1).shown.includes('P12'))
  assert.ok(!routine(d, today, 0).shown.includes('P12'))
  d.days[today] = { skin: { feel: [5] } }
  assert.ok(!routine(d, shift(today, 3), 1).shown.includes('P12'))
  validate(schema.parse(d), {})
})

test('новый выбранный актив можно включить после проверки, расписание соблюдает выбранную частоту', () => {
  const d = initial(),
    p = get(d, 'P12')
  const draft = {
    ...defaultDraft(d, today),
    mode: 'rotation',
    activeChoice: { id: p.id, version: p.version, ready: false, confirmed: true, frequency: 1 },
  }
  const program = applyProgram(d, draft, today)
  const intro = program.introductions.find((i) => i.id === 'P12')
  assert.ok(intro && !routine(d, intro.first, 1).shown.includes('P12'))
  assert.ok(approveIntroduction(d, program.id, p.id, today, true))
  assert.ok(routine(d, today, 1).shown.includes('P12'))
  assert.ok(routine(d, shift(today, 7), 1).shown.includes('P12'))
  assert.ok(!routine(d, shift(today, 1), 1).shown.includes('P12'))
  validate(schema.parse(d), {})
})

test('анализ по фактам считает покрытие и совпадения без дублирования двух применений за день', () => {
  const d = initial(),
    first = shift(today, -14)
  for (let i = -14; i < 14; i++)
    d.days[shift(first, i)] = { skin: { newSpots: i < 0 ? 2 : 1, feel: [i === 1 ? 4 : 0] } }
  const state = routine(d, first, 1).state
  state.plan = ['P08']
  changeMark(state, 'P08', true)
  d.days[first].am = structuredClone(state)
  d.days[first].pm = state
  const report = productAssessment(d, 'P08', today)
  assert.equal(report.uses, 1)
  assert.equal(report.observed, 3)
  assert.equal(report.reactions.length, 1)
  assert.equal(report.diff.delta, -7)
  assert.equal(skinAssessment(d, first, shift(first, 13)).recorded, 14)
  assert.equal(productAssessment(d, 'P07', today).first, undefined)
})

test('реакция после знакомства меняет только будущие предложения и исключает отложенное средство', () => {
  const d = initial()
  const program = applyProgram(d, { ...defaultDraft(d, today), mode: 'rotation' }, today)
  const first = program.introductions[0]
  assert.ok(approveIntroduction(d, program.id, first.id, first.first))
  const s = routine(d, first.first, 1).state
  changeMark(s, first.id, true, get(d, first.id).version)
  d.days[first.first] = { pm: s, skin: { feel: [4] } }
  assert.ok(adaptationPaused(d, first.first))
  assert.ok(recordIntroductionFeedback(d, program.id, first.id, first.first, 'discomfort'))
  assert.equal(get(d, first.id).status, 'Отложены')
  assert.ok(routine(d, first.first, 1).actual.some((p) => p.id === first.id))
  const second = program.introductions[1]
  assert.equal(approveIntroduction(d, program.id, second.id, second.first), false)
  d.days[shift(first.first, 1)] = { skin: { feel: [0] } }
  assert.ok(!adaptationPaused(d, second.first))
  assert.ok(approveIntroduction(d, program.id, second.id, second.first))
  for (let i = 1; i < 30; i++) assert.ok(!routine(d, shift(first.first, i), 1).shown.includes(first.id))
  validate(schema.parse(d), {})
})

test('умная программа охватывает адвент, разносит знакомства и чередует средства после подтверждения', async () => {
  const d = initial()
  const draft = { ...defaultDraft(d, today), mode: 'rotation' }
  const rotation = rotationSchedule(d, draft, today)
  assert.equal(rotation.introductions.length, 9)
  assert.equal(rotation.periods.length, rotation.weeks * 14)
  assert.deepEqual(rotation.introductions.map((i) => i.id).slice(0, 7), [
    'P08',
    'P07',
    'P11',
    'P09',
    'P17',
    'P16',
    'P10',
  ])
  assert.ok(
    rotation.periods.every((p) =>
      p.ids.every((id) => !get(d, id).retinoid && id !== 'P04' && id !== 'P13'),
    ),
  )
  for (const intro of rotation.introductions)
    assert.ok(rotation.periods.some((p) => p.date === intro.first && p.ids.includes(intro.id)))
  const program = applyProgram(d, draft, today)
  const first = program.introductions[0],
    second = program.introductions[1]
  assert.equal(approveIntroduction(d, program.id, first.id, today), false)
  assert.deepEqual(routine(d, first.first, 1).pending, ['P08'])
  assert.ok(!routine(d, first.first, 1).shown.includes('P08'))
  assert.equal(approveIntroduction(d, program.id, first.id, first.first), true)
  assert.ok(routine(d, first.first, 1).shown.includes('P08'))
  assert.ok(routine(d, shift(first.first, -1), 1).shown.every((id) => id !== 'P08'))
  assert.equal(approveIntroduction(d, program.id, second.id, second.first), true)
  assert.ok(routine(d, second.first, 0).shown.includes('P07'))
  assert.ok(rotation.periods.filter((p) => p.date > second.first && p.ids.includes('P08')).length > 1)
  d.days[second.first] = { skin: { feel: [6] } }
  assert.ok(!routine(d, second.first, 0).shown.includes('P07'))
  const restored = (
    await unpack(await pack(d, 'long synthetic password', false, false), 'long synthetic password')
  ).diary
  validate(restored, {})
  assert.equal(restored.programs[0].introductions[0].approved, first.first)
})

test('знакомая коллекция чередуется, маски без длительности и активы требуют отдельного подтверждения', () => {
  const d = initial()
  const draft = { ...defaultDraft(d, today), mode: 'rotation' }
  draft.familiar = [...draft.available]
  const rotation = rotationSchedule(d, draft, today)
  assert.deepEqual(
    rotation.introductions.map((i) => i.id),
    ['P09', 'P17'],
  )
  const familiarInTwoWeeks = new Set(rotation.periods.slice(0, 28).flatMap((p) => p.ids))
  for (const id of ['P02', 'P06', 'P07', 'P08', 'P10', 'P11', 'P16'])
    assert.ok(familiarInTwoWeeks.has(id), id)
  assert.ok(!familiarInTwoWeeks.has('P12'))
  const program = applyProgram(d, draft, today)
  const mask = program.introductions[0]
  assert.equal(approveIntroduction(d, program.id, mask.id, mask.first), false)
  get(d, mask.id).seconds = 600
  assert.equal(approveIntroduction(d, program.id, mask.id, mask.first), true)
})

test('недельная программа использует известные средства, роли и объяснения', () => {
  const d = initial()
  const draft = defaultDraft(d, today)
  draft.familiar.push('P02', 'P06', 'P08', 'P03', 'P12', 'P13', 'P18')
  const week = proposeWeek(d, draft, today)
  assert.equal(week.length, 14)
  for (const p of week) {
    assert.ok(p.ids.includes('P01') && p.ids.includes('P05'))
    assert.ok(p.ids.every((id) => !get(d, id).retinoid && id !== 'P13' && id !== 'P04'))
    assert.ok(p.ids.every((id) => p.reasons[id]))
    assert.ok(!p.ids.some((id) => get(d, id).kind === 10))
  }
  assert.deepEqual(week.find((p) => p.date === shift(today, 1) && p.period === 1).ids, [
    'P01',
    'P08',
    'P05',
  ])
  assert.ok(week.some((p) => p.ids.includes('P02')) && week.some((p) => p.ids.includes('P06')))
  applyProgram(d, draft, today)
  validate(schema.parse(d), {})
  assert.deepEqual(routine(d, shift(today, 8), 1).shown, ['P01', 'P08', 'P05'])
})

test('новое средство предлагается один раз только после явного выбора, без автоматического повторения', () => {
  const d = initial()
  const draft = defaultDraft(d, today)
  assert.equal(trialCandidate(d, draft, shift(today, 2)).id, 'P08')
  assert.ok(proposeWeek(d, draft, today).every((p) => !p.ids.includes('P08')))
  draft.trial = 'P08'
  applyProgram(d, draft, today)
  assert.deepEqual(routine(d, shift(today, 2), 1).shown, ['P01', 'P08', 'P05'])
  assert.deepEqual(routine(d, shift(today, 9), 1).shown, ['P01', 'P05'])
  assert.equal(d.plans.filter((p) => p.once && p.programId).length, 1)
  assert.equal(get(d, 'P08').status, 'Новые')
})

test('новая программа сохраняет факты и явные даты, обновляет старую повторяющуюся схему', () => {
  const d = initial()
  setPlan(d, today, 0, false, ['P01'])
  const original = routine(d, today, 0).state
  changeMark(original, 'P01', true, 'тестовая версия')
  d.days[today] = { am: original }
  setPlan(d, shift(today, 1), 0, true, ['P05'])
  setPlan(d, shift(today, 3), 1, false, ['P05'])
  applyProgram(d, defaultDraft(d, today), today)
  assert.deepEqual(d.days[today].am, original)
  assert.deepEqual(routine(d, shift(today, 1), 0).shown, ['P05'])
  assert.deepEqual(routine(d, shift(today, 4), 1).shown, ['P01', 'P05'])
  setPlan(d, shift(today, 4), 1, false, ['P01'])
  assert.deepEqual(routine(d, shift(today, 5), 1).shown, ['P01'])
  assert.equal(d.days[today].am.marks[0].productVersion, 'тестовая версия')
})

test('нельзя подставить активный крем вместо базового, сменить частоту или рекомендовать просроченное средство', () => {
  const d = initial()
  const replacement = { ...blank(crypto.randomUUID()), name: 'Тестовое очищение', kind: 1 }
  const spf = { ...blank(crypto.randomUUID()), name: 'Тестовый SPF', kind: 10 }
  d.products.push(replacement, spf)
  const draft = defaultDraft(d, today)
  draft.familiar.push(replacement.id, spf.id)
  applyProgram(d, draft, today)
  assert.ok(routine(d, today, 0).shown.includes(spf.id))
  get(d, 'P01').status = 'Закончились'
  const tomorrow = routine(d, shift(today, 1), 0)
  assert.ok(tomorrow.shown.includes(replacement.id))
  assert.match(tomorrow.explanations[replacement.id], /Замена/)
  assert.ok(!tomorrow.shown.includes('P01'))
  assert.ok(!routine(d, shift(today, 1), 1).shown.includes(spf.id))
  setPlan(d, today, 1, true, ['P01', 'P12', 'P05'])
  assert.deepEqual(routine(d, today, 1).state.plan, ['P01', 'P12', 'P05'])
})

test('выраженный дискомфорт ставит согласованные дополнения на паузу, уточнение возвращает только известную программу', () => {
  const d = initial()
  const draft = defaultDraft(d, today)
  draft.familiar.push('P08')
  applyProgram(d, draft, today)
  const date = shift(today, 1)
  assert.ok(routine(d, date, 1).shown.includes('P08'))
  d.days[today] = { skin: { feel: [6] } }
  assert.deepEqual(routine(d, date, 1).shown, ['P01', 'P05'])
  assert.match(routine(d, date, 1).notes.join(' '), /паузе/)
  d.days[date] = { skin: { feel: [0] } }
  assert.ok(routine(d, date, 1).shown.includes('P08'))
  get(d, 'P08').version = 'Новая этикетка'
  assert.ok(!routine(d, date, 1).shown.includes('P08'))
})

test('вечер по отметкам и ручная самооценка различаются, история не выдумывает причину', () => {
  const d = initial()
  applyProgram(d, defaultDraft(d, today), today)
  const s = routine(d, today, 1).state
  d.days[today] = { pm: s, skin: { evening: 'short', eveningSource: 'manual', feel: [2] } }
  assert.deepEqual(eveningInfo(d, today), { status: 'short', manual: true, derived: undefined })
  changeMark(s, 'P01', true)
  assert.equal(eveningInfo(d, today).derived, 'partial')
  delete d.days[today].skin.evening
  changeMark(s, 'P05', true)
  assert.equal(range(d, today, 1)[0].evening, 'full')
  assert.ok(careEvents(d, today, today).some((event) => event.title === 'Первое записанное применение'))
})

test('маркировка срока после вскрытия учитывает короткие месяцы', () => {
  const p = { ...blank(crypto.randomUUID()), opened: '2024-01-31', paoMonths: 1, expiry: '2024-03-01' }
  assert.equal(expires(p), '2024-02-29')
})

test('замена по роли исключает пустые, просроченные и активные упаковки, знакомство с новой версией подтверждается заново', () => {
  const d = initial()
  const cream = { ...blank(crypto.randomUUID()), name: 'Тестовый крем', kind: 7 }
  const empty = { ...cream, id: crypto.randomUUID(), remaining: 0 }
  const expired = { ...cream, id: crypto.randomUUID(), expiry: shift(today, -1) }
  d.products.push(cream, empty, expired)
  const draft = defaultDraft(d, today)
  draft.familiar.push(cream.id)
  applyProgram(d, draft, today)
  assert.deepEqual(
    replacementOptions(d, today, get(d, 'P05')).map((p) => p.id),
    [cream.id],
  )
  get(d, 'P05').remaining = 0
  const r = routine(d, today, 1)
  assert.deepEqual(r.shown, ['P01', cream.id])
  changeMark(r.state, cream.id, true)
  d.days[today] = { pm: r.state }
  assert.ok(d.days[today].pm.plan.includes(cream.id))
  cream.version = 'Новая упаковка'
  assert.ok(!defaultDraft(d, today).familiar.includes(cream.id))
  assert.ok(!routine(d, shift(today, 1), 1).shown.includes(cream.id))
  assert.ok(routine(d, today, 1).actual.some((p) => p.id === cream.id))
})

test('знакомый демакияж появляется при отметке макияжа, без неё не входит в неделю', () => {
  const d = initial()
  const remover = { ...blank(crypto.randomUUID()), name: 'Тестовый демакияж', kind: 0 }
  d.products.push(remover)
  const draft = defaultDraft(d, today)
  draft.familiar.push(remover.id)
  applyProgram(d, draft, today)
  assert.deepEqual(routine(d, today, 1).shown, ['P01', 'P05'])
  d.days[today] = { skin: { makeup: true } }
  assert.deepEqual(routine(d, today, 1).shown, [remover.id, 'P01', 'P05'])
  assert.ok(routine(d, today, 1).explanations[remover.id])
  assert.deepEqual(routine(d, today, 0).shown, ['P01', 'P05'])
})

test('новый формат копии сохраняет программу, версия 1 восстанавливается', async () => {
  const d = initial()
  const pass = 'Example longer password'
  applyProgram(d, defaultDraft(d, today), today)
  const restored = (await unpack(await pack(d, pass, false, false), pass)).diary
  assert.equal(restored.programs.length, 1)
  assert.deepEqual(routine(restored, shift(today, 8), 0).shown, ['P01', 'P05'])
  const old = initial()
  old.v = 1
  delete old.programs
  old.days[today] = { skin: { newSpots: 2 } }
  const utf = new TextEncoder()
  const raw = await new CompactEncrypt(
    utf.encode(JSON.stringify({ date: new Date().toISOString(), diary: old, images: {} })),
  )
    .setProtectedHeader({ alg: 'PBES2-HS512+A256KW', enc: 'A256GCM', typ: 'diary-v1' })
    .setKeyManagementParameters({ p2c: 240000 })
    .encrypt(utf.encode(pass))
  const migrated = (await unpack(raw, pass)).diary
  assert.equal(migrated.v, 2)
  assert.deepEqual(migrated.programs, [])
  assert.equal(migrated.days[today].skin.newSpots, 2)
})
