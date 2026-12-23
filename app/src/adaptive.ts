import {
  active,
  adaptationPaused,
  base,
  currentProgram,
  expires,
  gap,
  get,
  key,
  reason,
  saveProduct,
  shift,
  stepOrder,
  type Diary,
  type Period,
  type Product,
  type Program,
  type PlanRecord,
  scheduled,
} from './model.ts'
import { availableProduct, explainProduct } from './program.ts'

const ordinaryOrder = ['P08', 'P07', 'P11', 'P17', 'P09', 'P16', 'P10', 'P02', 'P06']
const activeOrder = ['P12', 'P18', 'P03', 'P15', 'P12', 'P14', 'P03', 'P04']
const horizon = 28
const custom = (p: Product) => !/^P\d\d$/.test(p.id)
export const containsRetinoid = (inci: string) =>
  /(?:^|[^\p{L}])(?:retinol|retinal(?:dehyde)?|retinyl|retinoic acid|hydroxypinacolone retinoate|adapalene|tretinoin|ретинол|ретиналь|ретинил)(?=$|[^\p{L}])/iu.test(
    inci,
  )
export function periodOf(p: Product): Period {
  if (active(p) || p.kind === 0 || p.kind === 9) return 1
  if (p.kind === 10) return 0
  return (p.preferredPeriod as Period | undefined) ?? ([3, 6].includes(p.kind) ? 0 : 1)
}
const special = (p: Product) => [5, 9].includes(p.kind) || p.id === 'P17'
const limit = (p: Product) =>
  Math.min(
    p.weeklyLimit ?? 7,
    active(p)
      ? ['P12', 'P03'].includes(p.id)
        ? 2
        : 1
      : p.id === 'P17'
        ? 2
        : special(p)
          ? 1
          : p.kind === 8
            ? 2
            : 3,
  )
const rank = (p: Product, order: string[]) => {
  const i = order.indexOf(p.id)
  return i < 0 ? 99 : i
}
function basicReason(program: Program, p: Product, date: string) {
  if (!program.available.includes(p.id)) return 'Вне программы.'
  if (!availableProduct(date, p))
    return p.kind === 11
      ? 'Средство только для волос.'
      : 'Средство на паузе, закончилось или истёк срок годности.'
  if ((base(p) || p.kind === 10) && p.weeklyLimit !== undefined && p.weeklyLimit !== 7)
    return 'Для ежедневной базы нужна упаковка с подходящей частотой.'
  return ''
}
const fitsPeriod = (p: Product, period: Period) =>
  p.preferredPeriod === undefined || p.preferredPeriod === period
const hasEveningRole = (d: Diary, program: Program, date: string, kind: number) =>
  d.products.some(
    (p) => p.kind === kind && !active(p) && fitsPeriod(p, 1) && !basicReason(program, p, date),
  )
export function blockReason(d: Diary, program: Program, p: Product, date: string) {
  const blocked = basicReason(program, p, date)
  if (blocked) return blocked
  if (active(p)) {
    if (p.kind === 10 || p.kind === 0) return 'Уточни роль: активу нужен отдельный вечерний шаг.'
    if (!hasEveningRole(d, program, date, 1) || !hasEveningRole(d, program, date, 7))
      return 'Для активного вечера нужны очищение и базовое увлажнение.'
  }
  return ''
}

export function adaptiveEnd(d: Diary, date: string) {
  const program = currentProgram(d, date)
  if (program?.mode !== 'adaptive') return undefined
  const eligible = d.products.filter((p) => !blockReason(d, program, p, date))
  const actives = eligible.filter(active).length
  const extras = eligible.filter((p) => !active(p) && !base(p) && p.kind !== 10)
  // На неделе с активами для отдельных вечерних процедур остаётся три вечера.
  const eveningCount = extras.filter((p) => periodOf(p) && !['P08', 'P11'].includes(p.id)).length
  const weeks = Math.max(
    actives,
    Math.ceil(eveningCount / (actives ? 3 : 6)),
    Math.ceil(extras.length / 6),
  )
  return shift(date, Math.max(horizon, Math.min(84, weeks * 7)) - 1)
}

