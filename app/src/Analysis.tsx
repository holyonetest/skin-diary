import { useState } from 'react'
import { adaptationPaused, base, display, get, shift, type Product } from './model'
import { productAssessment, skinAssessment } from './metrics'
import { useDiary } from './ui'
import { Bottle } from './Bottle'

export function SkinAnalysis({ start, end }: { start: string; end: string }) {
  const { d, today } = useDiary()
  const summary = skinAssessment(d, start, end)
  const previous = skinAssessment(d, shift(start, -summary.days), shift(start, -1))
  const comparable = summary.recorded >= summary.days * 0.8 && previous.recorded >= previous.days * 0.8
  const [id, select] = useState(
    () =>
      d.products
        .filter((p) => !base(p) && p.kind !== 11)
        .map((p) => ({ p, stats: productAssessment(d, p.id, end) }))
        .sort((a, b) => (b.stats.last ?? '').localeCompare(a.stats.last ?? ''))[0]?.p.id ??
      d.products[0].id,
  )
  const product = get(d, id)
  return (
    <>
      <section className="card stack compact">
        <h2>Анализ состояния кожи</h2>
        <p>
          Самочувствие записано {summary.recorded} из {summary.days} дней.
        </p>
        {summary.recorded ? (
          <>
            <p>
              Комфортно · {summary.comfort} из {summary.recorded} отмеченных дней.
            </p>
            {comparable && (
              <small>
                Доля комфортных дней · {Math.round((100 * summary.comfort) / summary.recorded)}% ·
                предыдущий период {Math.round((100 * previous.comfort) / previous.recorded)}%.
              </small>
            )}
            {summary.frequency
              .filter((s) => s.name !== 'Комфортно')
              .map((s) => (
                <div key={s.name}>
                  <div className="flex justify-between gap-2">
                    <small>{s.name}</small>
                    <small>{s.count} дн.</small>
                  </div>
                  <div className="track">
                    <i style={{ width: (100 * s.count) / summary.recorded + '%' }} />
                  </div>
                </div>
              ))}
            <small>Последняя запись · {display(summary.latest!)}</small>
          </>
        ) : (
          <p>
            Добавь запись о самочувствии, чтобы увидеть частоту сухости, раздражения и комфортных дней.
          </p>
        )}
        {adaptationPaused(d, today) && (
          <p className="hint">
            Текущая программа сокращена после записи о дискомфорте. Уточни самочувствие в дневнике.
          </p>
        )}
        <small>Оценки основаны на твоих записях. Несколько симптомов за день могут совпадать.</small>
      </section>
      <section className="card stack compact">
        <h2>Эффективность косметики</h2>
        <label>
          Средство
          <select aria-label="Средство для анализа" value={id} onChange={(e) => select(e.target.value)}>
            {d.products
              .filter((p) => p.kind !== 11)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
        <div className="program-product">
          <Bottle p={product} />
          <b>{product.name}</b>
        </div>
        <ProductObservations product={product} start={start} end={end} />
      </section>
    </>
  )
}

export function ProductObservations({
  product,
  start,
  end,
}: {
  product: Product
  start?: string
  end: string
}) {
  const { d, openDay, today, commit } = useDiary()
  const s = productAssessment(d, product.id, end, start)
  if (!s.first) return <p>Пока нет отметок фактического применения. Сначала собери наблюдения.</p>
  return (
    <div className="stack compact">
      {product.status === 'Отложены' && (
        <p className="hint">Средство сейчас отложено. История применения и наблюдений сохранена.</p>
      )}
      <p>
        Первое отмеченное применение · {display(s.first)}. Дней применения {start ? 'за период' : ''} ·{' '}
        {s.uses}.
      </p>
      <p>
        Записей о самочувствии в день применения и следующие два дня · {s.observed}. Комфорт ·{' '}
        {s.comfortable.length}. Симптомы · {s.reactions.length}.
      </p>
      {s.feedback.length > 0 && (
        <small>
          Оценки именно этого средства · комфорт{' '}
          {s.feedback.filter((f) => f.result === 'comfortable').length}, дискомфорт{' '}
          {s.feedback.filter((f) => f.result === 'discomfort').length}.
        </small>
      )}
      {s.reactions.length > 0 && (
        <details>
          <summary>Даты совпадений с симптомами</summary>
          <div className="stack compact">
            {s.reactions
              .slice(-10)
              .reverse()
              .map((date) => (
                <button className="soft" key={date} onClick={() => openDay(date)}>
                  {display(date)} · открыть запись
                </button>
              ))}
          </div>
        </details>
      )}
      {start &&
        s.reactions.length > 0 &&
        !base(product) &&
        product.status !== 'Отложены' &&
        product.status !== 'Закончились' && (
          <button
            className="soft"
            onClick={() =>
              commit((data) => {
                const p = get(data, product.id)
                p.status = 'Отложены'
                ;(p.changes ??= []).push({ date: today, status: p.status })
              })
            }
          >
            Отложить средство по моему выбору
          </button>
        )}
      <h3>До и после первого применения</h3>
      <small>
        14 дней до и 14 дней после · точные дневные записи должны покрывать не менее 80% каждого периода.
      </small>
      {s.diff && s.windowComplete ? (
        <p>
          Изменение средней частоты новых воспалений за 7 заполненных дней ·{' '}
          {s.diff.delta > 0 ? '+' : ''}
          {s.diff.delta}
          {s.diff.percent === null ? '' : ` (${s.diff.percent > 0 ? '+' : ''}${s.diff.percent}%)`}.
        </p>
      ) : (
        <p>
          Пока недостаточно данных для сравнения · до {s.before}/14, после {s.after}/14.
        </p>
      )}
      <small>
        Сводка по коду средства включает разные версии упаковки. Изменения могут совпадать с другими
        средствами и обстоятельствами. Эти данные описывают динамику наблюдений и не устанавливают эффект
        отдельного средства.
      </small>
    </div>
  )
}
