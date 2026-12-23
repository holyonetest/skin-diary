import { useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleMinus,
  Info,
  Moon,
  Plus,
  Search,
  Sun,
  Play,
} from 'lucide-react'
import { Bottle } from './Bottle'
import { Countdown } from './Catalog'
import { Field, Note, Sheet, Toggle, useDiary } from './ui'
import {
  active,
  adaptationPaused,
  base,
  blank,
  caution,
  changeMark,
  currentProgram,
  display,
  expires,
  get,
  key,
  kinds,
  label,
  reason,
  routine,
  saveProduct,
  shift,
  type Period,
  type Product,
} from './model'
import {
  blockReason,
  canInclude,
  containsRetinoid,
  periodOf,
  setIncluded,
  startAdaptive,
} from './adaptive'
import { nextUse, upcomingUses } from './program'

function timeFor(period: Period, d: ReturnType<typeof useDiary>['d']) {
  return period ? d.evening : (d.morning ?? '08:00')
}
function dayLabel(date: string) {
  return display(date, { weekday: 'short', day: 'numeric', month: 'short' })
}

export function CollectionSetup({ close }: { close: () => void }) {
  const { d, today, commit } = useDiary()
  const old = currentProgram(d, today)
  const selectable = d.products.filter(
    (p) => canInclude(p, today) && !['Отложены', 'Закончились'].includes(p.status) && p.remaining !== 0,
  )
  const [values, set] = useState<string[]>(() =>
    selectable.filter((p) => !old || old.available.includes(p.id)).map((p) => p.id),
  )
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title="Что есть в косметичке?" close={close}>
      <p>Отметь имеющиеся средства. Приложение сразу распределит их по дням.</p>
      <div className="simple-periods">
        <button className="soft" onClick={() => set(selectable.map((p) => p.id))}>
          Выбрать все
        </button>
        <button className="soft" onClick={() => set([])}>
          Снять выбор
        </button>
      </div>
      <div className="simple-setup">
        {selectable.map((p) => (
          <div className="setup-line" key={p.id}>
            <Bottle p={p} />
            <Toggle
              label={p.name}
              value={values.includes(p.id)}
              change={(v) =>
                set((current) => (v ? [...current, p.id] : current.filter((id) => id !== p.id)))
              }
            />
          </div>
        ))}
      </div>
      <button
        className="primary"
        disabled={busy || !values.length}
        onClick={async () => {
          setBusy(true)
          if (
            await commit((data) => {
              startAdaptive(data, today, values)
            })
          )
            close()
          setBusy(false)
        }}
      >
        Составить уход
      </button>
    </Sheet>
  )
}
function ProductEditor({ item, close }: { item: Product; close: () => void }) {
  const { d, today, commit } = useDiary()
  const [p, set] = useState({ ...item }),
    [busy, setBusy] = useState(false)
  const program = currentProgram(d, today)
  const built = /^P\d\d$/.test(p.id),
    isNew = !d.products.some((q) => q.id === p.id)
  const patch = (x: Partial<Product>) => {
    set((prev) => ({ ...prev, ...x, ...(x.inci && containsRetinoid(x.inci) ? { retinoid: true } : {}) }))
  }
  const old = get(d, p.id)
  const upcoming = !isNew && nextUse(d, p.id, today)
  const blocked = program && blockReason(d, program, p, today)
  const changedFormula =
    old &&
    (old.kind !== p.kind ||
      old.inci !== p.inci ||
      old.area !== p.area ||
      old.retinoid !== p.retinoid ||
      old.version !== p.version ||
      old.instruction !== p.instruction ||
      old.preferredPeriod !== p.preferredPeriod ||
      old.weeklyLimit !== p.weeklyLimit ||
      old.seconds !== p.seconds)
  async function save(status = p.status) {
    setBusy(true)
    const ok = await commit((data) => {
      const stored = saveProduct(
        data,
        {
          ...p,
          name: p.name.trim(),
          status,
          remaining: status === 'Закончились' ? 0 : p.remaining === 0 ? undefined : p.remaining,
          verified: p.inci.trim() ? today : p.verified,
          source: p.inci.trim() ? 'Этикетка упаковки' : p.source,
          version: changedFormula || isNew ? crypto.randomUUID() : p.version,
        },
        today,
      )
      if (isNew) setIncluded(data, [stored.id], true, today)
    })
    setBusy(false)
    if (ok) close()
  }
  return (
    <Sheet title={isNew ? 'Новое средство' : 'О средстве'} close={close}>
      {!isNew && (
        <div className="showcase">
          <Bottle p={p} />
          <b>{p.name}</b>
        </div>
      )}
      {!built && (
        <>
          <Field label="Название" value={p.name} change={(name) => patch({ name })} />
          <label>
            Роль
            <select value={p.kind} onChange={(e) => patch({ kind: +e.target.value })}>
              {kinds.map((k, i) => (
                <option key={i} value={i}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <Field label="Область нанесения" value={p.area} change={(area) => patch({ area })} />
          <Note label="Состав с упаковки (INCI)" value={p.inci} change={(inci) => patch({ inci })} />
          <Toggle
            label="Содержит ретиноид"
            value={p.retinoid}
            change={(retinoid) => patch({ retinoid })}
          />
          {containsRetinoid(p.inci) && (
            <small>В составе указано название ретиноида. Средству нужен отдельный активный вечер.</small>
          )}
        </>
      )}
      {built && (
        <>
          <small>{p.components}</small>
          <details>
            <summary>Состав по этикетке</summary>
            <Note label="Список INCI" value={p.inci} change={(inci) => patch({ inci })} />
          </details>
        </>
      )}
      <Note
        label="Инструкция с упаковки"
        value={p.instruction}
        change={(instruction) => patch({ instruction })}
      />
      {!built && (
        <>
          <label>
            Когда наносить
            <select
              value={p.preferredPeriod ?? periodOf(p)}
              onChange={(e) => patch({ preferredPeriod: +e.target.value })}
            >
              <option value={0}>Утром</option>
              <option value={1}>Вечером</option>
            </select>
          </label>
        </>
      )}
      <Field
        label="Максимум дней в неделю по инструкции"
        type="number"
        min="1"
        max="7"
        value={p.weeklyLimit}
        change={(v) => patch({ weeklyLimit: v ? +v : undefined })}
      />
      {([5, 9].includes(p.kind) || p.id === 'P17' || p.kind === 2) && (
        <Field
          label="Время выдержки по инструкции, минут"
          type="number"
          min="0"
          max="720"
          value={p.seconds ? p.seconds / 60 : ''}
          change={(v) => patch({ seconds: Math.round(Number(v) * 60) })}
        />
      )}
      <Field
        label="Годен до (если указан)"
        type="date"
        value={p.expiry}
        change={(v) => patch({ expiry: v || undefined })}
      />
      {program && active(p) && (
        <small>
          {caution} Активы распределяются автоматически по отдельным вечерам. Для них нужна имеющаяся
          солнцезащита.
        </small>
      )}
      {!isNew && (
        <div className="simple-info">
          <b>Ближайшее применение</b>
          <small>
            {upcoming
              ? `${display(upcoming.date)} · ${upcoming.period ? 'вечером' : 'утром'}`
              : blocked || 'Будет распределено автоматически на следующих неделях.'}
          </small>
        </div>
      )}
      <button
        className="primary"
        disabled={
          busy ||
          !p.name.trim() ||
          (!!p.weeklyLimit &&
            (!Number.isInteger(p.weeklyLimit) || p.weeklyLimit < 1 || p.weeklyLimit > 7)) ||
          p.seconds < 0 ||
          p.seconds > 43200
        }
        onClick={() => save(isNew ? 'Новые' : p.status)}
      >
        {isNew ? 'Добавить средство' : 'Сохранить средство'}
      </button>
      {!isNew && p.status !== 'Закончились' && (
        <button className="soft" disabled={busy} onClick={() => save('Закончились')}>
          Средство закончилось
        </button>
      )}
      {!isNew && p.status !== 'Отложены' && p.status !== 'Закончились' && (
        <button disabled={busy} onClick={() => save('Отложены')}>
          Отложить средство
        </button>
      )}
    </Sheet>
  )
}

export function SimpleCatalog() {
  const { d, today, commit } = useDiary()
  const program = currentProgram(d, today)
  const [query, search] = useState(''),
    [filter, setFilter] = useState('Все'),
    [item, open] = useState<Product>(),
    [pending, setPending] = useState<Record<string, boolean>>({})
  const queue = useRef(Promise.resolve()),
    sequence = useRef(0),
    tokens = useRef(new Map<string, number>())
  const selected = (p: Product) =>
    pending[p.id] ??
    !!(
      program?.available.includes(p.id) &&
      !['Отложены', 'Закончились'].includes(p.status) &&
      p.remaining !== 0 &&
      canInclude(p, today)
    )
  function changeCollection(ids: string[], value: boolean, restore = false) {
    if (!ids.length) return
    const token = ++sequence.current
    for (const id of ids) tokens.current.set(id, token)
    setPending((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [id, value])) }))
    queue.current = queue.current.then(async () => {
      await commit((data) => setIncluded(data, ids, value, today, restore))
      setPending((current) => {
        const next = { ...current }
        for (const id of ids)
          if (tokens.current.get(id) === token) {
            delete next[id]
            tokens.current.delete(id)
          }
        return next
      })
    })
  }
  const filters = ['Все', 'В уходе', 'Вне плана', 'На паузе']
  function status(p: Product) {
    if (p.status === 'Закончились') return 'Закончились'
    if (p.status === 'Отложены' || (expires(p) ?? '9999') < today) return 'На паузе'
    if (!selected(p)) return 'Вне плана'
    if (program && blockReason(d, program, p, today)) return 'Вне плана'
    return 'В уходе'
  }
  const products = d.products.filter(
    (p) =>
      p.name.toLowerCase().includes(query.toLowerCase()) &&
      (filter === 'Все' ||
        status(p) === filter ||
        (filter === 'На паузе' && status(p) === 'Закончились')),
  )
  const upcoming = program ? upcomingUses(d, today) : new Map()
  const bulk = products
    .filter(
      (p) =>
        !selected(p) &&
        canInclude(p, today) &&
        !['Отложены', 'Закончились'].includes(p.status) &&
        p.remaining !== 0,
    )
    .map((p) => p.id)
  return (
    <div className="stack compact simple-catalog">
      <div className="catalog-tools">
        <label className="search-line">
          <Search size={18} />
          <input
            aria-label="Поиск средств"
            name="product-search"
            type="search"
            autoComplete="off"
            placeholder="Найти средство…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          className="icon soft"
          aria-label="Добавить средство"
          onClick={() => open(blank(crypto.randomUUID()))}
        >
          <Plus />
        </button>
      </div>
      <div className="simple-filters" role="group" aria-label="Статус средства">
        {filters.map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f}
          </button>
        ))}
      </div>
      <div className="catalog-bulk" aria-busy={Object.keys(pending).length > 0}>
        <small role="status">{d.products.filter(selected).length} в программе</small>
        <button
          className={bulk.length ? 'primary' : 'soft'}
          disabled={!bulk.length}
          onClick={() => changeCollection(bulk, true)}
        >
          {query || filter !== 'Все' ? 'Добавить найденные' : 'Добавить все'}
          {bulk.length ? ` (${bulk.length})` : ''}
        </button>
      </div>
      <section className="simple-list card">
        {products.map((p) => {
          const next = upcoming.get(p.id)
          const enabled = selected(p)
          const selectable = canInclude(p, today)
          const description =
            selectable && !enabled
              ? 'Добавить в уход'
              : enabled && status(p) === 'Вне плана'
                ? 'В программе'
                : status(p)
          const detail =
            enabled && next
              ? display(next.date)
              : program && program.available.includes(p.id)
                ? blockReason(d, program, p, today) || label(p)
                : label(p)
          return (
            <div className="simple-product catalog-product" key={p.id}>
              <button
                className="catalog-choice"
                aria-pressed={selectable ? enabled : undefined}
                onClick={() => (selectable ? changeCollection([p.id], !enabled, true) : open(p))}
              >
                <Bottle p={p} />
                <span>
                  <b>{p.name}</b>
                  <small>
                    {description} · {detail}
                  </small>
                </span>
                {selectable && (
                  <span
                    className={'catalog-indicator' + (enabled ? ' selected' : '')}
                    aria-hidden="true"
                  >
                    {enabled ? <Check size={18} /> : <Plus size={18} />}
                  </span>
                )}
                {selectable && enabled && <span className="sr-only">Убрать из ухода</span>}
                {!selectable && <span className="sr-only">О средстве</span>}
              </button>
              {selectable && (
                <button
                  className="catalog-detail"
                  aria-label={`О средстве · ${p.name}`}
                  title="О средстве"
                  onClick={() => open(p)}
                >
                  <Info size={20} />
                </button>
              )}
            </div>
          )
        })}
        {!products.length && <p>Средства не найдены.</p>}
      </section>
      {item && <ProductEditor key={item.id} item={item} close={() => open(undefined)} />}
    </div>
  )
}

