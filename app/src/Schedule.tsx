import { useState } from 'react'
import { ChevronLeft, ChevronRight, Moon, Sun } from 'lucide-react'
import { Bottle } from './Bottle'
import { useDiary } from './ui'
import { base, currentProgram, display, get, routine, shift, type Period, type Product } from './model'
import { blockReason } from './adaptive'
import { CareList } from './SimpleCare'
import { CollectionSetup, ProductVisit } from './Vanity'
import { ProductEditor } from './ProductEditor'

function timeFor(period: Period, d: ReturnType<typeof useDiary>['d']) {
  return period ? d.evening : (d.morning ?? '08:00')
}
function dayLabel(date: string) {
  return display(date, { weekday: 'short', day: 'numeric', month: 'short' })
}

export function SimpleSchedule({
  initialDate,
  initialPeriod,
}: {
  initialDate?: string
  initialPeriod: Period
}) {
  const { d, today } = useDiary(),
    [date, setDate] = useState(initialDate ?? today),
    [period, setPeriod] = useState<Period>(initialPeriod),
    [item, open] = useState<Product>(),
    [setup, showSetup] = useState(false)
  const program = currentProgram(d, today),
    start = shift(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7))
  const dates = Array.from({ length: 7 }, (_, i) => shift(start, i))
  const blocked = program
    ? d.products.filter(
        (p) =>
          program.available.includes(p.id) &&
          !['Отложены', 'Закончились'].includes(p.status) &&
          !!blockReason(d, program, p, today) &&
          p.kind !== 11,
      )
    : []
  const weekProcedures = dates
    .filter((day) => day >= today && (!program?.end || day <= program.end))
    .flatMap((day) =>
      ([0, 1] as const).flatMap((period) =>
        routine(d, day, period)
          .shown.map((id) => get(d, id))
          .filter((p) => !base(p) && p.kind !== 10)
          .map((p) => ({ day, period, p })),
      ),
    )
  return (
    <div className="stack compact simple-schedule">
      <section className="card stack compact">
        <div className="week-heading">
          <button
            className="icon"
            aria-label="Предыдущая неделя"
            onClick={() => setDate(shift(date, -7))}
          >
            <ChevronLeft />
          </button>
          <b>
            {display(start)} – {display(shift(start, 6))}
          </b>
          <button
            className="icon"
            aria-label="Следующая неделя"
            disabled={!!program?.end && shift(start, 7) > program.end}
            onClick={() => setDate(shift(date, 7))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="week-grid">
          {dates.map((day) => (
            <button key={day} aria-pressed={day === date} onClick={() => setDate(day)}>
              <small>{display(day, { weekday: 'short' })}</small>
              <b>{Number(day.slice(-2))}</b>
              <span className="week-dots">
                {[0, 1].map((p) => (
                  <i key={p} className={routine(d, day, p as Period).done ? 'completed' : ''} />
                ))}
              </span>
            </button>
          ))}
        </div>
        {date !== today && (
          <button className="link" onClick={() => setDate(today)}>
            К сегодняшнему дню
          </button>
        )}
      </section>
      {weekProcedures.length > 0 && (
        <details className="card week-procedures">
          <summary>Дополнения на неделе · {weekProcedures.length}</summary>
          {weekProcedures.map(({ day, period, p }) => (
            <ProductVisit
              key={day + period + p.id}
              p={p}
              date={day}
              period={period}
              click={() => {
                setDate(day)
                setPeriod(period)
              }}
            />
          ))}
        </details>
      )}
      <div className="day-caption">
        <h2>{dayLabel(date)}</h2>
        <small>
          {date > today ? 'Предварительный план' : date < today ? 'История' : 'План на сегодня'}
        </small>
      </div>
      <div className="simple-periods">
        {[0, 1].map((n) => (
          <button key={n} aria-pressed={period === n} onClick={() => setPeriod(n as Period)}>
            {n ? <Moon size={18} /> : <Sun size={18} />} {n ? 'Вечер' : 'Утро'} ·{' '}
            {timeFor(n as Period, d)}
          </button>
        ))}
      </div>
      {program || date < today ? (
        <CareList key={date + period} date={date} period={period} />
      ) : (
        <section className="card stack compact">
          <p>Сначала уточни имеющиеся средства.</p>
          <button className="primary" onClick={() => showSetup(true)}>
            Составить уход
          </button>
        </section>
      )}
      {program && blocked.length > 0 && (
        <section className="card stack compact queue-list">
          {blocked.length > 0 && (
            <details>
              <summary>Пока вне расписания · {blocked.length}</summary>
              {blocked.map((p) => (
                <button className="simple-product" key={p.id} onClick={() => open(p)}>
                  <Bottle p={p} />
                  <span>
                    <b>{p.name}</b>
                    <small>{blockReason(d, program, p, today)}</small>
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </details>
          )}
        </section>
      )}
      {item && <ProductEditor item={item} close={() => open(undefined)} />}
      {setup && <CollectionSetup close={() => showSetup(false)} />}
    </div>
  )
}
