import { z } from 'zod'
import catalog from './catalog.json' with { type: 'json' }

z.config({ jitless: true })
export const pad = (n: number) => String(n).padStart(2, '0')
export const local = (d = new Date()) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
export const clock = (d = new Date()) => pad(d.getHours()) + ':' + pad(d.getMinutes())
export const dateOf = (key: string) => new Date(key + 'T12:00:00')
export function shift(key: string, n: number) {
  const d = dateOf(key)
  d.setDate(d.getDate() + n)
  return local(d)
}
export function weekStart(date: string) {
  return shift(date, -((dateOf(date).getDay() + 6) % 7))
}
export const gap = (a: string, b: string) => Math.round((+dateOf(b) - +dateOf(a)) / 86400000)
export const display = (
  key: string,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' },
) => dateOf(key).toLocaleDateString('ru-RU', opts)
export const names = ['Утро', 'Вечер'] as const
export type Period = 0 | 1
export const evenings = { full: 'Полный', short: 'Короткий', partial: 'Частичный', skipped: 'Пропущен' }
export const symptoms = [
  'Комфортно',
  'Сухость',
  'Стянутость',
  'Покраснение',
  'Зуд',
  'Жжение',
  'Сильное жжение',
  'Шелушение',
  'Сильное шелушение',
  'Глубокая боль',
  'Новые рубцы',
  'Стойкие изменения',
]
export const angles = ['Прямо', 'Слева', 'Справа', 'Лоб', 'Нос', 'Левая щека', 'Правая щека']
export const zones = [
  'Лоб',
  'Правый висок',
  'Левый висок',
  'Правая щека',
  'Левая щека',
  'Нос',
  'Подбородок',
  'Вокруг рта',
  'Вокруг глаз',
]
export const stages = ['Воспаление', 'Плоский след', 'Исчезло'] as const
export const statuses = ['В уходе', 'Новые', 'Отложены', 'Закончились'] as const
export const kinds = [
  'Демакияж',
  'Очищение',
  'Отшелушивание',
  'Тонизирование',
  'Сыворотка',
  'Маска',
  'Уход за глазами',
  'Увлажнение',
  'Локальный уход',
  'Ночная маска',
  'Защита SPF',
  'Уход за волосами',
] as const
const day = z.iso.date(),
  time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  uid = z.uuid()
const pid = z.string().regex(/^(P(0[1-9]|1[0-8])|[0-9a-f-]{36}|wash|cream|remove)$/)
const text = z.string().max(20000),
  idx = (max: number) => z.int().min(0).max(max)
