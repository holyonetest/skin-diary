import { useRef, useState, type PointerEvent } from 'react'
import {
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleMinus,
  NotebookPen,
  Heart,
  Sparkles,
  Play,
  CloudMoon,
  Minus,
  Moon,
  Plus,
  SlidersHorizontal,
  Sun,
  Undo2,
} from 'lucide-react'
import {
  symptoms,
  caution,
  changeMark,
  dateOf,
  display,
  get,
  key,
  label,
  local,
  placeholder,
  reason,
  removeMakeupPlan,
  routine,
  shift,
  warning,
  trouble,
  doctor,
  evenings,
  eveningInfo,
  latestFeel,
  type Diary,
  type Period,
  type Product,
  type Session,
} from './model'
import { Choices, PeriodSwitch, Sheet, useDiary, Toggle } from './ui'
import { Bottle } from './Bottle'
import { Countdown, Detail, List, Plan } from './Catalog'
import { Journal } from './Journal'
import { Gallery } from './Photos'
import { Setup } from './Settings'
import { ProgramCard, TodayIntroduction } from './ProgramWizard'
import { explainProduct } from './program'
export function Routine({
  date,
  period,
  calendar = false,
}: {
  date: string
  period: Period
  calendar?: boolean
}) {
  const { d, commit, today } = useDiary()
  const [confirmed, confirm] = useState<string[]>([])
  const [entryDate, setEntryDate] = useState(date)
  const [sheet, open] = useState(''),
    [id, pick] = useState(''),
    [other, select] = useState<Product>()
  const [guided, guide] = useState(false)
  const r = routine(d, date, period),
    { state, shown, actual, extras, notes, done, finished } = r
  const { marks, short } = state
  const skin = d.days[date]?.skin
  const evening = eveningInfo(d, date)
  const next = shown.find((code) => !marks.some((m) => m.id === code))
  const photoDue =
    d.photoReminder &&
    date === today &&
    !d.photos.some((p) => p.date >= shift(today, -6) && p.date <= today)
  // До первого выбора показываем доступную базу. Прошлые факты остаются такими, как внесены.
  function proposed(code: string) {
    const candidate = code === 'wash' ? 'P01' : code === 'cream' ? 'P05' : ''
    if (
      !candidate ||
      date < today ||
      marks.some((m) => m.id === code || m.id === candidate) ||
      state.plan.includes(candidate)
    )
      return code
    const product = get(d, candidate)
    return reason(d, date, period, product, actual) ? code : candidate
  }
  const pending = shown.filter((code) => proposed(code) !== code)
  const p = get(d, proposed(id))
  const close = () => {
    open('')
    select(undefined)
    pick('')
    confirm([])
    setEntryDate(date)
    guide(false)
  }
  const future = date > today
  const title = short ? 'Короткий вечер' : period ? 'Вечерний уход' : 'Утренний уход'
  const change = async (fn: (s: Session) => void, prompt = false) => {
    const s = structuredClone(state)
    fn(s)
    if (
      await commit((data) => {
        ;(data.days[date] ??= {})[key(period)] = s
      })
    ) {
      const following =
        guided && shown.find((code) => !s.marks.some((m) => m.id === code || m.id === proposed(code)))
      close()
      if (following) {
        guide(true)
        pick(following)
        open('step')
        return
      }
      if (
        period &&
        prompt &&
        shown.length &&
        shown.every((code) => s.marks.some((m) => m.id === code || m.id === proposed(code))) &&
        !skin?.evening
      )
        open('journal')
    }
  }
  const mark = (code: string) => marks.find((m) => m.id === code)
  function record(s: Session, code: string, done = true) {
    const chosen = proposed(code)
    if (chosen !== code) s.plan = s.plan.map((x) => (x === code ? chosen : x))
    changeMark(s, chosen, done, get(d, chosen).version)
  }
  const toggle = (code: string) =>
    change((s) => {
      if (mark(code)?.done) changeMark(s, code)
      else record(s, code)
    }, true)
  const complete = () =>
    change((s) => {
      for (const code of shown) {
        if (finished && mark(code)?.done) changeMark(s, code)
        else if (!mark(code)) record(s, code)
      }
    }, !finished)
  const why = other ? reason(d, date, period, other, actual) : ''
  const makeup = async () => {
    await commit((data) => {
      const row = (data.days[date] ??= {})
      ;(row.skin ??= {}).makeup = !skin?.makeup
      if (row.pm && !row.skin.makeup) removeMakeupPlan(row.pm)
    })
  }
  return (
    <>
      {!calendar && <TodayIntroduction date={date} />}
      {r.program && next && date === today && (
        <button
          className="primary program-start"
          onClick={() => {
            guide(true)
            pick(next)
            open('step')
          }}
        >
          <Play size={18} /> {done ? 'Продолжить уход' : 'Начать уход'}
        </button>
      )}
      <section className={'card care ' + (done === shown.length && done ? 'complete' : '')}>
        <div className="care-heading flex items-center justify-between gap-2">
          <h2>{title}</h2>
          <span className="counter" role="status" aria-atomic="true">
            <span className="sr-only">Выполнено шагов </span>
            {done} из {shown.length}
            <span className="petal-meter" aria-hidden="true">
              <svg viewBox="0 0 40 40">
                <circle r="17" cx="20" cy="20" />
                <circle
                  pathLength="100"
                  r="17"
                  cx="20"
                  cy="20"
                  style={{ strokeDashoffset: 100 - (100 * done) / (shown.length || 1) }}
                />
              </svg>
              <Heart size={20} />
            </span>
          </span>
        </div>
        <div className="ritual-track" aria-hidden="true">
          <i style={{ transform: `scaleX(${done / (shown.length || 1)})` }} />
        </div>

        {r.program && (
          <p className="program-reason">
            <Sparkles size={16} />
            {short
              ? 'Оставлены базовые шаги'
              : trouble(latestFeel(d, date))
                ? 'Дополнения на паузе · уточни самочувствие сегодня'
                : 'Согласованная программа · причины в карточках шагов'}
          </p>
        )}
        {short && <p className="subtle">Сегодня можно короче. Если был макияж, сначала сними его.</p>}
        {shown.map((code, i) => {
          const product = get(d, proposed(code)),
            m = mark(code)
          return (
            <div
              className={
                'step ' +
                (m?.done ? 'taken' : '') +
                (r.program && next === code && !future ? ' next-step' : '')
              }
              key={product.id}
            >
              <button
                className="item"
                onClick={() => {
                  if (placeholder(product.id) && code !== 'remove' && !m && date >= today) {
                    open('plan')
                    return
                  }
                  pick(code)
                  open('step')
                }}
              >
                <Bottle p={product} />
                <span>
                  <span className="step-type">
                    {String(i + 1).padStart(2, '0')} · {label(product)}
                  </span>
                  <b>
                    {placeholder(code) && product.id === code && !m && code !== 'remove'
                      ? 'Выбрать средство'
                      : product.name}
                  </b>
                  {product.id !== code && <small className="proposal">Предложено</small>}
                  {m && !m.done && <small>Пропущено</small>}
                  {r.program && next === code && !future && (
                    <small className="proposal">Следующий шаг</small>
                  )}
                  {r.program && next === code && r.explanations[code] && !future && (
                    <small>{r.explanations[code]}</small>
                  )}
                </span>
              </button>
              {!future && (
                <button
                  className="check"
                  aria-label={label(product)}
                  aria-description={product.name}
                  aria-pressed={m?.done ?? false}
                  onClick={() => toggle(code)}
                >
                  <span>{m?.done ? <Check size={20} /> : m ? <Minus size={20} /> : null}</span>
                </button>
              )}
            </div>
          )
        })}
        {!shown.length && (
          <p>{date < today ? 'План на эту дату не записан.' : 'Можно добавить шаги в план.'}</p>
        )}
        {extras.map((m) => (
          <button
            key={m.id}
            className="extra"
            onClick={() => {
              pick(m.id)
              open('step')
            }}
          >
            {m.done ? <Check /> : <Minus />}
            <Bottle p={get(d, m.id)} />
            <span>
              {get(d, m.id).name}
              <small>{m.done ? 'Выполнено' : 'Пропуск'}</small>
            </span>
          </button>
        ))}
        {period === 1 && !future && (
          <button className="makeup" aria-pressed={!!skin?.makeup} onClick={makeup}>
            {skin?.makeup ? <Check size={17} /> : <Plus size={17} />}Был макияж
          </button>
        )}
      </section>
      {notes.map((t) => (
        <p className="hint" key={t}>
          {t}
        </p>
      ))}
      {!future && (
        <>
          <div className="stack compact actions">
            {shown.length > 0 && (
              <button
                className={r.program && next && date === today ? 'soft' : 'primary'}
                onClick={() => (pending.length > 1 ? open('confirm') : complete())}
                disabled={finished && !done}
              >
                {finished ? <Undo2 /> : <CheckCheck />}
                {finished ? 'Снять отметки' : 'Отметить все шаги'}
              </button>
            )}
            {period === 1 && (
              <button
                className="soft"
                onClick={() =>
                  change((s) => {
                    s.short = !short
                  })
                }
              >
                <CloudMoon />
                {short ? 'Вернуть полный уход' : 'Я устала'}
              </button>
            )}
            {r.program && date === today && (
              <button className="soft" onClick={() => open('feel')}>
                <Heart size={18} /> Как кожа чувствует себя сегодня?
              </button>
            )}
            {photoDue && period === 1 && (
              <button className="soft" onClick={() => open('photo')}>
                Добавить снимок для сравнения
              </button>
            )}
          </div>
          <div className="day-aside stack">
            <div className="diary-action">
              <button className="row" onClick={() => open('journal')}>
                <span className="book">
                  <NotebookPen />
                </span>
                <span className="grow">
                  Запись о коже
                  <small>
                    {calendar
                      ? 'Посмотреть или изменить'
                      : evening.status
                        ? 'Вечер · ' +
                          evenings[evening.status] +
                          (evening.manual ? ' (вручную)' : ' (по шагам)')
                        : skin?.newSpots !== undefined
                          ? 'Новые воспаления · ' + skin.newSpots
                          : 'Как ты себя чувствуешь?'}
                  </small>
                </span>
                {evening.status ? <ChevronRight /> : <Plus />}
              </button>
              {!calendar && (
                <div className="week">
                  <small>Записи за неделю</small>
                  <div>
                    {Array.from({ length: 7 }, (_, i) => {
                      const x = shift(date, i - 6),
                        filled = d.days[x]?.skin?.newSpots !== undefined
                      return (
                        <button
                          key={x}
                          className={filled ? 'filled' : ''}
                          onClick={() => {
                            setEntryDate(x)
                            open('journal')
                          }}
                        >
                          {display(x, { weekday: 'short' })}
                          <i>{filled ? <Check size={14} aria-hidden="true" /> : Number(x.slice(-2))}</i>
                          <span className="sr-only">
                            {' '}
                            {filled ? display(x) : display(x).replace(/^\d+\s+/, '')}
                            {filled ? ', есть запись' : ', нет записи'}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
            {!calendar && <ProgramCard date={date} />}
            {(trouble(skin) || doctor(skin)) && <p className="hint">{warning}</p>}
            {!calendar && !d.started && <Setup />}
          </div>
        </>
      )}
      <div className="links">
        {date >= today && (
          <button onClick={() => open('plan')}>
            <SlidersHorizontal size={17} />
            Изменить план
          </button>
        )}
        {!future && (
          <button onClick={() => open('other')}>
            <Plus size={18} />
            Вне плана
          </button>
        )}
      </div>
      {!period && !shown.some((code) => get(d, code).kind === 10) && (
        <small className="hint sun-tip">
          <Sun size={20} />
          Для защиты от солнца выбирай тень, головной убор и средство широкого спектра SPF 30+. Своё
          средство можно добавить в косметичке.
        </small>
      )}
      {sheet === 'confirm' && (
        <Sheet title="Что ты использовала?" close={close}>
          <p>Подтверди предложенные средства. Другие можно выбрать в плане.</p>
          {pending.map((code) => {
            const product = get(d, proposed(code))
            return (
              <div key={code} className="flex items-center gap-2">
                <Bottle p={product} />
                <Toggle
                  label={product.name}
                  value={confirmed.includes(code)}
                  change={(v) => confirm(v ? [...confirmed, code] : confirmed.filter((x) => x !== code))}
                />
              </div>
            )
          })}
          <button
            className="primary"
            disabled={!confirmed.length}
            onClick={() =>
              change((s) => {
                for (const code of shown)
                  if (!mark(code) && (!pending.includes(code) || confirmed.includes(code)))
                    record(s, code)
              }, true)
            }
          >
            <Sparkles size={18} />
            Отметить выбранное
          </button>
          <button
            className="link"
            onClick={() => {
              confirm([])
              open('plan')
            }}
          >
            Изменить план
          </button>
        </Sheet>
      )}
      {sheet === 'plan' && <Plan date={date} initial={period} close={close} />}
      {sheet === 'feel' && <FeelCheck date={date} close={close} />}
      {sheet === 'photo' && (
        <Sheet title="Фото для сравнения" close={close}>
          <Gallery date={date} add />
        </Sheet>
      )}
      {sheet === 'journal' && <Journal date={entryDate} close={close} />}
      {sheet === 'step' && (
        <Sheet title={label(p)} close={close}>
          <div className="showcase">
            <Bottle p={p} />
            <b>{p.name}</b>
          </div>
          <p>{p.instruction || 'Сверься с инструкцией на упаковке.'}</p>
          {r.program && (
            <div className="program-trial stack compact">
              <h3>Почему этот шаг?</h3>
              <p>{r.explanations[id] || explainProduct(p)}</p>
            </div>
          )}
          {!p.verified && !placeholder(p.id) && (
            <small>Сведения о составе могут быть неполными. Сверь способ нанесения с этикеткой.</small>
          )}
          {p.seconds > 0 && <Countdown seconds={p.seconds} key={p.id} />}
          {p.retinoid && <p className="hint">{caution}</p>}
          {mark(id) && (
            <small>
              Отметка внесена{' '}
              {new Date(mark(id)!.at).toLocaleString('ru-RU', { timeZone: mark(id)!.zone || undefined })}{' '}
              · {mark(id)!.zone}
            </small>
          )}
          {!future && (
            <>
              <button className="primary" onClick={() => toggle(id)}>
                {mark(id)?.done ? 'Отменить выполнение' : 'Выполнено'}
              </button>
              <button
                className="soft"
                onClick={() =>
                  change((s) => {
                    if (mark(id) && !mark(id)?.done) changeMark(s, id)
                    else record(s, id, false)
                  })
                }
              >
                <CircleMinus />
                {mark(id) && !mark(id)?.done ? 'Отменить пропуск' : 'Пропустить шаг'}
              </button>
              <button onClick={() => open('other')}>Использовала другое</button>
            </>
          )}
          {!placeholder(p.id) && (
            <>
              {!future && date === today && (
                <button className="soft" onClick={() => open('ended')}>
                  Средство закончилось
                </button>
              )}
              <button className="link" onClick={() => open('detail')}>
                О средстве и составе
              </button>
            </>
          )}
        </Sheet>
      )}
      {sheet === 'detail' && <Detail item={p} close={close} />}
      {sheet === 'ended' && <Detail item={p} close={close} ended />}
      {sheet === 'other' && (
        <Sheet title={id ? 'Использовала другое' : 'Вне плана'} close={close}>
          {other ? (
            <>
              <div className="showcase">
                <Bottle p={other} />
                <b>{other.name}</b>
              </div>
              {why && <p className="hint">{why}</p>}
              <small>Это запись факта применения. При неполном составе совместимость неизвестна.</small>
              <button
                className="primary"
                onClick={() =>
                  change((s) => {
                    if (!id && !s.plan.includes(other.id) && !why && !other.retinoid) {
                      const slot = s.plan.find(
                        (code) =>
                          placeholder(code) &&
                          get(d, code).kind === other.kind &&
                          !s.marks.some((m) => m.id === code),
                      )
                      if (slot) s.plan = s.plan.map((code) => (code === slot ? other.id : code))
                    }
                    if (id && id !== other.id) {
                      if (
                        placeholder(id) &&
                        !other.retinoid &&
                        !s.plan.includes(other.id) &&
                        !reason(d, date, period, other, actual) &&
                        other.kind === get(d, id).kind
                      ) {
                        s.plan = s.plan.map((code) => (code === id ? other.id : code))
                        changeMark(s, id)
                      } else changeMark(s, id, s.plan.includes(id) ? false : undefined)
                    }
                    changeMark(s, other.id, true, other.version)
                  })
                }
              >
                Сохранить факт
              </button>
              <button onClick={() => select(undefined)}>Выбрать другое</button>
            </>
          ) : (
            <List items={d.products} choose={select} />
          )}
        </Sheet>
      )}
    </>
  )
}
function FeelCheck({ date, close }: { date: string; close: () => void }) {
  const { d, commit } = useDiary()
  const [feel, set] = useState(d.days[date]?.skin?.feel ?? [])
  return (
    <Sheet title="Как чувствует себя кожа?" close={close}>
      {trouble(latestFeel(d, date)) && (
        <p className="hint">
          В прошлой записи был выраженный дискомфорт. Уточни самочувствие, чтобы программа могла
          обновиться.
        </p>
      )}
      <Choices
        items={symptoms}
        selected={feel}
        change={(i) =>
          set(feel.includes(i) ? feel.filter((x) => x !== i) : i ? [...feel.filter(Boolean), i] : [0])
        }
      />
      {(trouble({ feel }) || doctor({ feel })) && <p className="hint">{warning}</p>}
      <button
        className="primary"
        onClick={async () => {
          if (
            await commit((data) => {
              const row = (data.days[date] ??= {})
              ;(row.skin ??= {}).feel = feel
            })
          )
            close()
        }}
      >
        Обновить предложения
      </button>
      <button className="link" onClick={close}>
        Позже
      </button>
    </Sheet>
  )
}
function status(d: Diary, date: string, period: Period, today: string) {
  const row = d.days[date],
    ev = period && eveningInfo(d, date).status
  if (ev) return ev === 'skipped' ? 3 : ev === 'partial' ? 2 : 1
  const s = row?.[key(period)]
  if (!s?.marks.length) return date >= today && routine(d, date, period).shown.length ? 4 : 0
  if (s.marks.every((m) => !m.done)) return 3
  return s.plan
    .filter((id) => !s.short || [0, 1, 7].includes(get(d, id).kind))
    .every((id) => s.marks.some((m) => m.done && m.id === id))
    ? 1
    : 2
}
const labels = ['Нет данных', 'Выполнено', 'Частично', 'Пропуск', 'План'],
  symbols = ['·', '✓', '◐', '–', '○']
export function Calendar({ initialDate }: { initialDate?: string }) {
  const { today, d } = useDiary()
  const [date, select] = useState(initialDate ?? today),
    [period, set] = useState<Period>(1),
    [direction, setDirection] = useState(0)
  const swipe = useRef<{ x: number; y: number; horizontal: boolean } | null>(null)
  const lastSwipe = useRef(-Infinity)
  const start = date.slice(0, 8) + '01',
    first = dateOf(start)
  function month(n: number) {
    const a = dateOf(start)
    a.setMonth(a.getMonth() + n)
    setDirection(n)
    select(local(a))
  }
  function dragStart(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'touch' && e.isPrimary) {
      swipe.current = { x: e.clientX, y: e.clientY, horizontal: false }
      lastSwipe.current = -Infinity
    }
  }
  function dragMove(e: PointerEvent<HTMLDivElement>) {
    const gesture = swipe.current
    if (!gesture || !e.isPrimary) return
    const dx = e.clientX - gesture.x
    const dy = e.clientY - gesture.y
    if (!gesture.horizontal && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      gesture.horizontal = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (gesture.horizontal && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      e.currentTarget.style.animation = 'none'
      e.currentTarget.style.transition = 'none'
      e.currentTarget.style.transform = `translateX(${Math.max(-90, Math.min(90, dx))}px)`
    }
  }
  function dragEnd(e: PointerEvent<HTMLDivElement>, cancelled = false) {
    const gesture = swipe.current
    if (!gesture || !e.isPrimary) return
    swipe.current = null
    e.currentTarget.style.transition = ''
    e.currentTarget.style.transform = ''
    if (!cancelled && gesture.horizontal) {
      lastSwipe.current = performance.now()
      const dx = e.clientX - gesture.x
      if (Math.abs(dx) >= 55) month(dx > 0 ? -1 : 1)
    }
  }
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(),
    skin = d.days[date]?.skin,
    evening = eveningInfo(d, date)
  return (
    <>
      <section className="card month-card">
        <div className="flex justify-between items-center">
          <button aria-label="Предыдущий месяц" onClick={() => month(-1)}>
            <ChevronLeft />
          </button>
          <button
            className="month"
            aria-label={display(start, { month: 'long', year: 'numeric' }) + ', перейти к сегодня'}
            onClick={() => select(today)}
          >
            {display(start, { month: 'long', year: 'numeric' }).replace(/^\p{L}/u, (letter) =>
              letter.toUpperCase(),
            )}
          </button>
          <button aria-label="Следующий месяц" onClick={() => month(1)}>
            <ChevronRight />
          </button>
        </div>
        <div
          className={'grid7 ' + (direction > 0 ? 'month-forward' : direction < 0 ? 'month-back' : '')}
          key={start}
          onPointerDown={dragStart}
          onPointerMove={dragMove}
          onPointerUp={dragEnd}
          onPointerCancel={(e) => dragEnd(e, true)}
        >
          {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((x) => (
            <small key={x}>{x}</small>
          ))}
          {Array.from({ length: (first.getDay() + 6) % 7 }, (_, i) => (
            <span key={'w' + i} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const x = shift(start, i),
              am = status(d, x, 0, today),
              pm = status(d, x, 1, today),
              manual = eveningInfo(d, x).manual
            return (
              <button
                aria-pressed={x === date}
                className={'calendar-day day-am-' + am + ' day-pm-' + pm}
                aria-label={
                  display(x) +
                  ', утро ' +
                  labels[am] +
                  ', вечер ' +
                  labels[pm] +
                  (manual ? ', подтверждено вручную' : '')
                }
                key={x}
                onClick={(e) => {
                  if (e.detail && performance.now() - lastSwipe.current < 350) return
                  select(x)
                }}
              >
                <span className={x === today ? 'now' : ''}>{i + 1}</span>
                <small aria-hidden="true">
                  <i>{symbols[am]}</i>
                  <i>
                    {symbols[pm]}
                    {manual ? '*' : ''}
                  </i>
                </small>
              </button>
            )
          })}
        </div>
        <small className="legend">
          <Sun size={15} /> Утро <Moon size={15} /> Вечер
        </small>
        <small className="legend">
          {labels.map((l, i) => (
            <span key={l}>
              {symbols[i]} {l}
            </span>
          ))}
          <span>* вручную</span>
        </small>
      </section>
      <div className="date-ribbon">
        <button aria-label="Предыдущий день" onClick={() => select(shift(date, -1))}>
          <ChevronLeft size={20} />
        </button>
        <div>
          <h2>{display(date)}</h2>
          <small>{display(date, { weekday: 'long' })}</small>
        </div>
        <button aria-label="Следующий день" onClick={() => select(shift(date, 1))}>
          <ChevronRight size={20} />
        </button>
        <button
          className="date-today"
          aria-label="Сегодня — перейти к текущей дате"
          onClick={() => select(today)}
        >
          Сегодня
        </button>
      </div>
      {date <= today && (
        <section className="card stack compact day-summary" key={date}>
          <p>
            {skin?.newSpots === undefined
              ? 'Новые воспаления · Записи нет'
              : skin.newSpots === 0
                ? 'Новых воспалений нет'
                : 'Новые воспаления · ' + skin.newSpots}
          </p>
          {skin?.feel?.length ? <p>{skin.feel.map((i) => symptoms[i]).join(', ')}</p> : null}
          <small>
            Вечер ·{' '}
            {evening.status
              ? evenings[evening.status] +
                (evening.manual ? ' · подтверждено вручную' : ' · по отметкам')
              : 'Записи нет'}
          </small>
          {evening.manual && evening.status !== evening.derived && (
            <small>
              По шагам · {evening.derived ? evenings[evening.derived] : 'Нет отметок о применении'}
            </small>
          )}
          {skin?.note && <p className="whitespace-pre-wrap">{skin.note}</p>}
          <Gallery date={date} />
        </section>
      )}
      <PeriodSwitch period={period} set={set} />
      <ProgramCard date={date} />
      <Routine key={date + period} date={date} period={period} calendar />
    </>
  )
}
