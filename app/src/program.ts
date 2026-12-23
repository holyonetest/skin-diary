import {
  active,
  base,
  currentProgram,
  expires,
  gap,
  get,
  key,
  latestFeel,
  placeholder,
  reason,
  routine,
  scheduled,
  selectedActive,
  shift,
  stepOrder,
  trouble,
  type Diary,
  type Period,
  type PlanRecord,
  type Product,
  type Program,
  type Introduction,
} from './model.ts'

export type Draft = Pick<Program, 'goal' | 'available' | 'familiar' | 'trial' | 'mode' | 'activeChoice'>
export type ProposedPeriod = {
  date: string
  period: Period
  ids: string[]
  reasons: Record<string, string>
  trial?: boolean
  pending?: string[]
}

export function role(p: Product) {
  if (p.kind === 11) return 'Волосы'
  if (active(p)) return 'Активный шаг · отдельно'
  if (p.kind === 10) return 'Защита от солнца'
  if (base(p)) return 'Базовый уход'
  if (p.kind === 6) return 'Дополнение для глаз'
  if (p.kind === 8) return 'Локальный уход по потребности'
  if (p.kind === 5 || p.kind === 9) return 'Дополнительная процедура'
  return 'Дополнение'
}

const explanations: Record<string, string> = {
  P01: 'Привычное очищение перед остальными шагами.',
  P05: 'Привычное увлажнение после очищения и дополнительных средств.',
  P02: 'Знакомый тоник после очищения. Пэды P07 оставлены альтернативой.',
  P06: 'Знакомый отдельный шаг для области вокруг глаз.',
  P07: 'Альтернатива тонику P02. Включено как знакомое средство.',
  P08: 'Дополнительное увлажнение перед кремом.',
  P09: 'Знакомая маска по сверенной инструкции на отдельный вечер.',
  P10: 'Локальное нанесение на сухие участки при необходимости, по инструкции.',
  P11: 'Знакомая сыворотка-спрей как отдельное дополнение.',
  P16: 'Ночная маска отдельным вечерним шагом по инструкции упаковки.',
  P17: 'Знакомые патчи по сверенной инструкции, отдельно от других средств для глаз.',
}
export function explainProduct(p: Product) {
  return (
    explanations[p.id] ??
    (p.kind === 10
      ? 'Подтверждённое имеющееся средство защиты от солнца в утренней программе.'
      : base(p)
        ? 'Подтверждённое привычное средство для базового шага.'
        : 'Дополнение по согласованному выбору из косметички.')
  )
}

export function availableProduct(date: string, p: Product) {
  const expiry = expires(p)
  return (
    p.kind !== 11 &&
    !/(волос|hair)/i.test(p.area) &&
    p.remaining !== 0 &&
    !['Отложены', 'Закончились'].includes(p.status) &&
    (!expiry || expiry >= date)
  )
}

export function defaultDraft(d: Diary, date: string): Draft {
  const existing = currentProgram(d, date)
  const available = d.products.filter((p) => availableProduct(date, p)).map((p) => p.id)
  const markedInUse = available.filter((id) => {
    const p = get(d, id)
    const change = p.changes?.at(-1)
    return (
      p.status === 'В уходе' &&
      change?.status === 'В уходе' &&
      (!existing || change.date >= existing.start)
    )
  })
  return {
    goal: existing?.goal ?? 0,
    activeChoice:
      existing?.activeChoice &&
      available.includes(existing.activeChoice.id) &&
      get(d, existing.activeChoice.id).version === existing.activeChoice.version
        ? {
            ...existing.activeChoice,
            ready:
              existing.activeChoice.ready ||
              !!existing.introductions?.find(
                (i) => i.id === existing.activeChoice?.id && i.approved && i.approved <= date,
              ),
          }
        : undefined,
    available: existing
      ? available.filter((id) => existing.available.includes(id) || markedInUse.includes(id))
      : available,
    familiar:
      (existing &&
        [
          ...new Set([
            ...existing.familiar,
            ...markedInUse.filter((id) => !active(get(d, id))),
            ...(existing.introductions ?? [])
              .filter(
                (i) =>
                  i.approved &&
                  i.approved <= date &&
                  get(d, i.id).version === i.version &&
                  get(d, i.id).kind === i.kind,
              )
              .map((i) => i.id),
          ]),
        ].filter((id) => {
          const p = get(d, id)
          return (
            available.includes(id) &&
            (existing.familiarVersions?.[id] === undefined ||
              existing.familiarVersions[id] === p.version) &&
            (existing.familiarKinds?.[id] === undefined || existing.familiarKinds[id] === p.kind)
          )
        })) ??
      available.filter((id) => ['P01', 'P05'].includes(id) || get(d, id).status === 'В уходе'),
  }
}

