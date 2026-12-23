import { useRef, useState } from 'react'
import { ChevronRight, ChevronLeft, Check, Minus } from 'lucide-react'
import { display, gap, shift, evenings } from './model'
import { range } from './metrics'
import { summarize } from './progress'
import { Switch, useDiary } from './ui'
import { Compare } from './Photos'

export function Progress() {
  const { today, d } = useDiary()
  const [index, set] = useState(0)
  const start = shift(today, index ? -27 : -6)
  const earliestPhoto = d.photos.map((p) => p.date).sort()[0]
  return (
    <>
      <Switch labels={['7 дней', '28 дней']} index={index} change={set} />
      <Report key={start + today} start={start} end={today} />
      {earliestPhoto && <Compare start={earliestPhoto} end={today} />}
    </>
  )
}

function Report({ start, end }: { start: string; end: string }) {
  const { d, openDay } = useDiary()
  const n = gap(start, end) + 1
  const days = range(d, start, n)
  const s = summarize(days)
  const completed = s.full + s.short
  const [weekOffset, setWeekOffset] = useState(0)
  const [inspected, inspect] = useState<number>()
  const chartScroll = useRef<HTMLDivElement>(null)
  const weekEnd = n - weekOffset * 7
  const weekStart = Math.max(0, weekEnd - 7)
  const max = days.reduce((m, day) => Math.max(m, day.newSpots === '4+' ? 4 : (day.newSpots ?? 0)), 1)
  const chartDay =
    inspected ??
    Math.max(
      0,
      days.findIndex((day) => day.newSpots !== undefined),
    )
  const chartValue = days[chartDay]?.newSpots

  function inspectDay(index: number) {
    inspect(index)
    const scroll = chartScroll.current
    const column = scroll?.querySelector<HTMLElement>(`[data-chart-day="${index}"]`)
    if (scroll && column) {
      const { offsetLeft, offsetWidth } = column
      if (
        offsetLeft < scroll.scrollLeft ||
        offsetLeft + offsetWidth > scroll.scrollLeft + scroll.clientWidth
      )
        scroll.scrollLeft = offsetLeft - (scroll.clientWidth - offsetWidth) / 2
    }
  }

  return (
    <>
      <section className="card progress-overview stack">
        <div className="progress-overview-head">
          <div className="observation-ring" aria-hidden="true">
            <svg viewBox="0 0 100 100">
              <circle className="observation-track" cx="50" cy="50" r="43" />
              <circle
                className="observation-fill"
                pathLength="100"
                cx="50"
                cy="50"
                r="43"
                style={{ strokeDashoffset: 100 - (completed * 100) / n }}
              />
            </svg>
            <div>
              <strong>{completed}</strong>
              <small>из {n}</small>
            </div>
          </div>
          <div className="stack compact grow">
            <h2>Регулярность ухода</h2>
            <p>
              Завершено: {completed} из {n} вечеров
            </p>
            <small>Без записи · {n - s.evenings}</small>
          </div>
        </div>
        <div className="observation-week">
          <div className="observation-week-head">
            <button
              disabled={weekStart === 0}
              aria-label="Предыдущая неделя наблюдений"
              onClick={() => setWeekOffset((offset) => offset + 1)}
            >
              <ChevronLeft size={20} />
            </button>
            <small>
              {display(shift(start, weekStart))} — {display(shift(start, weekEnd - 1))}
            </small>
            <button
              disabled={weekOffset === 0}
              aria-label="Следующая неделя наблюдений"
              onClick={() => setWeekOffset((offset) => offset - 1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <div className="observation-days" key={weekOffset}>
            {days.slice(weekStart, weekEnd).map((day, i) => {
              const date = shift(start, weekStart + i)
              const done = day.evening === 'full' || day.evening === 'short'
              return (
                <button key={date} className={done ? 'observed' : ''} onClick={() => openDay(date)}>
                  <small>{display(date, { weekday: 'short' })}</small>
                  <b>{Number(date.slice(-2))}</b>
                  {done ? (
                    <Check size={14} aria-hidden="true" />
                  ) : (
                    <Minus size={14} aria-hidden="true" />
                  )}
                  <span className="sr-only">
                    {' '}
                    {display(date).replace(/^\d+\s+/, '')},{' '}
                    {day.evening ? evenings[day.evening] + ' вечер' : 'нет отметки'}, открыть день
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        <small>Полный и короткий уход засчитываются одинаково. Нажми на день, чтобы открыть его.</small>
      </section>
      <section className="card stack compact skin-progress">
        <h2>Наблюдения за кожей</h2>
        <small>
          Заполнено {s.recorded}/{n} · без записи {n - s.recorded}
        </small>
        {s.minimum === null ? (
          <p>При желании отмечай новые воспаления в ежедневной записи о коже.</p>
        ) : (
          <>
            <div className="skin-progress-counts">
              <div>
                <strong className="total">
                  {!s.exact && 'Не менее '}
                  {s.minimum}
                </strong>
                <small>Новых воспалений по записям</small>
              </div>
              <div>
                <strong>{s.clearDays}</strong>
                <small>Дни без новых воспалений</small>
              </div>
            </div>
            <details className="progress-chart-details">
              <summary>График по дням</summary>
              <div className="stack">
                <div
                  className="scroll"
                  ref={chartScroll}
                  tabIndex={0}
                  role="region"
                  aria-label="График по дням"
                >
                  <div className="chart" style={{ minWidth: n * 9 }}>
                    {days.map(({ newSpots: value }, i) => {
                      const height = value === '4+' ? 4 : value
                      const day = shift(start, i)
                      const title = display(day) + ' · ' + (value ?? 'нет записи')
                      return (
                        <div
                          key={day}
                          role="img"
                          aria-label={title}
                          title={title}
                          data-chart-day={i}
                          className={chartDay === i ? 'chart-selected' : undefined}
                        >
                          {height !== undefined && (
                            <i
                              className={height === 0 ? 'zero' : value === '4+' ? 'bound' : ''}
                              style={{ height: height ? (height / max) * 85 + '%' : 6 }}
                            />
                          )}
                          <span>
                            {i % Math.max(1, Math.floor(n / 6)) === 0 ? Number(day.slice(-2)) : ''}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div className="chart-explore">
                  <label>
                    День на графике
                    <input
                      type="range"
                      min={0}
                      max={n - 1}
                      value={chartDay}
                      aria-valuetext={
                        display(shift(start, chartDay)) + ' · ' + (chartValue ?? 'нет записи')
                      }
                      onChange={(e) => inspectDay(e.currentTarget.valueAsNumber)}
                    />
                  </label>
                  <button className="chart-day-detail" onClick={() => openDay(shift(start, chartDay))}>
                    <span>
                      <b>{display(shift(start, chartDay))}</b>
                      <small>
                        {chartValue === undefined ? 'Нет записи' : 'Новые воспаления · ' + chartValue}
                      </small>
                    </span>
                    <ChevronRight size={20} />
                  </button>
                </div>
                <small>
                  Точка — ноль, пробел — нет записи.{!s.exact && ' Штриховка — 4 или больше.'}
                </small>
              </div>
            </details>
          </>
        )}
      </section>
    </>
  )
}