export function startAdaptive(d: Diary, date: string, available: string[]) {
  const program: Program = {
    id: crypto.randomUUID(),
    created: new Date().toISOString(),
    start: date,
    goal: 0,
    mode: 'adaptive',
    available: [...new Set(available)],
    familiar: [],
  }
  d.programs.push(program)
  d.started = true
  syncAdaptive(d, date)
  return program
}

export function canInclude(p: Product, date: string) {
  const expiry = expires(p)
  return p.kind !== 11 && !/(волос|hair)/i.test(p.area) && (!expiry || expiry >= date)
}

export function setIncluded(
  d: Diary,
  ids: readonly string[],
  included: boolean,
  date: string,
  restore = false,
) {
  const selected = new Set(ids)
  const program = currentProgram(d, date)
  if (!included) {
    if (program) {
      program.available = program.available.filter((id) => !selected.has(id))
      program.familiar = program.familiar.filter((id) => !selected.has(id))
      if (program.introductions)
        program.introductions = program.introductions.filter((i) => !selected.has(i.id) || !!i.approved)
    }
    return
  }
  const products = d.products.filter(
    (p) => selected.has(p.id) && canInclude(p, date) && (restore || availableProduct(date, p)),
  )
  for (const p of products)
    if (restore && (['Отложены', 'Закончились'].includes(p.status) || p.remaining === 0))
      saveProduct(d, { ...p, status: 'Новые', remaining: undefined, version: crypto.randomUUID() }, date)
  const available = products.map((p) => p.id)
  if (!available.length) return
  if (program?.mode === 'adaptive')
    program.available = [...new Set([...program.available, ...available])]
  else startAdaptive(d, date, [...new Set([...(program?.available ?? []), ...available])])
}

export function migrateAdaptive(d: Diary, date: string) {
  const old = currentProgram(d, date)
  if (!old || old.mode === 'adaptive') return false
  // Availability already confirmed by the user in the old program. New purchases after it are included too.
  const added = d.products
    .filter(
      (p) =>
        custom(p) &&
        !old.available.includes(p.id) &&
        p.changes?.some((c) => c.date >= old.start) &&
        availableProduct(date, p),
    )
    .map((p) => p.id)
  startAdaptive(d, date, [...old.available, ...added])
  return true
}