const adventOrder = ['P08', 'P07', 'P11', 'P09', 'P17', 'P16', 'P10', 'P02', 'P06']
function rotationExtra(p: Product) {
  return (
    !active(p) &&
    (adventOrder.includes(p.id) ||
      (!p.id.startsWith('P') && [3, 4, 6].includes(p.kind) && !!p.inci.trim() && !!p.verified))
  )
}
function rotationPeriod(p: Product): Period {
  return !active(p) && (p.kind === 3 || p.kind === 6 || (p.kind === 9 && p.id === 'P17')) ? 0 : 1
}
function rotationReady(p: Product) {
  return !['P09', 'P17'].includes(p.id) || !!p.seconds
}
export function rotationSchedule(d: Diary, draft: Draft, start: string) {
  const order =
    draft.goal === 2
      ? ['P06', 'P17', ...adventOrder.filter((id) => !['P06', 'P17'].includes(id))]
      : draft.goal === 1
        ? [
            'P08',
            'P11',
            'P09',
            'P10',
            ...adventOrder.filter((id) => !['P08', 'P11', 'P09', 'P10'].includes(id)),
          ]
        : adventOrder
  const candidates = draft.available
    .map((id) => get(d, id))
    .filter((p) => p && availableProduct(start, p) && rotationExtra(p))
    .sort(
      (a, b) =>
        (order.indexOf(a.id) < 0 ? 99 : order.indexOf(a.id)) -
        (order.indexOf(b.id) < 0 ? 99 : order.indexOf(b.id)),
    )
  const familiarAtStart = familiarProducts(d, draft, start)
  const activeProduct =
    draft.activeChoice?.confirmed && draft.available.includes(draft.activeChoice.id)
      ? get(d, draft.activeChoice.id)
      : undefined
  const chosenActive =
    activeProduct && selectedActive(draft, activeProduct) && availableProduct(start, activeProduct)
      ? activeProduct
      : undefined
  const newCandidates = candidates.filter((p) => !draft.familiar.includes(p.id) || !rotationReady(p))
  if (chosenActive && !draft.activeChoice?.ready)
    newCandidates.splice(Math.min(1, newCandidates.length), 0, chosenActive)
  const intros: Introduction[] =
    draft.goal === 3 ||
    !familiarAtStart.some((p) => p.kind === 1) ||
    !familiarAtStart.some((p) => p.kind === 7)
      ? []
      : newCandidates.map((p, i) => ({
          id: p.id,
          testStart: shift(start, 14 * i),
          first: shift(start, 14 * i + 10),
          version: p.version,
          kind: p.kind,
        }))
  const weeks = Math.max(6, intros.length * 2 + 2)
  const periods: ProposedPeriod[] = []
  const index = [0, 0]
  for (let offset = 0; offset < weeks * 7; offset++) {
    const date = shift(start, offset)
    const familiar = familiarProducts(d, draft, date)
    const wash = familiar.find((p) => p.id === 'P01') ?? familiar.find((p) => p.kind === 1)
    const cream = familiar.find((p) => p.id === 'P05') ?? familiar.find((p) => p.kind === 7)
    const spf = familiar.find((p) => p.kind === 10)
    const introduction = intros.find((i) => i.first === date)
    const activeIntro = chosenActive && intros.find((i) => i.id === chosenActive.id)
    const activeOffset = chosenActive ? gap(activeIntro?.first ?? start, date) : -1
    const activeNight =
      chosenActive &&
      activeOffset >= 0 &&
      (!activeIntro || date >= activeIntro.first) &&
      (activeOffset % 7 === 0 || (draft.activeChoice?.frequency === 2 && activeOffset % 7 === 3)) &&
      (!introduction || introduction.id === chosenActive.id)
    for (const period of [0, 1] as const) {
      const selected: Product[] = []
      const reasons: Record<string, string> = {}
      const add = (p: Product | undefined, why?: string) => {
        if (
          !p ||
          (active(p)
            ? !period || !availableProduct(date, p) || !selectedActive(draft, p)
            : !!reason(d, date, period, p, selected))
        )
          return
        selected.push(p)
        reasons[p.id] = why ?? explainProduct(p)
      }
      add(wash)
      add(cream)
      if (!period) add(spf)
      const pool = candidates.filter(
        (p) =>
          availableProduct(date, p) &&
          rotationPeriod(p) === period &&
          (intros.some((i) => i.id === p.id && i.first <= date) ||
            (draft.familiar.includes(p.id) && !intros.some((i) => i.id === p.id))),
      )
      const first = introduction && get(d, introduction.id)
      // Separate morning and evening rotation counters; reserve at least two rest days per week.
      const rotationSlot = period ? [0, 1, 4, 5].includes(offset % 7) : [1, 3, 5].includes(offset % 7)
      let extra =
        first && rotationPeriod(first) === period
          ? first
          : rotationSlot && !introduction && pool.length
            ? pool[index[period]++ % pool.length]
            : undefined
      if (draft.goal === 3 || !wash || !cream) extra = undefined
      if (activeNight && draft.goal !== 3 && wash && cream) extra = period ? chosenActive : undefined
      if (extra) {
        const intro = intros.find((i) => i.id === extra!.id)
        add(
          extra,
          (intro
            ? (date === intro.first
                ? 'Первый запланированный день знакомства. '
                : 'Чередование после знакомства. ') +
              'Появится в уходе после подтверждения инструкции и переносимости.'
            : active(extra)
              ? 'Согласованный отдельный активный вечер. Частота по твоему выбору, остальные дополнения разведены.'
              : explainProduct(extra) + ' Чередуется с другими знакомыми средствами той же части дня.') +
            (extra.id === 'P10' ? ' Только при отмеченной сухости.' : ''),
        )
        // A familiar eye step and a familiar toner can share an ordinary morning.
        // Introductions, masks and active evenings remain separate.
        if (
          !period &&
          !introduction &&
          !activeNight &&
          [0, 2].includes(draft.goal) &&
          !intro &&
          ['P02', 'P07', 'P06'].includes(extra.id)
        ) {
          const companion = familiar.find(
            (p) =>
              p.id !== extra!.id &&
              (extra!.id === 'P06' ? ['P02', 'P07'].includes(p.id) : p.id === 'P06') &&
              !intros.some((i) => i.id === p.id),
          )
          add(
            companion,
            companion
              ? explainProduct(companion) + ' Отдельная знакомая роль утреннего ухода.'
              : undefined,
          )
        }
      }
      const ids = selected.sort((a, b) => stepOrder(a) - stepOrder(b)).map((p) => p.id)
      periods.push({
        date,
        period,
        ids,
        reasons,
        pending: ids.filter((id) => intros.some((i) => i.id === id)),
        trial: !!introduction && ids.includes(introduction.id),
      })
    }
  }
  return { periods, introductions: intros, weeks, end: shift(start, weeks * 7 - 1) }
}