const product = z.strictObject({
  id: pid,
  name: text.min(1),
  kind: idx(kinds.length - 1),
  area: text,
  components: text,
  instruction: text,
  link: z.union([z.literal(''), z.url({ protocol: /^https$/ })]),
  inci: text,
  version: text,
  source: text,
  verified: day.optional(),
  difference: text,
  status: z.enum(statuses),
  opened: day.optional(),
  expiry: day.optional(),
  paoMonths: z.int().min(1).max(60).optional(),
  remaining: idx(100).optional(),
  changes: z.array(z.strictObject({ date: day, status: z.enum(statuses) })).optional(),
  note: text,
  retinoid: z.boolean(),
  seconds: idx(43200),
  weeklyLimit: z.int().min(1).max(7).optional(),
  preferredPeriod: idx(1).optional(),
  imageId: uid.optional(),
})
export type Product = z.infer<typeof product>
export function blank(id: string): Product {
  return {
    id,
    name: '',
    kind: 4,
    area: 'Лицо',
    components: '',
    instruction: '',
    link: '',
    inci: '',
    version: '',
    source: '',
    difference: '',
    status: 'Новые',
    note: '',
    retinoid: false,
    seconds: 0,
  }
}
const group = [1, 3, 4, 2, 7, 6, 3, 4, 5, 8, 4, 7, 11, 8, 6, 9, 6, 3]
export const original = catalog.map((p, i): Product => ({
  ...blank(p.id),
  ...p,
  kind: group[i],
  area: group[i] === 6 ? 'Вокруг глаз' : i === 12 ? 'Волосы' : i === 13 ? 'Шея и овал лица' : 'Лицо',
  retinoid: [3, 12, 14, 15, 18].includes(i + 1),
  version: 'Обзор 20.12.2026',
  source: p.link.includes('hollyshop')
    ? 'Календарь Hollyshop'
    : p.link
      ? 'Страница бренда'
      : 'Карточка продавца',
}))
const generic = [
  ['remove', 'Если был макияж'],
  ['wash', 'Привычное средство для умывания'],
  ['cream', 'Привычный крем'],
].map(([id, name], i): Product => ({
  ...blank(id),
  name,
  kind: [0, 1, 7][i],
  status: 'В уходе',
  instruction: [
    'Сними макияж привычным средством.',
    'Мягко умойся и смой средство водой.',
    'Нанеси привычный крем, если хочется увлажнения.',
  ][i],
}))
export const placeholder = (id: string) => generic.some((x) => x.id === id)
const mark = z.strictObject({
  id: pid,
  done: z.boolean(),
  at: z.iso.datetime(),
  zone: text,
  offset: z.int(),
  extra: z.boolean(),
  productVersion: text.optional(),
})
const distinct = <T>(a: T[]) => new Set(a).size === a.length
const ids = z.array(pid).refine(distinct)
const session = z.strictObject({
  version: uid.optional(),
  plan: ids,
  productVersions: z.record(pid, text).optional(),
  reasons: z.record(pid, text).optional(),
  short: z.boolean(),
  marks: z.array(mark).refine((a) => distinct(a.map((m) => m.id))),
})
const skin = z.strictObject({
  newSpots: z.union([idx(9999), z.literal('4+')]).optional(),
  evening: z.enum(['full', 'short', 'partial', 'skipped']).optional(),
  eveningSource: z.enum(['manual', 'marks']).optional(),
  feel: z.array(idx(symptoms.length - 1)).optional(),
  sleep: z.number().min(0).max(24).optional(),
  stress: idx(10).optional(),
  touch: idx(10).optional(),
  makeup: z.boolean().optional(),
  red: idx(10).optional(),
  note: text.optional(),
})
const entry = z.strictObject({ am: session.optional(), pm: session.optional(), skin: skin.optional() })
const plan = z.strictObject({
  id: uid,
  start: day,
  period: idx(1),
  once: z.boolean(),
  ids,
  programId: uid.optional(),
  weekday: idx(6).optional(),
  reasons: z.record(pid, text).optional(),
  productVersions: z.record(pid, text).optional(),
  productKinds: z.record(pid, idx(kinds.length - 1)).optional(),
})
export const goals = [
  'Сбалансированный',
  'Увлажнение и комфорт',
  'Уход за глазами',
  'Минимум шагов',
] as const
const program = z.strictObject({
  id: uid,
  start: day,
  created: z.iso.datetime(),
  goal: idx(goals.length - 1),
  available: ids,
  familiar: ids,
  familiarVersions: z.record(pid, text).optional(),
  familiarKinds: z.record(pid, idx(kinds.length - 1)).optional(),
  trial: pid.optional(),
  mode: z.enum(['rotation', 'adaptive']).optional(),
  strategy: z.enum(['automatic', 'conditional', 'regular', 'balanced']).optional(),
  activeChoice: z
    .strictObject({
      id: pid,
      version: text,
      frequency: z.union([z.literal(1), z.literal(2)]),
      ready: z.boolean(),
      confirmed: z.boolean(),
    })
    .optional(),
  end: day.optional(),
  introductions: z
    .array(
      z.strictObject({
        id: pid,
        testStart: day,
        first: day,
        version: text,
        kind: idx(kinds.length - 1),
        approved: day.optional(),
        feedback: z
          .array(z.strictObject({ date: day, result: z.enum(['comfortable', 'discomfort']) }))
          .optional(),
      }),
    )
    .optional(),
})
const spot = z.strictObject({
  id: uid,
  zone: idx(zones.length - 1),
  unknown: z.boolean(),
  events: z.record(day, z.enum(stages)),
})
const photo = z.strictObject({ id: uid, date: day, angle: idx(angles.length - 1) })
export const schema = z.preprocess(
  (value) => {
    if (value && typeof value === 'object' && 'v' in value && value.v === 1)
      return { ...value, v: 2, programs: [] }
    return value
  },
  z.strictObject({
    v: z.literal(2),
    name: text,
    started: z.boolean(),
    evening: time,
    morning: time.optional(),
    careResumedOn: day.optional(),
    reminder: time.optional(),
    pause: z.boolean(),
    photoReminder: z.boolean().optional(),
    cycle: z.boolean(),
    cycles: z.array(day).refine(distinct),
    products: z.array(product),
    plans: z.array(plan),
    programs: z.array(program),
    days: z.record(day, entry),
    spots: z.array(spot),
    photos: z.array(photo),
  }),
)
export type Diary = z.infer<typeof schema>
export type Skin = z.infer<typeof skin>
export type Session = z.infer<typeof session>
export type Spot = z.infer<typeof spot>
export type Photo = z.infer<typeof photo>
export type Program = z.infer<typeof program>
export type Introduction = NonNullable<Program['introductions']>[number]
export type ActiveChoice = NonNullable<Program['activeChoice']>
export function selectedActive(program: Pick<Program, 'activeChoice' | 'available'>, p: Product) {
  return (
    active(p) &&
    !!program.activeChoice?.confirmed &&
    program.activeChoice.id === p.id &&
    program.activeChoice.version === p.version &&
    program.available.includes(p.id)
  )
}
export type PlanRecord = z.infer<typeof plan>
export function initial(): Diary {
  return {
    v: 2,
    name: '',
    started: false,
    evening: '18:00',
    morning: '08:00',
    pause: false,
    cycle: false,
    cycles: [],
    products: structuredClone(original),
    plans: [],
    programs: [],
    days: {},
    spots: [],
    photos: [],
  }
}
export const get = (d: Diary, id: string) =>
  generic.find((p) => p.id === id) ?? d.products.find((p) => p.id === id)!
