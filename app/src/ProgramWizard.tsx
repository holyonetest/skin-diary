import { useState } from 'react'
import { CalendarRange, Check, ChevronLeft, ChevronRight, Moon, Sparkles, Sun } from 'lucide-react'
import { Bottle } from './Bottle'
import {
  base,
  active,
  caution,
  approveIntroduction,
  adaptationPaused,
  introducedUse,
  introductionNeedsReview,
  recordIntroductionFeedback,
  currentProgram,
  display,
  get,
  gap,
  goals,
  introductionReason,
  names,
  routine,
  scheduled,
  shift,
  type Product,
  type Introduction,
  type Program,
} from './model'
import {
  applyProgram,
  availableProduct,
  defaultDraft,
  exclusion,
  explainProduct,
  role,
  rotationSchedule,
  type Draft,
  type ProposedPeriod,
} from './program'
import { Field, Sheet, Toggle, useDiary } from './ui'

export function ProgramCard({ date }: { date: string }) {
  const { d, today } = useDiary()
  const current = currentProgram(d, date)
  const activeWeek = current?.end && current.end >= date
    ? Math.floor(gap(current.start, date) / 7) + 1
    : undefined
  const totalWeeks = current?.end ? Math.ceil((gap(current.start, current.end) + 1) / 7) : undefined
  const [open, show] = useState(false)
  return (
    <>
      <button className="program-card" onClick={() => show(true)}>
        <span className="program-icon">{current ? <CalendarRange /> : <Sparkles />}</span>
        <span className="grow">
          <b>{current ? 'Моя программа ухода' : 'Составить умный уход'}</b>
          <small>
            {current
              ? current.end
                ? current.end < today
                  ? 'Программа завершена · пересобрать'
                  : `Неделя ${activeWeek} из ${totalWeeks} · до ${display(current.end)}`
                : 'Обнови программу, чтобы познакомиться с новыми средствами'
              : 'Подобрать утренние и вечерние шаги'}
          </small>
        </span>
        <ChevronRight size={20} />
      </button>
      {open && <ProgramSheet date={date < today ? today : date} close={() => show(false)} />}
    </>
  )
}