export function replacementOptions(d: Diary, date: string, p: Product) {
  if (active(p) || p.kind === 11) return []
  return d.products.filter(
    (q) =>
      q.id !== p.id &&
      q.kind === p.kind &&
      !active(q) &&
      availableProduct(date, q) &&
      (base(q) || q.kind === 10 || autoExtra(q)),
  )
}

function familiarProducts(d: Diary, draft: Draft, date: string) {
  return draft.familiar
    .filter((id) => draft.available.includes(id))
    .map((id) => get(d, id))
    .filter((p) => availableProduct(date, p) && !active(p))
}

// Для автоматического выбора используются только известные роли. Смываемые процедуры
// требуют сверенной этикетки и длительности; остальные специальные шаги остаются ручными.
function autoExtra(p: Product) {
  if (['P02', 'P06', 'P07', 'P08', 'P11'].includes(p.id)) return true
  if (['P09', 'P17'].includes(p.id)) return !!p.verified && p.seconds > 0
  return !p.id.startsWith('P') && [3, 4, 6].includes(p.kind) && !!p.verified && !!p.inci.trim()
}

export function trialCandidate(d: Diary, draft: Draft, date: string) {
  if (draft.goal === 3 || trouble(latestFeel(d, date))) return undefined
  const preference = draft.goal === 2 ? ['P06', 'P08', 'P02'] : ['P08', 'P02', 'P06']
  const familiar = familiarProducts(d, draft, date)
  if (!familiar.some((p) => p.kind === 1) || !familiar.some((p) => p.kind === 7)) return undefined
  return preference
    .map((id) => get(d, id))
    .find((p) => {
      const period = p.kind === 4 ? 1 : 0
      const existing = scheduled(d, date, period)
      return (
        draft.available.includes(p.id) &&
        !draft.familiar.includes(p.id) &&
        availableProduct(date, p) &&
        !reason(d, date, period, p, []) &&
        !(existing?.once && !existing.programId) &&
        !d.days[date]?.[key(period)]?.marks.length
      )
    })
}