export const key = (p: Period) => (p ? 'pm' : 'am')
export const label = (p: Product) => kinds[p.kind]
export function directions(p: Product) {
  // В старых дневниках сохранены подсказки первого ручного планировщика.
  if (p.id === 'P03' && p.instruction === 'Активный вечер, вне век, только при ручном выборе')
    return 'Используй вечером по инструкции, избегая области век.'
  if (p.id === 'P12' && p.instruction === 'Весь продукт считать ретиноидным. Альтернатива P03')
    return 'Используй обе части крема по инструкции. Сегодня это единственный шаг с ретиноидом.'
  if (p.id === 'P15' && p.instruction === 'Для век, отдельно от P06')
    return 'Для области век. Сегодня крем заменяет роллер для глаз.'
  return p.instruction
}
export const active = (p: Product) => p.retinoid || p.kind === 2
export const base = (p: Product) => [0, 1, 7].includes(p.kind) && !active(p)
export const stepOrder = (p: Product) => (p.kind === 7 && active(p) ? 4.5 : p.kind)
export function expires(p: Product) {
  if (!p.opened || !p.paoMonths) return p.expiry
  const date = dateOf(p.opened)
  const day = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + p.paoMonths)
  const max = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(day, max))
  const pao = local(date)
  return p.expiry && p.expiry < pao ? p.expiry : pao
}
export const caution =
  'При беременности и планировании исключи ретиноиды. При кормлении обсуди их с врачом. Не меняй назначения врача без консультации.'
const makeupReason = 'Ты отметила макияж. Предлагаю сначала снять его привычным способом.'
export function removeMakeupPlan(s: Session) {
  s.plan = s.plan.filter(
    (id) =>
      !((id === 'remove' || s.reasons?.[id] === makeupReason) && !s.marks.some((m) => m.id === id)),
  )
}
export const trouble = (s?: Skin) => s?.feel?.some((i) => [6, 8].includes(i))
export const doctor = (s?: Skin) => s?.feel?.some((i) => i >= 9)
export const warning =
  'При сильном или стойком раздражении, глубоких болезненных элементах, новых рубцах или стойких изменениях обратись к дерматологу.'