export function syncAdaptive(d: Diary, date: string) {
  const program = currentProgram(d, date)
  if (program?.mode !== 'adaptive') return
  program.strategy = 'balanced'
  // All items in the user's collection are already checked by the user. Keep historical introduction records only for old backups.
  delete program.activeChoice
  const collection = d.products.filter((p) => program.available.includes(p.id))
  for (const p of collection) if (custom(p) && containsRetinoid(p.inci)) p.retinoid = true
  const known = collection.filter((p) => !basicReason(program, p, date))
  program.familiar = known.map((p) => p.id)
  program.familiarVersions = Object.fromEntries(known.map((p) => [p.id, p.version]))
  program.familiarKinds = Object.fromEntries(known.map((p) => [p.id, p.kind]))
  for (const p of known) if (!blockReason(d, program, p, date)) p.status = 'В уходе'
  const history = new Map(collection.map((p) => [p.id, new Set<string>()]))
  const activeHistory = new Set<string>()
  const byId = new Map(d.products.map((p) => [p.id, p]))
  for (const [day, entry] of Object.entries(d.days)) {
    if (day > date) continue
    for (const session of [entry.am, entry.pm]) {
      for (const mark of session?.marks ?? []) {
        const p = byId.get(mark.id)
        if (!mark.done || !p) continue
        if (!mark.productVersion || mark.productVersion === p.version) history.get(p.id)?.add(day)
        if (active(p) && gap(day, date) < 7) activeHistory.add(day)
      }
    }
  }
  // Неотмеченные предложения сохраняют очередь обычных средств, но не становятся фактами.
  const oldest = shift(date, -84)
  for (const plan of d.plans) {
    if (plan.programId !== program.id || plan.start >= date || plan.start < oldest) continue
    const saved = d.days[plan.start]?.[plan.period ? 'pm' : 'am']
    if (saved?.short || (saved?.version && saved.version !== plan.id)) continue
    for (const id of plan.ids) {
      const p = byId.get(id)
      if (!p || active(p) || base(p) || plan.productVersions?.[id] !== p.version) continue
      history.get(id)?.add(plan.start)
    }
  }
  const dates = new Map([...history].map(([id, values]) => [id, [...values].sort()]))
  const last = (p: Product) => dates.get(p.id)?.at(-1) ?? ''
  const count = (p: Product, day: string) =>
    (dates.get(p.id) ?? []).filter((x) => x <= day && gap(x, day) < 7).length
  function remember(p: Product, day: string) {
    const days = dates.get(p.id)
    if (days && !days.includes(day)) days.push(day)
    if (active(p)) activeHistory.add(day)
  }
  const pause = adaptationPaused(d, date)
  program.end = adaptiveEnd(d, date)!
  const days = gap(date, program.end) + 1
  const records = new Map(
    d.plans
      .filter((p) => p.programId === program.id && p.once)
      .map((p) => [p.start + ':' + p.period, p]),
  )
  for (let offset = 0; offset < days; offset++) {
    const day = shift(date, offset),
      selectedForDay: Product[] = []
    const products = collection.filter((p) => !blockReason(d, program, p, day))
    const activeProducts = products.filter(active)
    const activePool = [
      ...activeOrder.flatMap((id) => activeProducts.filter((p) => p.id === id)),
      ...activeProducts.filter((p) => !activeOrder.includes(p.id)),
    ]
    const week = Math.floor(gap(program.start, day) / 7)
    const slot = [0, 2, 4].indexOf(gap(program.start, day) % 7)
    const recentActive = [...activeHistory].filter((x) => x <= day && gap(x, day) < 7)
    const evening = d.days[day]?.pm
    const reserved =
      evening?.marks.length && !evening.short
        ? [...evening.marks.filter((m) => m.done).map((m) => m.id), ...evening.plan]
            .map((id) => get(d, id))
            .find((p) => active(p) && !evening.marks.some((m) => m.id === p.id && !m.done))
        : undefined
    // Three spaced slots per week; prioritize the two Celimax products without stacking actives.
    const activeDue =
      reserved ??
      (!pause &&
      activePool.length &&
      slot >= 0 &&
      recentActive.length < 3 &&
      !recentActive.some((x) => gap(x, day) < 2)
        ? Array.from(
            { length: activePool.length },
            (_, i) => activePool[(week * 3 + slot + i) % activePool.length],
          ).find((p) => count(p, day) < limit(p))
        : undefined)
    for (const period of [0, 1] as const) {
      const existing = records.get(day + ':' + period)
      const manual = scheduled(d, day, period),
        saved = d.days[day]?.[key(period)]
      if (
        saved?.marks.length ||
        saved?.short ||
        (manual && !manual.programId && (manual.once || !!existing))
      ) {
        const ids = saved
          ? [
              ...saved.marks.filter((m) => m.done).map((m) => m.id),
              ...saved.plan.filter((id) => !saved.short && !saved.marks.some((m) => m.id === id)),
            ]
          : (manual?.ids ?? [])
        for (const id of ids) {
          const p = get(d, id)
          if (p) {
            remember(p, day)
            selectedForDay.push(p)
          }
        }
        continue
      }
      const selected: Product[] = [],
        reasons: Record<string, string> = {}
      function add(p?: Product, why?: string) {
        if (
          !p ||
          selected.some((q) => q.id === p.id || (q.kind === p.kind && active(q) === active(p))) ||
          reason(d, day, period, p, selected)
        )
          return
        selected.push(p)
        reasons[p.id] = why ?? explainProduct(p)
      }
      // A newer available non-active item of the same role replaces the older base.
      const pickBase = (kind: number) =>
        products
          .filter(
            (p) => p.kind === kind && !active(p) && (kind === 0 || kind === 10 || fitsPeriod(p, period)),
          )
          .at(-1)
      add(pickBase(1), 'Подходящее очищение из косметички.')
      add(pickBase(7), 'Подходящее базовое увлажнение из косметички.')
      if (!period) add(pickBase(10), 'Имеющаяся защита от солнца.')
      if (period && d.days[day]?.skin?.makeup) add(pickBase(0), 'Сначала снять макияж.')
      if (activeDue) {
        if (
          period &&
          !selectedForDay.some(active) &&
          selected.some((p) => p.kind === 1) &&
          selected.some((p) => p.kind === 7)
        )
          add(
            activeDue,
            'Отдельный активный вечер. Только при ежедневной солнцезащите SPF 30+; без неё пропусти этот шаг. Остальные активы распределены по другим вечерам.',
          )
      }
      if ((!activeDue || !period) && !pause && gap(program.start, day) % 7 !== 6) {
        const ordinary = products
          .filter(
            (p) =>
              !base(p) &&
              !active(p) &&
              p.kind !== 10 &&
              (periodOf(p) === period || (!period && ['P08', 'P11'].includes(p.id))) &&
              (!activeDue || !['P07', 'P02'].includes(p.id)) &&
              (activeDue?.id !== 'P15' || p.id !== 'P06') &&
              count(p, day) < limit(p) &&
              last(p) !== day &&
              (!last(p) || gap(last(p), day) >= 2) &&
              !selectedForDay.some((q) => q.id === p.id),
          )
          .sort(
            (a, b) =>
              last(a).localeCompare(last(b)) ||
              Number(custom(b)) - Number(custom(a)) ||
              rank(a, ordinaryOrder) - rank(b, ordinaryOrder),
          )
        const first = ordinary[0]
        if (first) {
          add(
            first,
            first.id === 'P10'
              ? 'Только при сухости. Если сухости нет, пропусти этот шаг.'
              : special(first)
                ? 'Отдельная процедура по инструкции упаковки.'
                : 'Чередование по назначению и последним применениям.',
          )
          // Unknown combinations of custom formulas remain separate when their ingredient list is missing.
          if (!special(first) && (!custom(first) || !!first.inci.trim())) {
            const second = ordinary.find(
              (p) =>
                p.id !== first.id &&
                p.kind !== first.kind &&
                !special(p) &&
                (!custom(p) || !!p.inci.trim()) &&
                !reason(d, day, period, p, selected),
            )
            add(
              second,
              second?.id === 'P10'
                ? 'Только при сухости. Если сухости нет, пропусти этот шаг.'
                : 'Совместимый отдельный этап этого ухода.',
            )
          }
        }
      }
      const ids = selected.sort((a, b) => stepOrder(a) - stepOrder(b)).map((p) => p.id)
      const record: PlanRecord = {
        id: existing?.id ?? crypto.randomUUID(),
        start: day,
        period,
        once: true,
        programId: program.id,
        ids,
        reasons,
        productVersions: Object.fromEntries(selected.map((p) => [p.id, p.version])),
        productKinds: Object.fromEntries(selected.map((p) => [p.id, p.kind])),
      }
      if (existing) Object.assign(existing, record)
      else d.plans.push(record)
      if (saved && !saved.marks.length && !saved.short) delete d.days[day][key(period)]
      for (const p of selected) {
        remember(p, day)
        selectedForDay.push(p)
      }
    }
  }
}