function CareList({ date, period }: { date: string; period: Period }) {
  const { d, today, commit } = useDiary()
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
    <section className="card stack compact clean-care">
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
        <span className="care-count">
          {r.done}/{r.shown.length}
        </span>
      </div>
      <div className="ritual-track" aria-hidden="true">
        <i style={{ transform: `scaleX(${r.done / (r.shown.length || 1)})` }} />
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
                  {i + 1}. {label(product)}
                  {id === 'P10' ? ' · При сухости' : ''}
                  {active(product) ? ' · Только при SPF 30+' : ''}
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
      {!ids.length && (
        <small>На этот период нет запланированных средств. Средства можно добавить в косметичке.</small>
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
      {date === today && period === 1 && !r.finished && (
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
      {!period && !r.shown.some((id) => get(d, id).kind === 10) && (
        <small className="hint">Добавь свою солнцезащиту в косметичку.</small>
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
          <p>{p.instruction || 'Применяй по инструкции упаковки.'}</p>
          {active(p) && (
            <p className="hint">
              Только при ежедневной солнцезащите SPF 30+. Если её нет, пропусти этот шаг.
            </p>
          )}
          <small>
            {/переносимост|знакомств|проверка подтвержден|повторного подтверждения/i.test(
              r.explanations[p.id] ?? '',
            )
              ? 'Средство из сохранённого плана.'
              : r.explanations[p.id]}
          </small>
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

export function SimpleToday({ period }: { period: Period }) {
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
      <CareList date={today} period={period} />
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

export function SimpleSchedule({ initialDate }: { initialDate?: string }) {
  const { d, today } = useDiary(),
    [date, setDate] = useState(initialDate ?? today),
    [period, setPeriod] = useState<Period>(0),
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
            <button
              key={day + period + p.id}
              className="simple-row"
              onClick={() => {
                setDate(day)
                setPeriod(period)
              }}
            >
              <span>
                <b>{p.name}</b>
                <small>
                  {dayLabel(day)} · {period ? 'вечером' : 'утром'}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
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