export function latestFeel(d: Diary, date: string) {
  const latest = Object.keys(d.days)
    .filter(
      (x) =>
        x <= date &&
        (!d.careResumedOn || d.careResumedOn > date || x > d.careResumedOn) &&
        d.days[x].skin?.feel?.length,
    )
    .sort()
    .at(-1)
  return latest ? d.days[latest].skin : undefined
}
export function adaptationPaused(d: Diary, date: string) {
  const latest = Object.keys(d.days)
    .filter(
      (x) =>
        x <= date &&
        (!d.careResumedOn || d.careResumedOn > date || x > d.careResumedOn) &&
        d.days[x].skin?.feel?.length,
    )
    .sort()
    .at(-1)
  const feel = latest ? d.days[latest].skin?.feel : undefined
  if (feel?.some((i) => [3, 4, 5, 6, 7, 8, 9, 10, 11].includes(i))) return true
  const negative = d.programs
    .flatMap((p) => p.introductions ?? [])
    .flatMap((i) => i.feedback ?? [])
    .filter(
      (f) =>
        f.result === 'discomfort' &&
        f.date <= date &&
        (!d.careResumedOn || d.careResumedOn > date || f.date > d.careResumedOn),
    )
    .map((f) => f.date)
    .sort()
    .at(-1)
  return !!negative && (!latest || latest <= negative || !feel?.includes(0))
}
export function introducedUse(d: Diary, intro: Introduction, date: string) {
  return (
    !!intro.approved &&
    Object.entries(d.days).some(
      ([day, row]) =>
        day >= intro.approved! &&
        day <= date &&
        [row.am, row.pm].some((s) =>
          s?.marks.some(
            (m) =>
              m.id === intro.id && m.done && (!m.productVersion || m.productVersion === intro.version),
          ),
        ),
    )
  )
}
export function introductionNeedsReview(d: Diary, intro: Introduction, date: string) {
  if (!intro.approved) return false
  const uses = Object.keys(d.days)
    .filter(
      (day) =>
        day >= intro.approved! &&
        day <= date &&
        [d.days[day].am, d.days[day].pm].some((s) =>
          s?.marks.some(
            (m) =>
              m.id === intro.id && m.done && (!m.productVersion || m.productVersion === intro.version),
          ),
        ),
    )
    .sort()
  if (!uses.length) return false
  const lastFeedback = intro.feedback?.at(-1)?.date
  return Object.entries(d.days).some(
    ([day, row]) =>
      day <= date &&
      (!lastFeedback || day > lastFeedback) &&
      gap(uses[0], day) <= 14 &&
      row.skin?.feel?.some((i) => [1, 2, 3, 4, 5, 6, 7, 8].includes(i)) &&
      uses.some((use) => use <= day && gap(use, day) <= 3),
  )
}
export function recordIntroductionFeedback(
  d: Diary,
  programId: string,
  id: string,
  date: string,
  result: 'comfortable' | 'discomfort',
) {
  const program = currentProgram(d, date),
    intro = program?.introductions?.find(
      (i) => i.id === id && (program.mode !== 'adaptive' || i.version === get(d, id).version),
    )
  if (
    !program ||
    program.id !== programId ||
    !intro ||
    date < intro.testStart ||
    get(d, id).version !== intro.version ||
    (result === 'comfortable' && !introducedUse(d, intro, date))
  )
    return false
  if (intro.feedback?.some((f) => f.date === date && f.result === result)) return false
  ;(intro.feedback ??= []).push({ date, result })
  if (result === 'discomfort') {
    const p = get(d, id)
    if (p.status !== 'Закончились' && p.status !== 'Отложены') {
      p.status = 'Отложены'
      ;(p.changes ??= []).push({ date, status: p.status })
    }
  }
  return true
}
export function conflict(p: Product, others: Product[]) {
  for (const q of others) {
    if (q.id === p.id) continue
    const pair = (a: string, b: string) => [p.id, q.id].includes(a) && [p.id, q.id].includes(b)
    if (p.retinoid && q.retinoid)
      return q.id === 'P18'
        ? 'В этом тонере есть ретиналь. Сегодня оставим второй ретиноид на другой день.'
        : 'По правилам дневника два ретиноида лучше разнести по вечерам.'
    if (
      (p.retinoid && (q.kind === 2 || q.id === 'P16')) ||
      (q.retinoid && (p.kind === 2 || p.id === 'P16'))
    )
      return 'Для отшелушивания и ночной маски выбери вечер без ретиноида.'
    if (pair('P02', 'P07')) return 'Тоник и пэды заменяют друг друга.'
    if (pair('P06', 'P15')) return 'Выбери одно средство для век.'
  }
  return ''
}
export function reason(d: Diary, date: string, period: Period, p: Product, others: Product[]) {
  if (p.kind === 11 || /(волос|hair)/i.test(p.area))
    return 'Средство для волос не входит в план для лица.'
  const expiry = expires(p)
  if (expiry && expiry < date) return 'Срок годности истёк.'
  if (['Закончились', 'Отложены'].includes(p.status)) return 'Средство в категории «' + p.status + '».'
  if (p.remaining === 0) return 'Средство закончилось.'
  if (active(p)) {
    if (trouble(latestFeel(d, date))) return 'При дискомфорте оставь переносимую базу. ' + warning
    if (!period) return 'Для этого шага предусмотрен отдельный вечер.'
  }
  if (!period && p.id === 'P16') return 'Это ночная маска.'
  if (period && p.kind === 10) return 'Защита от солнца входит в утренний план.'
  return conflict(p, others)
}
export function currentProgram(d: Diary, date: string) {
  return d.programs
    .filter((p) => p.start <= date)
    .sort((a, b) => a.start.localeCompare(b.start))
    .at(-1)
}
export function introductionReason(
  d: Diary,
  program: Program,
  intro: Introduction,
  date: string,
  alreadyTested = false,
) {
  const p = get(d, intro.id)
  if (
    !p ||
    p.version !== intro.version ||
    p.kind !== intro.kind ||
    (active(p) && !selectedActive(program, p))
  )
    return 'Нужно заново подтвердить версию и роль средства.'
  if (!alreadyTested && date < intro.first)
    return 'Знакомство предусмотрено с ' + display(intro.first) + '.'
  if (adaptationPaused(d, date))
    return 'Знакомство на паузе до новой записи о комфортном состоянии кожи.'
  if (
    d.programs
      .flatMap((p) => p.introductions ?? [])
      .some((q) => q.id !== intro.id && q.approved && Math.abs(gap(q.approved, date)) < 7)
  )
    return 'Оставь неделю между подтверждениями новых средств.'
  if (['P09', 'P17'].includes(p.id) && !p.seconds)
    return 'Укажи длительность по инструкции в карточке средства.'
  return reason(d, date, active(p) ? 1 : p.kind === 3 || p.kind === 6 ? 0 : 1, p, [])
}
export function approveIntroduction(
  d: Diary,
  programId: string,
  id: string,
  date: string,
  alreadyTested = false,
) {
  const program = currentProgram(d, date)
  const intro = program?.introductions?.find((i) => i.id === id)
  if (
    !program ||
    program.id !== programId ||
    !intro ||
    intro.approved ||
    introductionReason(d, program, intro, date, alreadyTested)
  )
    return false
  intro.approved = date
  if (date < intro.testStart) intro.testStart = date
  if (date < intro.first) intro.first = date
  get(d, id).status = 'В уходе'
  const product = get(d, id)
  const period: Period = active(product) ? 1 : product.kind === 3 || product.kind === 6 ? 0 : 1
  // Use the nearest unstarted day if confirmation occurred before or after its original slot.
  if (program.mode === 'rotation') {
    const future = d.plans
      .filter((p) => p.programId === program.id && p.once && p.period === period && p.start >= date)
      .sort((a, b) => a.start.localeCompare(b.start))
    const next = future.find((p) => p.ids.includes(id))
    const target = future.find(
      (p) =>
        !d.days[p.start]?.[key(period)]?.marks.length &&
        !d.days[p.start]?.[key(period)]?.short &&
        scheduled(d, p.start, period)?.id === p.id &&
        (active(product) ||
          !d.plans.some(
            (q) =>
              q.programId === program.id &&
              q.once &&
              q.start === p.start &&
              q.ids.some((i) => active(get(d, i))),
          )),
    )
    if (
      target &&
      (!next || target.start < next.start) &&
      (!active(product) || !next || gap(target.start, next.start) >= 3)
    ) {
      target.ids = [...target.ids.filter((i) => base(get(d, i)) || get(d, i).kind === 10), id].sort(
        (a, b) => stepOrder(get(d, a)) - stepOrder(get(d, b)),
      )
      target.reasons = {
        ...target.reasons,
        [id]: 'Проверка подтверждена. Ближайший свободный период знакомства.',
      }
      target.productVersions = { ...target.productVersions, [id]: product.version }
      target.productKinds = { ...target.productKinds, [id]: product.kind }
      const saved = d.days[target.start]?.[key(period)]
      if (saved && !saved.marks.length && !saved.short) delete d.days[target.start][key(period)]
    }
    if (active(product) && target && program.activeChoice) {
      const anchor = target.start
      for (const row of future) {
        if (
          d.days[row.start]?.[key(period)]?.marks.length ||
          d.days[row.start]?.[key(period)]?.short ||
          scheduled(d, row.start, period)?.id !== row.id
        )
          continue
        const offset = gap(anchor, row.start)
        const fits =
          offset >= 0 &&
          (offset % 7 === 0 || (program.activeChoice.frequency === 2 && offset % 7 === 3)) &&
          !program.introductions?.some((i) => i.id !== id && i.first === row.start)
        if (fits) {
          row.ids = [...row.ids.filter((i) => base(get(d, i)) || get(d, i).kind === 10), id].sort(
            (a, b) => stepOrder(get(d, a)) - stepOrder(get(d, b)),
          )
          row.reasons = {
            ...row.reasons,
            [id]: 'Согласованный активный вечер после подтверждения переносимости.',
          }
          row.productVersions = { ...row.productVersions, [id]: product.version }
          row.productKinds = { ...row.productKinds, [id]: product.kind }
        } else row.ids = row.ids.filter((i) => i !== id)
        const saved = d.days[row.start]?.[key(period)]
        if (saved && !saved.marks.length && !saved.short) delete d.days[row.start][key(period)]
      }
    }
  }
  return true
}
export function scheduled(d: Diary, date: string, period: Period) {
  const program = currentProgram(d, date)
  const firstProgramPlan = program ? d.plans.findIndex((p) => p.programId === program.id) : -1
  const plans = d.plans.filter(
    (p, index) =>
      p.period === period &&
      (p.programId ? p.programId === program?.id : p.once || index > firstProgramPlan) &&
      (p.once
        ? p.start === date
        : p.start <= date && (p.weekday === undefined || gap(p.start, date) % 7 === p.weekday)),
  )
  const manual = [...plans].reverse().find((p) => p.once && !p.programId)
  const recurring = plans
    .filter((p) => !p.once)
    .sort((a, b) => a.start.localeCompare(b.start))
    .at(-1)
  const trial =
    (program?.mode === 'adaptive' || recurring?.programId) &&
    [...plans].reverse().find((p) => p.once && p.programId)
  return manual ?? (trial || recurring)
}
export function routine(d: Diary, date: string, period: Period) {
  const row = d.days[date],
    saved = row?.[key(period)],
    plan = scheduled(d, date, period)
  const selectedPlan = saved?.version ? d.plans.find((p) => p.id === saved.version) : plan
  const program = selectedPlan?.programId
    ? d.programs.find((p) => p.id === selectedPlan.programId)
    : undefined
  const liveProgram = currentProgram(d, date)
  const history = date < local()
  const governing = !history && liveProgram?.mode === 'adaptive' ? liveProgram : program
  const marks = saved?.marks ?? []
  const actual = marks.filter((m) => m.done).map((m) => get(d, m.id))
  const raw = [...(saved?.plan ?? plan?.ids ?? (history ? [] : ['wash', 'cream']))]
  const seen = [...actual],
    notes: string[] = [],
    allowed: string[] = [],
    pending: string[] = []
  const explanations = { ...selectedPlan?.reasons, ...saved?.reasons }
  if (period && row?.skin?.makeup && !raw.some((id) => get(d, id).kind === 0)) {
    const remover =
      !history &&
      program &&
      (program?.mode === 'adaptive'
        ? [
            ...program.familiar,
            ...(program.introductions ?? [])
              .filter((i) => i.approved && i.approved <= date && get(d, i.id).version === i.version)
              .map((i) => i.id),
          ]
        : program.familiar
      )
        .map((id) => get(d, id))
        .find(
          (p) =>
            p.kind === 0 &&
            !active(p) &&
            program.available.includes(p.id) &&
            !reason(d, date, period, p, actual) &&
            (program.familiarVersions?.[p.id] === undefined ||
              program.familiarVersions[p.id] === p.version),
        )
    const removal = remover ? remover.id : 'remove'
    raw.unshift(removal)
    if (program) explanations[removal] = makeupReason
  }
  for (const id of raw) {
    const p = get(d, id)
    const intro =
      governing?.mode === 'adaptive' ? undefined : program?.introductions?.find((i) => i.id === id)
    if (intro && (!intro.approved || intro.approved > date) && !marks.some((m) => m.id === id)) {
      const restriction = reason(d, date, period, p, seen)
      if (!restriction && intro.version === p.version && intro.kind === p.kind) pending.push(id)
      else if (restriction) notes.push(p.name + ' · ' + restriction)
      continue
    }
    if (intro?.approved && intro.approved <= date && explanations[id])
      explanations[id] = explanations[id].replace(
        'Появится в уходе после подтверждения инструкции и переносимости.',
        'Инструкция и переносимость подтверждены ' + display(intro.approved) + '.',
      )
    const changed =
      (selectedPlan?.productKinds?.[id] !== undefined && selectedPlan.productKinds[id] !== p.kind) ||
      (selectedPlan?.productVersions?.[id] !== undefined &&
        selectedPlan.productVersions[id] !== p.version)
    const why =
      reason(d, date, period, p, seen) ||
      (program &&
      liveProgram?.mode === 'adaptive' &&
      !placeholder(id) &&
      !liveProgram.available.includes(id)
        ? 'Убрано из ухода.'
        : '') ||
      (intro && introductionNeedsReview(d, intro, date)
        ? 'После недавнего применения записан дискомфорт. Уточни переносимость в карточке знакомства.'
        : '') ||
      (governing?.mode === 'rotation' && p.id === 'P10' && !row?.skin?.feel?.includes(1)
        ? 'Локальный бальзам доступен при записанной сухости.'
        : '') ||
      (governing?.mode === 'rotation' && ['P09', 'P17'].includes(p.id) && !p.seconds
        ? 'Укажи длительность по инструкции в карточке средства.'
        : '') ||
      (governing &&
      ((active(p) && governing.mode !== 'adaptive' && !selectedActive(governing, p)) || changed)
        ? governing.mode === 'adaptive'
          ? 'Сведения о средстве изменились. Новый шаг будет учтён в следующих периодах.'
          : 'Сведения или роль средства требуют повторного подтверждения. Пересобери программу.'
        : '') ||
      (governing &&
      active(p) &&
      ((governing.mode !== 'adaptive' && !governing.activeChoice?.ready && !intro?.approved) ||
        (governing.mode === 'adaptive' &&
          Object.entries(d.days).filter(
            ([day, row]) =>
              day < date &&
              gap(day, date) < 7 &&
              [row.am, row.pm].some((s) => s?.marks.some((m) => m.done && active(get(d, m.id)))),
          ).length >= 3) ||
        Object.entries(d.days).some(
          ([day, row]) =>
            (day < date &&
              gap(day, date) < (governing.mode === 'adaptive' ? 2 : 3) &&
              [row.am, row.pm].some((s) => s?.marks.some((m) => m.done && active(get(d, m.id))))) ||
            (governing.mode === 'adaptive' &&
              day === date &&
              row[period ? 'am' : 'pm']?.marks.some((m) => m.done && active(get(d, m.id)))),
        ))
        ? governing.mode === 'adaptive'
          ? 'Активный вечер отложен: нужен интервал после предыдущего актива.'
          : 'Активный вечер отложен: требуется подтверждение или восстановительный промежуток после предыдущего актива.'
        : '') ||
      (program && !base(p) && p.kind !== 10 && adaptationPaused(d, date)
        ? 'Дополнение на паузе из-за последней записи о дискомфорте.'
        : '')
    if (!marks.some((m) => m.id === id) && why && !history) {
      notes.push(p.name + ' · ' + why)
      if (program && (base(p) || p.kind === 10)) {
        const replacement = program.familiar
          .map((code) => get(d, code))
          .find(
            (candidate) =>
              candidate.id !== id &&
              candidate.kind === p.kind &&
              !active(candidate) &&
              (candidate.preferredPeriod === undefined || candidate.preferredPeriod === period) &&
              (program.familiarVersions?.[candidate.id] === undefined ||
                program.familiarVersions[candidate.id] === candidate.version) &&
              (program.familiarKinds?.[candidate.id] === undefined ||
                program.familiarKinds[candidate.id] === candidate.kind) &&
              program.available.includes(candidate.id) &&
              !raw.includes(candidate.id) &&
              !allowed.includes(candidate.id) &&
              !reason(d, date, period, candidate, seen),
          )
        if (replacement) {
          allowed.push(replacement.id)
          seen.push(replacement)
          explanations[replacement.id] =
            'Замена недоступного средства той же роли из подтверждённой косметички.'
        }
      }
      continue
    }
    if (!marks.some((m) => m.id === id && !m.done)) seen.push(p)
    allowed.push(id)
  }
  const short = saved?.short ?? false
  const shown = allowed.filter((id) => !short || base(get(d, id)))
  const extras = marks.filter((m) => !shown.includes(m.id))
  const snapshot =
    program && !history
      ? [...allowed, ...pending].sort((a, b) => stepOrder(get(d, a)) - stepOrder(get(d, b)))
      : raw
  const state: Session = {
    version: saved?.version ?? plan?.id,
    plan: snapshot,
    short,
    marks,
    reasons: program ? explanations : undefined,
    productVersions: {
      ...Object.fromEntries(
        snapshot.map((id) => [id, selectedPlan?.productVersions?.[id] ?? get(d, id).version]),
      ),
      ...saved?.productVersions,
    },
  }
  const done = shown.filter((id) => marks.some((m) => m.id === id && m.done)).length
  const finished = shown.length > 0 && shown.every((id) => marks.some((m) => m.id === id))
  return { state, shown, actual, extras, notes, done, finished, program, explanations, pending }
}
export function eveningInfo(d: Diary, date: string) {
  const row = d.days[date]
  const skin = row?.skin
  const manual = !!skin?.evening && skin.eveningSource !== 'marks'
  if (!row?.pm) return { status: manual ? skin?.evening : undefined, manual, derived: undefined }
  const r = routine(d, date, 1)
  const derived: Skin['evening'] = r.actual.length
    ? r.shown.length && r.done === r.shown.length
      ? r.state.short
        ? 'short'
        : 'full'
      : 'partial'
    : r.state.marks.length
      ? r.finished || !r.shown.length
        ? 'skipped'
        : 'partial'
      : undefined
  return { status: manual ? skin?.evening : derived, manual, derived }
}
export function changeMark(s: Session, id: string, done?: boolean, productVersion?: string) {
  s.marks = s.marks.filter((m) => m.id !== id)
  const now = new Date()
  if (done !== undefined)
    s.marks.push({
      id,
      done,
      extra: !s.plan.includes(id),
      at: now.toISOString(),
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      offset: now.getTimezoneOffset(),
      productVersion: productVersion ?? s.productVersions?.[id],
    })
}
export function setPlan(
  d: Diary,
  date: string,
  period: Period,
  once: boolean,
  items: string[],
  markInUse = true,
) {
  const ids = [...items].sort((a, b) => stepOrder(get(d, a)) - stepOrder(get(d, b)))
  const id = crypto.randomUUID()
  d.plans.push({
    id,
    start: date,
    period,
    once,
    ids,
    productVersions: Object.fromEntries(ids.map((code) => [code, get(d, code).version])),
  })
  const row = d.days[date]?.[key(period)]
  if (row && scheduled(d, date, period)?.id === id) {
    row.plan = [...ids]
    row.version = id
    row.productVersions = {
      ...row.productVersions,
      ...Object.fromEntries(
        ids
          .filter((code) => !row.marks.some((m) => m.id === code))
          .map((code) => [code, get(d, code).version]),
      ),
    }
  }
  if (markInUse) for (const code of ids) if (!placeholder(code)) get(d, code).status = 'В уходе'
}
export function retire(d: Diary, id: string, date: string) {
  for (const period of [0, 1] as const) {
    const existing = scheduled(d, date, period)
    const current = d.days[date]?.[key(period)]
    const baseline = d.plans
      .filter((p) => !p.programId && !p.once && p.start <= date && p.period === period)
      .sort((a, b) => a.start.localeCompare(b.start))
      .at(-1)
    if (baseline?.ids.includes(id) && !existing?.programId)
      setPlan(
        d,
        date,
        period,
        false,
        baseline.ids.filter((x) => x !== id),
        false,
      )
    if (existing?.once && !existing.programId && existing.ids.includes(id))
      setPlan(
        d,
        date,
        period,
        true,
        existing.ids.filter((x) => x !== id),
        false,
      )
    if (
      current &&
      !current.marks.some((m) => m.id === id) &&
      !d.plans.find((p) => p.id === current.version)?.programId
    )
      current.plan = current.plan.filter((x) => x !== id)
    for (const p of d.plans)
      if (!p.programId && p.start > date && p.period === period) p.ids = p.ids.filter((x) => x !== id)
  }
}
export function saveProduct(d: Diary, product: Product, date: string) {
  const index = d.products.findIndex((p) => p.id === product.id)
  const previous = d.products[index]
  const status = product.remaining === 0 ? 'Закончились' : product.status
  const changes = [...(previous?.changes ?? product.changes ?? [])]
  if (!previous || previous.status !== status) changes.push({ date, status })
  const stored = { ...product, status, changes }
  if (previous) d.products[index] = stored
  else d.products.push(stored)
  const expiry = expires(stored)
  if (
    status === 'Закончились' ||
    status === 'Отложены' ||
    (expiry && expiry < date) ||
    (previous && ((!active(previous) && active(stored)) || previous.kind !== stored.kind))
  )
    retire(d, stored.id, date)
  return stored
}
export function setCollectionStatus(
  d: Diary,
  ids: readonly string[],
  status: 'В уходе' | 'Отложены',
  date: string,
) {
  const selected = new Set(ids)
  const blocked: string[] = []
  let changed = 0
  for (const product of d.products) {
    if (!selected.has(product.id)) continue
    const expiry = expires(product)
    if (status === 'В уходе' && (product.remaining === 0 || (expiry && expiry < date))) {
      blocked.push(product.id)
      continue
    }
    if (product.status === status || (status === 'Отложены' && product.status === 'Закончились'))
      continue
    saveProduct(d, { ...product, status }, date)
    changed++
  }
  return { changed, blocked }
}
export function events(s: Spot) {
  return Object.entries(s.events).sort(([a], [b]) => a.localeCompare(b))
}
export const onMap = (d: Diary, date: string) =>
  d.spots.filter((s) => !s.unknown && events(s)[0]?.[0] === date && s.events[date] === stages[0]).length