export function proposeWeek(
  d: Diary,
  draft: Draft,
  start: string,
  includeTrial = true,
): ProposedPeriod[] {
  const periods: ProposedPeriod[] = []
  for (let offset = 0; offset < 7; offset++) {
    const date = shift(start, offset)
    const familiar = familiarProducts(d, draft, date)
    const pick = (kind: number, preferred: string) =>
      familiar.find((p) => p.kind === kind && p.id === preferred) ??
      familiar.find((p) => p.kind === kind)
    const wash = pick(1, 'P01'),
      cream = pick(7, 'P05'),
      spf = pick(10, '')
    const toner = pick(3, 'P02')
    const eye = pick(6, 'P06')
    const serum = pick(4, 'P08')
    const mask = familiar.find((p) => p.id === 'P09' && autoExtra(p))
    const gentle = !trouble(latestFeel(d, date)) && draft.goal !== 3 && wash && cream
    for (const period of [0, 1] as const) {
      const selected: Product[] = []
      const reasons: Record<string, string> = {}
      function add(p?: Product, why?: string) {
        if (!p || reason(d, date, period, p, selected)) return
        selected.push(p)
        reasons[p.id] = why ?? explainProduct(p)
      }
      add(wash)
      add(cream)
      if (!period) add(spf)
      if (gentle) {
        let extra: Product | undefined
        if (!period) {
          if (draft.goal === 2) extra = offset % 2 === 0 ? eye : toner
          else if (draft.goal === 0)
            extra = offset === 1 || offset === 4 ? toner : offset === 2 || offset === 5 ? eye : undefined
        } else if (draft.goal === 1 || draft.goal === 0) {
          extra = offset === 1 || offset === 4 ? serum : offset === 5 ? mask : undefined
        } else if (draft.goal === 2 && offset === 4) extra = serum
        if (extra && autoExtra(extra))
          add(extra, explainProduct(extra) + ' Распределено как одно дополнение на этот период.')
      }
      periods.push({
        date,
        period,
        ids: selected.sort((a, b) => stepOrder(a) - stepOrder(b)).map((p) => p.id),
        reasons,
      })
    }
  }
  const trial = includeTrial && trialCandidate(d, draft, shift(start, 2))
  if (trial && trial.id === draft.trial) {
    const target = periods.find(
      (p) => p.date === shift(start, 2) && p.period === (trial.kind === 4 ? 1 : 0),
    )
    if (target) {
      target.ids = target.ids.filter((id) => base(get(d, id)) || get(d, id).kind === 10)
      target.reasons = Object.fromEntries(target.ids.map((id) => [id, target.reasons[id]]))
      target.ids.push(trial.id)
      target.ids.sort((a, b) => stepOrder(get(d, a)) - stepOrder(get(d, b)))
      target.reasons[trial.id] =
        'Одно согласованное знакомство после проверки переносимости и инструкции. Автоматически повторяться не будет.'
      target.trial = true
    }
  }
  return periods
}

