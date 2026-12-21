import { useState } from 'react'
import { ChevronRight, CircleHelp, ChartSpline, CalendarRange } from 'lucide-react'
import { display, gap, shift, evenings, eveningInfo } from './model'
import { careEvents, comparison, cycleWeeks, durations, range, round } from './metrics'
import { summarize } from './progress'
import { Field, Sheet, Switch, useDiary } from './ui'
import { Compare } from './Photos'
import { SkinAnalysis } from './Analysis'
export function Progress() {
  const { today } = useDiary(),
    [index, set] = useState(1),
    [from, start] = useState(shift(today, -27)),
    [to, end] = useState(today),
    [help, show] = useState(false)
  const a = index === 3 ? from : shift(today, 1 - [7, 28, 90][index]),
    b = index === 3 ? to : today
  return (
    <>
      <Switch labels={['7 дней', '28 дней', '90 дней', 'Даты']} index={index} change={set} />
      {index === 3 && (
        <div className="fields">
          <Field type="date" label="От" max={to} value={from} change={start} />
          <Field type="date" label="До" min={from} max={today} value={to} change={end} />
        </div>
      )}
      {a && b && b >= a && b <= today ? (
        <Report key={a + b} start={a} end={b} />
      ) : (
        <p>Проверь даты начала и конца периода.</p>
      )}
      <button className="link" onClick={() => show(true)}>
        <CircleHelp />
        Как считается?
      </button>
      {help && (
        <Sheet title="Как считается?" close={() => show(false)}>
          <h3>Новые воспаления</h3>
          <p>
            Используем итог дня. Повторные отметки на карте и плоские следы не прибавляем. Пробел
            означает отсутствие записи, точка — явный ноль. «4+» даёт нижнюю границу.
          </p>
          <p>
            Сравниваем с предыдущим периодом такой же длины. Частота за 7 заполненных дней равна сумме,
            делённой на число записей и умноженной на 7. Нужно не меньше 80% заполнения в каждом периоде
            и только точные числа. При исходном нуле показываем разницу без процентов.
          </p>
          <h3>Длительность</h3>
          <p>
            Берём стадии, начавшиеся за период. Считаем календарные дни от появления до плоского следа
            или исчезновения и отдельно от начала следа до исчезновения. Показываем медиану завершённых
            наблюдений. Неизвестное начало воспаления исключаем.
          </p>
          <h3>Регулярность</h3>
          <p>
            Полные и короткие вечера делим на все подтверждённые вечера, включая частичные и пропущенные.
            Дни без ответа считаем отдельно.
          </p>
          <h3>Личные оценки</h3>
          <p>
            Из последней оценки следов вычитаем первую. Даты цикла учитываем только по желанию.
            Совпадения не доказывают причину.
          </p>
        </Sheet>
      )}
    </>
  )
}
function Report({ start, end }: { start: string; end: string }) {
  const { d, openDay } = useDiary(),
    n = gap(start, end) + 1
  const [table, reveal] = useState(false),
    [page, flip] = useState(0),
    [visibleEvents, showEvents] = useState(8)
  if (n > 36525) return <p>Выбери отрезок до 100 лет.</p>
  const days = range(d, start, n),
    s = summarize(days),
    previous = summarize(range(d, shift(start, -n), n)),
    diff = comparison(s, previous)
  const ratings = days.flatMap((day) => (day.red === undefined ? [] : [day.red]))
  const weeks = cycleWeeks(d, end)
  const max = days.reduce((m, x) => Math.max(m, x.newSpots === '4+' ? 4 : (x.newSpots ?? 0)), 1)
  const timeline = careEvents(d, start, end)
  const eventDates = new Set(timeline.map((e) => e.date))
  const manual = Object.keys(d.days).filter(
    (date) => date >= start && date <= end && eveningInfo(d, date).manual,
  ).length
  const planChanges = timeline.filter((event) =>
    ['Программа ухода', 'Изменение ручного плана', 'Статус средства'].includes(event.title),
  ).length
  return (
    <>
      {s.evenings || s.recorded || timeline.length > 0 ? (
        <section className="card stack compact">
          <h2 className="flex items-center gap-2">
            <CalendarRange size={19} /> Обзор периода
          </h2>
          <p>
            Записи о коже · {s.recorded} из {n} дней. Сведения об уходе · {s.evenings} вечеров.
          </p>
          <p>
            {planChanges
              ? 'Изменений плана и статусов средств · ' + planChanges
              : 'Изменений программы пока нет.'}
          </p>
          <small>
            {diff
              ? 'Доступно сравнение частоты новых воспалений с предыдущим периодом.'
              : 'Для содержательного сравнения продолжай наблюдения и добавляй только известные значения.'}
          </small>
        </section>
      ) : null}
      <SkinAnalysis start={start} end={end} />
      <section className="card stack">
        <h2>Новые воспаления</h2>
        <small>
          {display(start, { dateStyle: 'medium' })} — {display(end, { dateStyle: 'medium' })}
        </small>
        {s.recorded <= 1 && (
          <div className="empty-trend">
            <ChartSpline />
            <p>Пока собираем наблюдения</p>
          </div>
        )}
        {s.minimum !== null && (
          <>
            <strong className="total">
              {!s.exact && 'Не менее '}
              {s.minimum}
            </strong>
            <div className="scroll" tabIndex={0} role="region" aria-label="График по дням">
              <div className="chart" style={{ minWidth: n * 9 }}>
                {days.map(({ newSpots: v }, i) => {
                  const h = v === '4+' ? 4 : v,
                    day = shift(start, i),
                    title =
                      display(day) +
                      ' · ' +
                      (v ?? 'нет записи') +
                      (eventDates.has(day) ? ' · есть события ухода' : '')
                  return (
                    <div key={i} role="img" aria-label={title} title={title}>
                      {h !== undefined && (
                        <i
                          className={h === 0 ? 'zero' : v === '4+' ? 'bound' : ''}
                          style={{ height: h ? (h / max) * 85 + '%' : 6 }}
                        />
                      )}
                      <span>
                        {i % Math.max(1, Math.floor(Math.min(28, n) / 6)) === 0
                          ? Number(day.slice(-2))
                          : ''}
                      </span>
                      {eventDates.has(day) && <em className="event-marker" aria-hidden="true" />}
                    </div>
                  )
                })}
              </div>
            </div>
            <small>Точка — ноль, пробел — нет записи.{!s.exact && ' Штриховка — 4 или больше.'}</small>
            {!!timeline.length && <small>Отметки под графиком — события ухода в хронологии ниже.</small>}
          </>
        )}
        <small>
          Заполнено {s.recorded}/{n} · без записи {n - s.recorded}
        </small>
        {(s.recorded > 0 || s.evenings > 0) && (
          <details onToggle={(e) => reveal(e.currentTarget.open)}>
            <summary>Посмотреть по дням</summary>
            {table && (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Новых</th>
                      <th>Вечер</th>
                    </tr>
                  </thead>
                  <tbody>
                    {days.slice(page * 14, page * 14 + 14).map((day, i) => (
                      <tr key={i}>
                        <th scope="row">
                          {display(shift(start, page * 14 + i), { dateStyle: 'short' })}
                        </th>
                        <td>{day.newSpots ?? 'Нет данных'}</td>
                        <td>{day.evening ? evenings[day.evening] : 'Нет данных'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {n > 14 && (
                  <div className="links">
                    <button disabled={!page} onClick={() => flip(page - 1)}>
                      Раньше
                    </button>
                    <button disabled={page * 14 + 14 >= n} onClick={() => flip(page + 1)}>
                      Позже
                    </button>
                  </div>
                )}
              </>
            )}
          </details>
        )}
        <p>Дни без новых воспалений · {s.recorded ? s.clearDays : '—'}</p>
        {diff ? (
          <p className="hint">
            На 7 заполненных дней · {round(s.weeklyRate!)} против {round(previous.weeklyRate!)} за
            прошлый период. Разница {diff.delta > 0 ? '+' : ''}
            {diff.delta}
            {diff.percent !== null ? ' (' + diff.percent + '%)' : ''}.
          </p>
        ) : (
          <small>
            Для сравнения нужно 80% точных записей в обоих периодах без «4+». В предыдущем заполнено{' '}
            {previous.recorded}/{n}.
          </small>
        )}
      </section>
      <section className="card stack">
        <h2>По карте лица</h2>
        {([1, 0] as const).map((i) => {
          const m = durations(d.spots, start, end, i)
          return (
            <div key={i}>
              <b>{i ? 'Длительность следа' : 'До конца воспаления'}</b>
              <p>{m.median === null ? 'Пока нет медианы' : 'Медиана · ' + m.median + ' дн.'}</p>
              <small>
                Завершено {m.n} · ещё наблюдаю {m.open}
              </small>
            </div>
          )
        })}
        <h3>Красные следы</h3>
        <p>
          {ratings.length >= 2
            ? 'Изменение беспокойства · ' + (ratings.at(-1)! - ratings[0]) + ' п.'
            : 'Для динамики нужны две оценки.'}
        </p>
        <small>
          Оценок {ratings.length} · дней без оценки {n - ratings.length}
        </small>
      </section>
      <section className="card stack">
        <h2>Регулярность вечеров</h2>
        <div className="coverage">
          <strong className="total">
            {s.completion === null ? '—' : Math.round(s.completion * 100) + '%'}
          </strong>
          <small>
            Покрытие {s.evenings}/{n} вечеров
          </small>
        </div>
        <div className="track">
          <i style={{ width: 100 * (s.completion ?? 0) + '%' }} />
        </div>
        <p>
          Завершено {s.full + s.short} из {s.evenings} отмеченных
        </p>
        <small>
          Полных {s.full} · коротких {s.short} · без записи {n - s.evenings}
        </small>
        <small>
          По отметкам · {s.evenings - manual} · подтверждено вручную · {manual}
        </small>
      </section>
      <section className="card stack compact">
        <h2>Хронология ухода</h2>
        <small>
          События рядом по времени помогают вспомнить изменения. Они не определяют причину реакции.
        </small>
        {timeline.slice(0, visibleEvents).map((event, i) => (
          <button
            className="timeline-event"
            key={event.date + event.title + i}
            onClick={() => openDay(event.date)}
          >
            <span>
              <b>{event.title}</b>
              <small>
                {display(event.date)} · {event.detail}
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))}
        {!timeline.length && <p>Здесь появятся изменения программы, применения и наблюдения.</p>}
        {timeline.length > visibleEvents && (
          <button className="soft" onClick={() => showEvents(visibleEvents + 8)}>
            Показать ещё события
          </button>
        )}
      </section>
      <Compare start={start} end={end} />
      {d.cycle && (
        <section className="card stack">
          <h2>Недели перед циклом</h2>
          <small>По всем датам до конца периода. Совпадения не доказывают причину.</small>
          {weeks.length < 3 ? (
            <p>Для сопоставления нужны три недели с точными записями минимум за шесть дней в каждой.</p>
          ) : (
            weeks.map((w) => (
              <p key={w.date}>
                До {display(w.date, { dateStyle: 'medium' })} · {w.rate} за 7 заполненных дней ({w.n}/7)
              </p>
            ))
          )}
        </section>
      )}
    </>
  )
}
