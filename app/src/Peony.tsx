import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Flower2, Moon, Sun } from 'lucide-react'
import { display, shift, weekStart, type Diary } from './model'
import { Sheet, useDiary } from './ui'

const flowers = ['bud', 'half', 'open'] as const
const stages = ['Бутон', 'Пион раскрылся наполовину', 'Пион полностью раскрылся']
const image = (stage: number) => import.meta.env.BASE_URL + 'peony-' + flowers[stage] + '.webp'

function bloom(day?: Diary['days'][string]) {
  const morning = day?.am?.marks.some((mark) => mark.done) ?? false
  const evening = day?.pm?.marks.some((mark) => mark.done) ?? false
  return { morning, evening, stage: Number(morning) + Number(evening) }
}

export function DayPeriods({ date }: { date: string }) {
  const { d, today } = useDiary()
  const { morning, evening, stage } = bloom(d.days[date])
  if (date > today) return <span className="day-periods" aria-hidden="true" />
  return (
    <span className="day-periods">
      <span className="sr-only">
        {[morning && 'Утро', evening && 'Вечер'].filter(Boolean).join(' и ') || 'Нет отметок ухода'}
      </span>
      {morning && <Sun size={14} aria-hidden="true" />}
      {evening && <Moon size={14} aria-hidden="true" />}
      {!stage && <span aria-hidden="true">–</span>}
    </span>
  )
}

export function DailyPeony() {
  const { d, today } = useDiary()
  const [open, setOpen] = useState(false)
  const { stage } = bloom(d.days[today])
  return (
    <>
      <button
        className="daily-peony"
        aria-label={'Букет недели. ' + stages[stage]}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span className="peony-scene" aria-hidden="true">
          <span className="peony-head">
            {flowers.map((flower, i) => (
              <img key={flower} src={image(i)} alt="" className={stage === i ? 'in-bloom' : ''} />
            ))}
          </span>
        </span>
        <span className="bouquet-link">
          <Flower2 size={16} aria-hidden="true" /> Букет недели{' '}
          <ChevronRight size={14} aria-hidden="true" />
        </span>
      </button>
      {open && <WeekBouquet close={() => setOpen(false)} />}
    </>
  )
}

// X и Y центра и ширина в процентах от снимка вазы, наклон в градусах.
// Последний цветок на переднем плане закрывает кончики стеблей.
type Placement = [x: number, y: number, width: number, angle: number]
const arrangements: Placement[][] = [
  [[49, 44, 32, -6]],
  [[49, 39, 43, -4]],
  [
    [40, 42, 36, -12],
    [57, 43, 38, 15],
  ],
  [
    [51, 26, 34, 3],
    [36, 43, 34, -18],
    [56, 44, 36, 10],
  ],
  [
    [42, 25, 30, -10],
    [61, 31, 31, 12],
    [31, 45, 28, -23],
    [51, 45, 35, 4],
  ],
  [
    [40, 26, 30, -12],
    [59, 25, 31, 8],
    [28, 44, 28, -24],
    [71, 43, 28, 25],
    [49, 44, 34, -4],
  ],
  [
    [49, 21, 28, 4],
    [33, 30, 26, -17],
    [64, 30, 28, 16],
    [25, 46, 24, -23],
    [67, 46, 27, 21],
    [47, 45, 33, -7],
  ],
  [
    [41, 22, 27, -6],
    [58, 24, 28, 8],
    [27, 37, 26, -20],
    [72, 39, 26, 21],
    [49, 36, 28, 2],
    [35, 48, 25, -16],
    [54, 47, 29, 11],
  ],
]

function BouquetArt({ blooms }: { blooms: number[] }) {
  const count = blooms.length
  return (
    <div className="bouquet-art" aria-hidden="true">
      {arrangements[count].map(([x, y, width, angle], i) => (
        <img
          key={i}
          alt=""
          src={image(blooms[i] ?? 0)}
          style={{ left: x + '%', top: y + '%', width: width + '%', rotate: angle + 'deg' }}
        />
      ))}
    </div>
  )
}

function WeekBouquet({ close }: { close: () => void }) {
  const { d, today } = useDiary()
  const current = weekStart(today)
  const [start, setStart] = useState(current)
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = shift(start, i)
    return { date, ...bloom(date <= today ? d.days[date] : undefined) }
  })
  const blooms = days.map((day) => day.stage).filter(Boolean)
  const count = blooms.length
  const noun = count === 1 ? 'пион' : count < 5 ? 'пиона' : 'пионов'
  const empty = start === current ? 'Пока ещё бутон' : 'Неделя без отметок'
  const earlier = Object.entries(d.days).some(([date, day]) => date < start && bloom(day).stage > 0)
  const format: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  if (start.slice(0, 4) !== today.slice(0, 4) || days[6].date.slice(0, 4) !== today.slice(0, 4))
    format.year = 'numeric'
  const range = display(start, format) + ' – ' + display(days[6].date, format)

  return (
    <Sheet title="Букет недели" close={close}>
      <div className="week-heading bouquet-week">
        <button
          className="icon"
          aria-label="Предыдущая неделя"
          disabled={!earlier}
          onClick={() => setStart(shift(start, -7))}
        >
          <ChevronLeft />
        </button>
        <div aria-live="polite">
          {start === current ? (
            <b>{range}</b>
          ) : (
            <button onClick={() => setStart(current)}>
              <b>{range}</b>
              <small>К текущей неделе</small>
            </button>
          )}
        </div>
        <button
          className="icon"
          aria-label="Следующая неделя"
          disabled={start === current}
          onClick={() => setStart(shift(start, 7))}
        >
          <ChevronRight />
        </button>
      </div>
      <BouquetArt blooms={blooms} />
      <div className="bouquet-copy">
        <h3 aria-live="polite">{count ? 'В букете ' + count + ' ' + noun : empty}</h3>
        <p>
          {count === 7 && blooms.every((stage) => stage === 2)
            ? 'Все семь пионов раскрылись. На этой неделе ты отмечала уход каждое утро и каждый вечер.'
            : 'Первая отметка за день добавляет пион. Отметки утром и вечером раскрывают его полностью.'}
        </p>
      </div>
      <ol className="bouquet-days" aria-label="Отметки ухода по дням">
        {days.map(({ date }) => (
          <li key={date} aria-current={date === today ? 'date' : undefined}>
            <span className="sr-only">
              {display(date)}. {date > today && 'Впереди'}
            </span>
            <span aria-hidden="true">
              {display(date, { weekday: 'short' })}
              <b>{Number(date.slice(-2))}</b>
            </span>
            <DayPeriods date={date} />
          </li>
        ))}
      </ol>
    </Sheet>
  )
}

export function PeonyThanks({ complete, covered }: { complete: boolean; covered: boolean }) {
  const { d, today } = useDiary()
  const previous = useRef(complete)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    // В пошаговом режиме показываем благодарность, когда закрылась инструкция.
    if (covered) {
      setVisible(false)
      return
    }
    const show = complete && !previous.current
    previous.current = complete
    setVisible(show)
    if (show) {
      const timer = window.setTimeout(() => setVisible(false), 3000)
      return () => window.clearTimeout(timer)
    }
  }, [complete, covered])
  return (
    <div role="status" className="peony-thanks">
      {visible && complete && (
        <span>
          <img alt="" src={image(bloom(d.days[today]).stage)} width="42" height="36" />
          Ты позаботилась о себе
        </span>
      )}
    </div>
  )
}