export function exclusion(d: Diary, draft: Draft, date: string, p: Product) {
  if (p.kind === 11) return 'Отдельный уход за волосами.'
  if (!availableProduct(date, p) || !draft.available.includes(p.id))
    return 'Нет в доступной коллекции или средство отложено, закончилось либо просрочено.'
  if (active(p))
    return draft.activeChoice?.id === p.id && !draft.activeChoice.confirmed
      ? 'Подтверди инструкцию и ограничения в разделе «Активный вечер».'
      : 'Альтернативный актив. В разделе «Активный вечер» можно согласовать одно средство отдельно.'
  if (trouble(latestFeel(d, date)) && !base(p) && p.kind !== 10)
    return 'Дополнение на паузе из-за последней записи о дискомфорте.'
  if (!draft.familiar.includes(p.id))
    return 'Новое средство. Сначала сверка инструкции и проверка переносимости.'
  if (draft.goal === 3 && !base(p) && p.kind !== 10) return 'Выбрана минимальная программа.'
  if (p.kind === 5 || p.kind === 9 || p.id === 'P17')
    return 'Процедура по подтверждённой инструкции. Можно выбрать отдельно на подходящий день.'
  if (p.kind === 8) return 'Локальный шаг по потребности. Доступен для ручного выбора.'
  return 'Оставлено как альтернатива. В программе уже есть шаг этой роли или другое дополнение.'
}

export function applyProgram(d: Diary, draft: Draft, start: string) {
  const available = draft.available.filter((id) =>
    d.products.some((p) => p.id === id && availableProduct(start, p)),
  )
  const program: Program = {
    ...draft,
    id: crypto.randomUUID(),
    start,
    created: new Date().toISOString(),
    available,
    familiar: draft.familiar.filter((id) => available.includes(id)),
  }
  if (
    program.activeChoice &&
    (!program.activeChoice.confirmed ||
      !available.includes(program.activeChoice.id) ||
      !selectedActive(program, get(d, program.activeChoice.id)))
  )
    delete program.activeChoice
  program.familiarVersions = Object.fromEntries(program.familiar.map((id) => [id, get(d, id).version]))
  program.familiarKinds = Object.fromEntries(program.familiar.map((id) => [id, get(d, id).kind]))
  const baseWeek = proposeWeek(d, program, start, false)
  const firstWeek = proposeWeek(d, program, start)
  const rotation = draft.mode === 'rotation' ? rotationSchedule(d, program, start) : undefined
  if (rotation) {
    program.end = rotation.end
    program.introductions = rotation.introductions
    delete program.trial
  }
  if (!firstWeek.some((p) => p.trial)) delete program.trial
  d.programs.push(program)
  function record(p: ProposedPeriod, once: boolean): PlanRecord {
    return {
      id: crypto.randomUUID(),
      start: once ? p.date : start,
      period: p.period,
      once,
      weekday: once ? undefined : gap(start, p.date),
      ids: p.ids,
      reasons: p.reasons,
      programId: program.id,
      productVersions: Object.fromEntries(p.ids.map((id) => [id, get(d, id).version])),
      productKinds: Object.fromEntries(p.ids.map((id) => [id, get(d, id).kind])),
    }
  }
  d.plans.push(
    ...baseWeek.map((p) => record(p, false)),
    ...(rotation ? rotation.periods : firstWeek.filter((p) => p.trial)).map((p) => record(p, true)),
  )
  for (const p of baseWeek) for (const id of p.ids) if (!placeholder(id)) get(d, id).status = 'В уходе'
  if (rotation)
    for (const id of new Set(rotation.periods.flatMap((p) => p.ids)))
      if (!rotation.introductions.some((i) => i.id === id) && !placeholder(id))
        get(d, id).status = 'В уходе'
  // Сохранённые факты и явные однодневные исключения остаются в истории.
  for (const period of [0, 1] as const) {
    const row = d.days[start]?.[key(period)]
    if (
      row &&
      !row.marks.length &&
      !row.short &&
      scheduled(d, start, period)?.programId === program.id
    ) {
      delete d.days[start][key(period)]
    }
  }
  d.started = true
  return program
}

export function upcomingUses(d: Diary, start: string) {
  const uses = new Map<string, { date: string; period: Period; conditional?: boolean }>()
  const program = currentProgram(d, start)
  const horizon = program?.end ? Math.max(14, gap(start, program.end) + 1) : 14
  for (let i = 0; i < horizon; i++) {
    const date = shift(start, i)
    for (const period of [0, 1] as const) {
      const r = routine(d, date, period)
      for (const id of r.shown)
        if (!uses.has(id) && !r.state.marks.some((m) => m.id === id)) uses.set(id, { date, period })
      for (const id of r.pending) if (!uses.has(id)) uses.set(id, { date, period, conditional: true })
    }
  }
  return uses
}
export function nextUse(d: Diary, id: string, start: string) {
  return upcomingUses(d, start).get(id)
}