export function ProgramSheet({
  date,
  close,
  replacement,
  editing = false,
}: {
  date: string
  close: () => void
  replacement?: Product
  editing?: boolean
}) {
  const { d, commit, today, openDay } = useDiary()
  const current = currentProgram(d, date)
  const [phase, setPhase] = useState<'view' | 'setup' | 'preview'>(
    current &&
      current.mode === 'rotation' &&
      current.end &&
      current.end >= date &&
      !replacement &&
      !editing
      ? 'view'
      : 'setup',
  )
  const [draft, setDraft] = useState<Draft>(() => {
    const initial = defaultDraft(d, date)
    initial.mode = 'rotation'
    if (
      replacement &&
      availableProduct(date, replacement) &&
      !initial.available.includes(replacement.id)
    )
      initial.available.push(replacement.id)
    return initial
  })
  const [start, setStart] = useState(date)
  const [week, setWeek] = useState(
    current?.end && current.end >= date ? Math.max(0, Math.floor(gap(current.start, date) / 7)) : 0,
  )
  const update = (patch: Partial<Draft>) => setDraft((old) => ({ ...old, ...patch }))
  const rotation = rotationSchedule(d, draft, start)
  const proposal = rotation.periods
  const used = new Set(proposal.flatMap((p) => p.ids))
  const visible = d.products.filter((p) => p.kind !== 11)
  const viewStart = current?.end && current.end >= date ? current.start : date
  const viewWeeks =
    current?.end && current.end >= date ? Math.ceil((gap(viewStart, current.end) + 1) / 7) : 1
  const planned = Array.from({ length: 7 }, (_, i) => shift(viewStart, week * 7 + i)).flatMap((day) =>
    ([0, 1] as const).map((period) => {
      const r = routine(d, day, period)
      return {
        date: day,
        period,
        ids: [...r.shown, ...r.pending],
        pending: r.pending,
        reasons: r.explanations,
        notes: r.notes,
        manual: !r.program,
        trial: !!r.program?.introductions?.some((i) => i.first === day && r.pending.includes(i.id)),
      }
    }),
  )
  function toggleAvailable(p: Product, value: boolean) {
    update({
      available: value ? [...draft.available, p.id] : draft.available.filter((id) => id !== p.id),
      familiar: value ? draft.familiar : draft.familiar.filter((id) => id !== p.id),
      trial: undefined,
      activeChoice: !value && draft.activeChoice?.id === p.id ? undefined : draft.activeChoice,
    })
  }
  function toggleFamiliar(p: Product, value: boolean) {
    update({
      familiar: value ? [...draft.familiar, p.id] : draft.familiar.filter((id) => id !== p.id),
      trial: undefined,
    })
  }
  async function accept() {
    if (await commit((data) => applyProgram(data, draft, start))) close()
  }
  return (
    <Sheet
      title={
        phase === 'view'
          ? 'Моя программа'
          : phase === 'setup'
            ? 'Составим умный уход'
            : 'Предложенная программа'
      }
      close={close}
    >
      {phase === 'view' && current && (
        <>
          <div className="program-intro">
            <CalendarRange size={24} />
            <div>
              <h3>{goals[current.goal]}</h3>
              <p>
                С {display(current.start)}{' '}
                {current.end ? 'до ' + display(current.end) : '· прежняя недельная схема'}
              </p>
            </div>
          </div>
          <WeekSelect week={week} setWeek={setWeek} weeks={viewWeeks} start={viewStart} />
          <WeekRows
            periods={planned}
            introductions={current.introductions}
            onOpenDay={(day) => {
              close()
              openDay(day)
            }}
          />
          <p className="subtle">
            Чтобы поменять один день, открой его в календаре и выбери «Изменить план».
          </p>
          {current.introductions && (
            <IntroductionOverview introductions={current.introductions} program={current} />
          )}
          <button
            className="primary"
            onClick={() => {
              setStart(today)
              setWeek(0)
              setPhase('setup')
            }}
          >
            Пересобрать программу
          </button>
          {d.programs.length > 1 && (
            <details>
              <summary>Предыдущие программы</summary>
              <div className="stack compact">
                {[...d.programs]
                  .reverse()
                  .filter((p) => p.id !== current.id)
                  .map((p) => (
                    <button
                      className="soft"
                      key={p.id}
                      onClick={() => {
                        setDraft({
                          goal: p.goal,
                          mode: 'rotation',
                          available: p.available,
                          familiar: p.familiar.filter((id) => {
                            const product = get(d, id)
                            return (
                              (p.familiarVersions?.[id] === undefined ||
                                p.familiarVersions[id] === product.version) &&
                              (p.familiarKinds?.[id] === undefined ||
                                p.familiarKinds[id] === product.kind)
                            )
                          }),
                        })
                        setStart(today)
                        setWeek(0)
                        setPhase('setup')
                      }}
                    >
                      {goals[p.goal]} · {display(p.start)}
                    </button>
                  ))}
              </div>
            </details>
          )}
        </>
      )}
      {phase === 'setup' && (
        <>
          <div className="program-intro">
            <Sparkles size={24} />
            <div>
              <h3>Какой уход тебе удобен?</h3>
              <p>Подберём простой план из твоей косметички.</p>
            </div>
          </div>
          <div className="program-goals" role="group" aria-label="Предпочтение ухода">
            {goals.map((goal, i) => (
              <button
                key={goal}
                aria-pressed={draft.goal === i}
                onClick={() => update({ goal: i, trial: undefined })}
              >
                <b>{goal}</b>
                <small>
                  {
                    [
                      'База и чередование всей подходящей коллекции',
                      'База и постепенное знакомство с дополнениями',
                      'База и отдельные утренние шаги для глаз',
                      'Только подтверждённая база и SPF',
                    ][i]
                  }
                </small>
                {draft.goal === i && <Check size={18} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <h3>Что есть и уже подходит?</h3>
          <p className="subtle">
            Средства, которые ты отметила в косметичке, уже учтены. При необходимости уточни наличие и
            знакомство.
          </p>
          <button
            className="soft"
            onClick={() =>
              update({ available: visible.filter((p) => availableProduct(start, p)).map((p) => p.id) })
            }
          >
            Выбрать всё имеющееся
          </button>
          <div className="program-selection">
            {replacement && (
              <>
                <p className="subtle">
                  Возможная замена. Подтверди наличие и знакомство с этой упаковкой, чтобы учесть её при
                  подборе.
                </p>
                <ProductChoice
                  p={replacement}
                  draft={draft}
                  date={start}
                  available={toggleAvailable}
                  familiar={toggleFamiliar}
                />
              </>
            )}
            {visible
              .filter((p) => p.id !== replacement?.id && (base(p) || p.kind === 10))
              .map((p) => (
                <ProductChoice
                  key={p.id}
                  p={p}
                  draft={draft}
                  date={start}
                  available={toggleAvailable}
                  familiar={toggleFamiliar}
                />
              ))}
          </div>
          <details>
            <summary>
              Остальная косметичка · {draft.familiar.length} знакомых, {draft.available.length} в наличии
            </summary>
            <div className="program-selection">
              {visible
                .filter((p) => p.id !== replacement?.id && !base(p) && p.kind !== 10)
                .map((p) => (
                  <ProductChoice
                    key={p.id}
                    p={p}
                    draft={draft}
                    date={start}
                    available={toggleAvailable}
                    familiar={toggleFamiliar}
                  />
                ))}
            </div>
          </details>
          <details className="program-trial" open={!!draft.activeChoice || undefined}>
            <summary>Активный вечер (по желанию)</summary>
            <div className="stack compact">
              <p>
                Выбери одно средство с ретиноидом или отшелушивающее. Я распределю отдельные вечера и
                сохраню восстановительные дни.
              </p>
              <label>
                Активное средство
                <select
                  aria-label="Активное средство"
                  value={draft.activeChoice?.id ?? ''}
                  onChange={(e) => {
                    const p = get(d, e.target.value)
                    update({
                      activeChoice: p
                        ? { id: p.id, version: p.version, frequency: 1, ready: false, confirmed: false }
                        : undefined,
                    })
                  }}
                >
                  <option value="">Пропустить активный этап</option>
                  {visible
                    .filter(
                      (p) => active(p) && draft.available.includes(p.id) && availableProduct(start, p),
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              {!draft.activeChoice &&
                draft.available.some((id) => ['P12', 'P18', 'P03', 'P04'].includes(id)) && (
                  <button
                    className="soft"
                    onClick={() => {
                      const id = ['P12', 'P18', 'P03', 'P04'].find(
                        (id) => draft.available.includes(id) && availableProduct(start, get(d, id)),
                      )
                      if (id) {
                        const p = get(d, id)
                        update({
                          activeChoice: {
                            id,
                            version: p.version,
                            frequency: 1,
                            ready: false,
                            confirmed: false,
                          },
                        })
                      }
                    }}
                  >
                    Предложить один актив для лица
                  </button>
                )}
              {draft.activeChoice && (
                <>
                  <p>{get(d, draft.activeChoice.id).instruction}</p>
                  {get(d, draft.activeChoice.id).retinoid && (
                    <p className="hint">
                      {caution} Для утреннего ухода нужна имеющаяся солнцезащита широкого спектра.
                    </p>
                  )}
                  <a
                    href="https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/retinoid-retinol"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Рекомендации по ретиноидам
                  </a>
                  <Toggle
                    label="Уже применяла эту упаковку и переношу"
                    value={draft.activeChoice.ready}
                    change={(ready) => update({ activeChoice: { ...draft.activeChoice!, ready } })}
                  />
                  <label>
                    Частота, разрешённая инструкцией
                    <select
                      aria-label="Частота активного ухода"
                      value={draft.activeChoice.frequency}
                      onChange={(e) =>
                        update({
                          activeChoice: {
                            ...draft.activeChoice!,
                            frequency: Number(e.target.value) as 1 | 2,
                            confirmed: false,
                          },
                        })
                      }
                    >
                      <option value={1}>Один вечер в неделю</option>
                      <option value={2}>Два разнесённых вечера в неделю</option>
                    </select>
                  </label>
                  <Toggle
                    label="Проверила этикетку, ограничения, частоту и наличие солнцезащиты; согласна на активные вечера"
                    value={draft.activeChoice.confirmed}
                    change={(confirmed) =>
                      update({ activeChoice: { ...draft.activeChoice!, confirmed } })
                    }
                  />
                  {!draft.activeChoice.confirmed && (
                    <small>
                      После подтверждения актив появится в расписании. Если средство новое, потребуется
                      знакомство и проверка переносимости.
                    </small>
                  )}
                </>
              )}
            </div>
          </details>
          <div className="program-savebar">
            <button
              className="primary"
              onClick={() => {
                setWeek(0)
                setPhase('preview')
              }}
            >
              <Sparkles size={18} /> Посмотреть программу
            </button>
          </div>
          {current && (
            <button className="link" onClick={() => setPhase('view')}>
              Вернуться к текущей программе
            </button>
          )}
        </>
      )}
      {phase === 'preview' && (
        <>
          <div className="program-intro">
            <CalendarRange size={24} />
            <div>
              <h3>{goals[draft.goal]}</h3>
              <p>
                {display(start)} — {display(rotation.end)} · {rotation.weeks} нед. ·{' '}
                {rotation.introductions.length} знакомств
              </p>
            </div>
          </div>
          {!proposal.some((p) => p.ids.some((id) => get(d, id).kind === 10)) && (
            <p className="hint">
              Подтверждённое средство SPF отсутствует. Добавь имеющуюся солнцезащиту в косметичке, если
              она есть.
            </p>
          )}
          {!proposal.some((p) => p.ids.some((id) => get(d, id).kind === 1)) && (
            <p className="hint">Нет подтверждённого средства для очищения.</p>
          )}
          {!proposal.some((p) => p.ids.some((id) => get(d, id).kind === 7)) && (
            <p className="hint">Нет подтверждённого базового крема.</p>
          )}
          <p className="subtle">
            Открой неделю и день, чтобы увидеть порядок. Новые средства получат свои даты и будут
            чередоваться после проверки переносимости.
          </p>
          <IntroductionOverview introductions={rotation.introductions} />
          <WeekSelect week={week} setWeek={setWeek} weeks={rotation.weeks} start={start} />
          <WeekRows
            introductions={rotation.introductions}
            periods={proposal.slice(week * 14, week * 14 + 14).map((p) => {
              const existing = scheduled(d, p.date, p.period)
              const saved = d.days[p.date]?.[p.period ? 'pm' : 'am']
              if ((existing?.once && !existing.programId) || saved?.marks.length || saved?.short) {
                const r = routine(d, p.date, p.period)
                return {
                  ...p,
                  ids: [...r.shown, ...r.pending],
                  pending: r.pending,
                  reasons: r.explanations,
                  manual: true,
                }
              }
              return p
            })}
          />
          <details>
            <summary>Почему остальные средства не вошли · {d.products.length - used.size}</summary>
            <div className="program-selection">
              {d.products
                .filter((p) => !used.has(p.id))
                .map((p) => (
                  <div className="program-product" key={p.id}>
                    <Bottle p={p} />
                    <div>
                      <b>{p.name}</b>
                      <small>{exclusion(d, draft, start, p)}</small>
                    </div>
                  </div>
                ))}
            </div>
          </details>
          <p className="subtle">
            Подтверждение обновит будущие повторяющиеся шаги с {display(start)}. Факты и ручные планы на
            отдельные даты сохранятся. Неполные составы требуют сверки с упаковкой.
          </p>
          <div className="program-savebar">
            <button className="primary" onClick={accept}>
              <Check size={20} /> Подтвердить программу
            </button>
            <button className="link" onClick={() => setPhase('setup')}>
              Изменить выбор
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}

function ProductChoice({
  p,
  draft,
  date,
  available,
  familiar,
}: {
  p: Product
  draft: Draft
  date: string
  available: (p: Product, v: boolean) => void
  familiar: (p: Product, v: boolean) => void
}) {
  const eligible = availableProduct(date, p)
  const present = draft.available.includes(p.id)
  return (
    <div className="program-choice">
      <div className="program-product">
        <Bottle p={p} />
        <div>
          <b>{p.name}</b>
          <small>{role(p)}</small>
        </div>
      </div>
      {eligible ? (
        <>
          <label className="toggle">
            <input
              type="checkbox"
              aria-label={'В наличии · ' + p.name}
              checked={present}
              onChange={(e) => available(p, e.target.checked)}
            />
            В наличии
          </label>
          {present && !p.retinoid && p.kind !== 2 && (
            <label className="toggle">
              <input
                type="checkbox"
                aria-label={'Знакомо и подходит · ' + p.name}
                checked={draft.familiar.includes(p.id)}
                onChange={(e) => familiar(p, e.target.checked)}
              />
              Знакомо и подходит
            </label>
          )}
        </>
      ) : (
        <small>Недоступно по текущему статусу или сроку годности</small>
      )}
    </div>
  )
}

function WeekSelect({
  week,
  setWeek,
  weeks,
  start,
}: {
  week: number
  setWeek: (n: number) => void
  weeks: number
  start: string
}) {
  return (
    <div className="program-week-select">
      <button className="icon" aria-label="Предыдущая неделя программы" disabled={week <= 0} onClick={() => setWeek(week - 1)}><ChevronLeft size={20} /></button>
      <label className="catalog-role">
      Неделя программы
      <select
        aria-label="Неделя программы"
        value={Math.min(week, weeks - 1)}
        onChange={(e) => setWeek(+e.target.value)}
      >
        {Array.from({ length: weeks }, (_, i) => (
          <option key={i} value={i}>
            Неделя {i + 1} · {display(shift(start, i * 7))} — {display(shift(start, i * 7 + 6))}
          </option>
        ))}
      </select>
      </label>
      <button className="icon" aria-label="Следующая неделя программы" disabled={week >= weeks - 1} onClick={() => setWeek(week + 1)}><ChevronRight size={20} /></button>
    </div>
  )
}

function IntroductionItem({ intro, program }: { intro: Introduction; program?: Program }) {
  const { d, today, commit } = useDiary()
  const p = get(d, intro.id)
  const [minutes, setMinutes] = useState(p.seconds ? String(p.seconds / 60) : '')
  const why = program && introductionReason(d, program, intro, today)
  const earlyWhy = program && introductionReason(d, program, intro, today, true)
  const used = introducedUse(d, intro, today)
  const feedback = intro.feedback?.at(-1)
  return (
    <section className="program-trial stack compact">
      <div className="program-product">
        <Bottle p={p} />
        <div>
          <b>{p.name}</b>
          <small>
            Проверка с {display(intro.testStart)} · знакомство с {display(intro.first)}
          </small>
          <small>
            {feedback?.result === 'discomfort'
              ? 'На паузе после отметки о дискомфорте'
              : intro.approved
                ? 'Подтверждено ' + display(intro.approved)
                : 'Ожидает подтверждения переносимости'}
          </small>
        </div>
      </div>
      {program && !intro.approved && (
        <>
          <p>
            {today < intro.testStart
              ? 'Проверка запланирована позже. Если уже проверила именно эту упаковку, можно подтвердить раньше.'
              : 'Проверь инструкцию и переносимость до первого нанесения в обычном уходе.'}
          </p>
          <a
            href="https://www.aad.org/public/everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products"
            target="_blank"
            rel="noreferrer"
          >
            Как проверить переносимость
          </a>
          {why && <small>{why}</small>}
          {['P09', 'P17'].includes(p.id) && !p.seconds && (
            <>
              <Field
                label="Длительность по упаковке, мин"
                type="number"
                min="1"
                max="720"
                value={minutes}
                change={setMinutes}
              />
              <button
                className="soft"
                disabled={
                  !minutes || !Number.isInteger(Number(minutes) * 60) || +minutes < 1 || +minutes > 720
                }
                onClick={() =>
                  commit((data) => {
                    get(data, p.id).seconds = Number(minutes) * 60
                  })
                }
              >
                Сохранить длительность
              </button>
            </>
          )}
          {!why && (
            <button
              className="soft"
              onClick={() =>
                commit((data) => {
                  approveIntroduction(data, program.id, intro.id, today)
                })
              }
            >
              Проверила инструкцию и переносимость · включить
            </button>
          )}
          {why && !earlyWhy && today < intro.first && (
            <button
              className="soft"
              onClick={() =>
                commit((data) => {
                  approveIntroduction(data, program.id, intro.id, today, true)
                })
              }
            >
              Уже проверила инструкцию и переносимость · включить сейчас
            </button>
          )}
        </>
      )}
      {program &&
        today >= intro.testStart &&
        (used || !intro.approved) &&
        availableProduct(today, p) && (
          <>
            <p>
              {used
                ? 'Как кожа чувствует себя после знакомства?'
                : 'Если во время проверки появился дискомфорт, его можно отметить сразу.'}
            </p>
            {feedback && (
              <small>
                Последняя оценка · {display(feedback.date)} ·{' '}
                {feedback.result === 'comfortable' ? 'Комфортно' : 'Дискомфорт'}
              </small>
            )}
            {used && (
              <button
                className="soft"
                disabled={feedback?.date === today && feedback.result === 'comfortable'}
                onClick={() =>
                  commit((data) => {
                    recordIntroductionFeedback(data, program.id, intro.id, today, 'comfortable')
                  })
                }
              >
                После средства комфортно
              </button>
            )}
            <button
              className="soft"
              onClick={() =>
                commit((data) => {
                  recordIntroductionFeedback(data, program.id, intro.id, today, 'discomfort')
                })
              }
            >
              После средства был дискомфорт · поставить на паузу
            </button>
            <small>
              Оценка помогает изменить будущие предложения. Совпадение по времени само по себе не
              определяет причину реакции.
            </small>
          </>
        )}
    </section>
  )
}

function IntroductionOverview({
  introductions,
  program,
}: {
  introductions: Introduction[]
  program?: Program
}) {
  if (!introductions.length) return null
  return (
    <details className="program-trial">
      <summary>Знакомство с косметикой · {introductions.length} средств</summary>
      <div className="stack compact">
        <p>
          Проверка следующего средства начинается через две недели. Даты применения предварительные,
          после личного подтверждения средство войдёт в обычное чередование.
        </p>
        {introductions.map((intro) => (
          <IntroductionItem key={intro.id} intro={intro} program={program} />
        ))}
      </div>
    </details>
  )
}

export function TodayIntroduction({ date }: { date: string }) {
  const { d, today, commit } = useDiary()
  const program = currentProgram(d, date)
  if (!program || date !== today) return null
  const active = program.introductions?.find(
    (i) => !i.approved && i.testStart <= today && availableProduct(today, get(d, i.id)),
  )
  const activeReview = program.introductions?.find(
    (i) =>
      i.id === program.activeChoice?.id &&
      !i.approved &&
      i.id !== active?.id &&
      availableProduct(today, get(d, i.id)),
  )
  const review = [...(program.introductions ?? [])]
    .reverse()
    .find(
      (i) =>
        introducedUse(d, i, today) &&
        availableProduct(today, get(d, i.id)) &&
        (!i.feedback?.length || introductionNeedsReview(d, i, today)),
    )
  if (!active && !activeReview && !review && !adaptationPaused(d, today)) return null
  return (
    <>
      {adaptationPaused(d, today) && (
        <div className="card stack compact">
          <p className="hint">
            Программа адаптирована: оставлена привычная база, знакомства и дополнения на паузе. Уточни
            самочувствие. Средства, отложенные после дискомфорта, не вернутся автоматически.
          </p>
          <button
            className="soft"
            onClick={() =>
              commit((data) => {
                const row = (data.days[today] ??= {})
                ;(row.skin ??= {}).feel = [0]
              })
            }
          >
            Кожа сейчас комфортна · обновить план
          </button>
        </div>
      )}
      {review && (
        <details className="card program-trial" open>
          <summary>Как кожа после нового средства?</summary>
          <IntroductionItem intro={review} program={program} />
        </details>
      )}
      {active && (
        <details className="card program-trial" open>
          <summary>
            {today < active.first ? 'Проверка переносимости' : 'Можно подтвердить знакомство'} ·{' '}
            {get(d, active.id).name}
          </summary>
          <IntroductionItem intro={active} program={program} />
        </details>
      )}
      {activeReview && (
        <details className="card program-trial">
          <summary>Запланирован активный уход · {get(d, activeReview.id).name}</summary>
          <IntroductionItem intro={activeReview} program={program} />
        </details>
      )}
    </>
  )
}

type VisiblePeriod = ProposedPeriod & { manual?: boolean; notes?: string[] }
function WeekRows({
  periods,
  onOpenDay,
  introductions = [],
}: {
  periods: VisiblePeriod[]
  onOpenDay?: (day: string) => void
  introductions?: Introduction[]
}) {
  const { d } = useDiary()
  const dates = [...new Set(periods.map((p) => p.date))]
  return (
    <div className="program-week">
      {dates.map((date) => {
        const dayPeriods = periods.filter((p) => p.date === date)
        const testing = introductions.find(
          (i) => i.testStart <= date && date < i.first && (!i.approved || i.approved > date),
        )
        const extras = [...new Set(dayPeriods.flatMap((p) => p.ids))]
          .map((id) => get(d, id))
          .filter((p) => !base(p) && p.kind !== 10)
        const preview = extras.length ? extras : [...new Set(dayPeriods.flatMap((p) => p.ids))].map((id) => get(d, id))
        return (
          <details className="program-day" key={date}>
            <summary>
              <span>
                <b>{display(date, { weekday: 'short', day: 'numeric', month: 'long' })}</b>
                <small>
                  {extras.length
                    ? extras.map((p) => p.name).join(' · ')
                    : dayPeriods.some((p) => p.ids.length)
                      ? 'Базовый уход'
                      : 'Нет шагов'}{' '}
                  · шагов {dayPeriods.flatMap((p) => p.ids).length}
                  {dayPeriods.some((p) => p.pending?.length) ? ' · есть условное знакомство' : ''}
                </small>
                {testing && <small>Проверка переносимости · {get(d, testing.id).name}</small>}
                {preview.length > 0 && <span className="program-day-packs" aria-hidden="true">
                  {preview.slice(0, 3).map((p) => <Bottle key={p.id} p={p} />)}
                  {preview.length > 3 && <small>+{preview.length - 3}</small>}
                </span>}
              </span>
            </summary>
            {testing && (
              <p className="hint">
                Предусмотрена проверка инструкции и переносимости {get(d, testing.id).name}. Первое
                обычное применение с {display(testing.first)} после твоего подтверждения.
              </p>
            )}
            {periods
              .filter((p) => p.date === date)
              .map((p) => (
                <section key={p.period} className="program-period stack compact">
                  <h3 className="flex items-center gap-2">
                    {p.period ? <Moon size={18} /> : <Sun size={18} />}
                    {names[p.period]} {p.trial && <small>· знакомство</small>}
                  </h3>
                  {p.manual && <small>Сохранённый или ручной план дня</small>}
                  {p.ids.map((id) => (
                    <div className="program-product" key={id}>
                      <Bottle p={get(d, id)} />
                      <div>
                        <b>{get(d, id).name}</b>
                        {p.pending?.includes(id) && <small>После подтверждения переносимости</small>}
                        <small>
                          {p.reasons[id] ||
                            (p.manual ? 'Выбрано в плане дня.' : explainProduct(get(d, id)))}
                        </small>
                      </div>
                    </div>
                  ))}
                  {!p.ids.length && <small>Нет подтверждённых шагов</small>}
                  {p.notes?.map((note) => (
                    <small className="hint" key={note}>
                      {note}
                    </small>
                  ))}
                </section>
              ))}
            {onOpenDay && (
              <button className="soft" onClick={() => onOpenDay(date)}>
                Открыть день в календаре
              </button>
            )}
          </details>
        )
      })}
    </div>
  )
}
