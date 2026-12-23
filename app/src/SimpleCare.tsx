import { useState } from 'react'
import { Check, CircleMinus, Play, Heart, ArrowRight } from 'lucide-react'
import { Bottle } from './Bottle'
import { Countdown } from './Catalog'
import { Sheet, Toggle, useDiary } from './ui'
import {
  active,
  adaptationPaused,
  blank,
  changeMark,
  currentProgram,
  directions,
  get,
  key,
  label,
  reason,
  routine,
  type Period,
  type Product,
} from './model'
import { CollectionSetup } from './Vanity'
import { ProductEditor } from './ProductEditor'

function timeFor(period: Period, d: ReturnType<typeof useDiary>['d']) {
  return period ? d.evening : (d.morning ?? '08:00')
}

export function CareList({
  date,
  period,
  changePeriod,
}: {
  date: string
  period: Period
  changePeriod?: (period: Period) => void
}) {
  const { d, today, commit, openCatalog } = useDiary()
  const r = routine(d, date, period),
    future = date > today
  const [step, open] = useState<string>(),
    [guided, guide] = useState(false),
    [busy, setBusy] = useState(false),
    [editor, edit] = useState<Product>(),
    [actual, showActual] = useState(false),
    [other, setOther] = useState('')
  const marks = r.state.marks,
    mark = (id: string) => marks.find((m) => m.id === id),
    next = r.shown.find((id) => !mark(id))
  async function record(id: string, value?: boolean) {
    if (busy || future) return false
    setBusy(true)
    const ok = await commit((data) => {
      const state = routine(data, date, period).state
      changeMark(state, id, value, get(data, id).version)
      ;(data.days[date] ??= {})[key(period)] = state
    })
    setBusy(false)
    if (ok && guided && value !== undefined) {
      const following = r.shown.find((id2) => id2 !== id && !mark(id2))
      open(following)
      if (!following) guide(false)
    }
    return ok
  }
  const ids = [...r.shown, ...r.extras.map((m) => m.id).filter((id) => !r.shown.includes(id))]
  const p = step && get(d, step)
  const current = currentProgram(d, today)
  if (future && current?.end && date > current.end)
    return (
      <section className="card">
        <p>План на эту дату будет уточнён ближе к уходу.</p>
      </section>
    )
  return (
    <section className={'card stack compact clean-care' + (r.finished ? ' complete' : '')}>
      <div className="care-top">
        <div>
          <small>
            {period ? 'Вечерний уход' : 'Утренний уход'} · {timeFor(period, d)}
          </small>
          <h2>
            {r.finished
              ? 'Уход завершён'
              : `${r.shown.length} ${r.shown.length === 1 ? 'шаг' : r.shown.length >= 2 && r.shown.length <= 4 ? 'шага' : 'шагов'}`}
          </h2>
        </div>
        <span className="care-count" role="status">
          {r.finished && r.done > 0 && <Heart size={16} fill="currentColor" />}
          {r.done}/{r.shown.length}
        </span>
      </div>
      <div className="ritual-track" aria-hidden="true">
        {r.shown.map((id) => (
          <i key={id} className={mark(id)?.done ? 'taken' : mark(id) ? 'skipped' : ''} />
        ))}
      </div>
      {ids.map((id, i) => {
        const product = get(d, id),
          m = mark(id)
        return (
          <div className={'clean-step' + (m?.done ? ' done' : '')} key={id}>
            <button
              className="clean-step-info"
              onClick={() => {
                guide(false)
                open(id)
              }}
            >
              <Bottle p={product} />
              <span>
                <small>
                  {i + 1}. {id === 'P12' ? 'Ретиналь' : id === 'P03' ? 'Ретинол' : label(product)}
                  {id === 'P10' ? ' · При сухости' : ''}
                  {active(product) ? ' · При SPF 30+' : ''}
                </small>
                <b>{product.name}</b>
              </span>
            </button>
            {!future && (
              <button
                className="clean-check"
                aria-label={(m?.done ? 'Отменить выполнение · ' : 'Отметить · ') + product.name}
                aria-pressed={!!m?.done}
                disabled={busy}
                onClick={() => record(id, m?.done ? undefined : true)}
              >
                {m?.done ? <Check size={19} /> : m && !m.done ? <CircleMinus size={19} /> : null}
              </button>
            )}
          </div>
        )
      })}
      {!ids.length &&
        (date < today ? (
          <p>Записей нет.</p>
        ) : (
          <>
            <small>В этом уходе пока нет средств.</small>
            <button className="soft" onClick={openCatalog}>
              Открыть косметичку
            </button>
          </>
        ))}
      {r.finished && changePeriod && !period && (
        <button className="soft" onClick={() => changePeriod(1)}>
          Вечерний уход <ArrowRight size={17} />
        </button>
      )}
      {!future && next && (
        <button
          className="primary"
          onClick={() => {
            guide(true)
            open(next)
          }}
        >
          <Play size={18} />
          {marks.length ? 'Продолжить уход' : 'Начать уход'}
        </button>
      )}
      {date === today && period === 1 && (!r.finished || r.state.short) && (
        <button
          className="soft"
          onClick={() =>
            commit((data) => {
              const s = routine(data, date, period).state
              s.short = !s.short
              ;(data.days[date] ??= {})[key(period)] = s
            })
          }
        >
          {r.state.short ? 'Вернуть полный уход' : 'Сократить уход'}
        </button>
      )}
      {date === today && period === 1 && (
        <Toggle
          label="Сегодня был макияж"
          value={!!d.days[date]?.skin?.makeup}
          change={(v) =>
            commit((data) => {
              const row = (data.days[date] ??= {})
              ;(row.skin ??= {}).makeup = v
            })
          }
        />
      )}
      {!period && date === today && !r.shown.some((id) => get(d, id).kind === 10) && (
        <button className="hint" onClick={() => edit({ ...blank(crypto.randomUUID()), kind: 10 })}>
          Добавить свою защиту SPF <ArrowRight size={16} />
        </button>
      )}
      {r.notes.length > 0 && (
        <details>
          <summary>Изменения ухода</summary>
          {r.notes.map((note, i) => (
            <small key={i}>{note}</small>
          ))}
        </details>
      )}
      {!future && (
        <button
          className="link"
          onClick={() => {
            setOther('')
            showActual(true)
          }}
        >
          Использовала другое средство
        </button>
      )}
      {actual && (
        <Sheet title="Записать применение" close={() => showActual(false)}>
          <label>
            Средство
            <select value={other} onChange={(e) => setOther(e.target.value)}>
              <option value="">Выбрать</option>
              {d.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          {other && (
            <small>
              {reason(d, date, period, get(d, other), r.actual) ||
                'Сохраняется фактическое применение средства.'}
            </small>
          )}
          <button
            className="primary"
            disabled={!other || busy}
            onClick={async () => {
              if (await record(other, true)) showActual(false)
            }}
          >
            Записать применение
          </button>
        </Sheet>
      )}
      {p && (
        <Sheet
          title={label(p)}
          close={() => {
            open(undefined)
            guide(false)
          }}
        >
          <div className="showcase">
            <Bottle p={p} />
            <b>{p.name}</b>
          </div>
          <p>{directions(p) || 'Применяй по инструкции упаковки.'}</p>
          {active(p) && (
            <p className="hint">
              Только при ежедневной солнцезащите SPF 30+. Если её нет, пропусти этот шаг.
            </p>
          )}
          {!active(p) && (
            <small>
              {/переносимост|знакомств|проверка подтвержден|повторного подтверждения/i.test(
                r.explanations[p.id] ?? '',
              )
                ? 'Средство из сохранённого плана.'
                : r.explanations[p.id]}
            </small>
          )}
          {p.seconds > 0 && <Countdown key={p.id} seconds={p.seconds} />}{' '}
          {!future && (
            <>
              <button
                className="primary"
                disabled={busy}
                onClick={() => record(p.id, mark(p.id)?.done ? undefined : true)}
              >
                {mark(p.id)?.done ? 'Отменить выполнение' : 'Выполнено'}
              </button>
              <button
                className="soft"
                disabled={busy}
                onClick={() => record(p.id, mark(p.id)?.done === false ? undefined : false)}
              >
                {' '}
                {mark(p.id)?.done === false ? 'Отменить пропуск' : 'Пропустить шаг'}
              </button>
            </>
          )}{' '}
          {!['wash', 'cream', 'remove'].includes(p.id) && (
            <button
              onClick={() => {
                open(undefined)
                edit(p)
              }}
            >
              О средстве
            </button>
          )}
        </Sheet>
      )}
      {editor && <ProductEditor item={editor} close={() => edit(undefined)} />}
    </section>
  )
}

export function SimpleToday({
  period,
  changePeriod,
}: {
  period: Period
  changePeriod: (period: Period) => void
}) {
  const { d, today, commit } = useDiary(),
    program = currentProgram(d, today)
  const [setup, set] = useState(false)
  if (!program)
    return (
      <section className="card stack">
        <h2>Твой персональный уход</h2>
        <p>Отметь, какие средства у тебя есть. Приложение сразу распределит их по дням.</p>
        <button className="primary" onClick={() => set(true)}>
          Составить уход
        </button>
        {setup && <CollectionSetup close={() => set(false)} />}
      </section>
    )
  return (
    <div className="stack simple-today">
      <CareList date={today} period={period} changePeriod={changePeriod} />
      {adaptationPaused(d, today) && (
        <section className="card stack compact">
          <small>
            Дополнительные средства на паузе. При сильном или стойком раздражении обратись к дерматологу.
          </small>
          <button
            className="soft"
            onClick={() =>
              commit((data) => {
                data.careResumedOn = today
              })
            }
          >
            Возобновить уход
          </button>
        </section>
      )}
    </div>
  )
}
