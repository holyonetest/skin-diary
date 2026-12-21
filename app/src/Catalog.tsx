import { useEffect, useState } from 'react'
import {
  Plus,
  Search,
  ChevronRight,
  Check,
  Timer,
  ChevronDown,
  LayoutGrid,
  List as ListIcon,
} from 'lucide-react'
import {
  active,
  base,
  blank,
  caution,
  currentProgram,
  display,
  expires,
  get,
  kinds,
  label,
  names,
  placeholder,
  reason,
  retire,
  routine,
  setPlan,
  statuses,
  symptoms,
  type Period,
  type Product,
} from './model'
import { Sheet, Choices, Field, Note, PeriodSwitch, Toggle, useDiary } from './ui'
import { Bottle } from './Bottle'
import { exclusion, nextUse, replacementOptions, role, upcomingUses } from './program'
import { ProgramSheet } from './ProgramWizard'
import { ProductObservations } from './Analysis'
export function List({
  items,
  choose,
  selected = [],
  schedule,
  collectionView,
}: {
  items: Product[]
  choose: (p: Product) => void
  selected?: string[]
  schedule?: ReturnType<typeof upcomingUses>
  collectionView?: 'shelf' | 'list'
}) {
  const [query, search] = useState('')
  const filtered = items.filter((p) =>
    [p.name, p.id, label(p)].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <label className="search">
        <Search size={20} />
        <input
          aria-label="Поиск"
          placeholder="Бренд или название"
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className={'card list' + (collectionView ? ' collection-list ' + collectionView : '')}>
        {filtered.map((p) => (
          <button key={p.id} onClick={() => choose(p)} className="product">
            <Bottle p={p} />
            <span className="grow">
              {p.name}
              <small>
                {label(p)} · {p.status}
              </small>
              {schedule && (
                <small className="product-role">
                  {role(p)}
                  {schedule.has(p.id)
                    ? ' · ' +
                      display(schedule.get(p.id)!.date) +
                      ', ' +
                      names[schedule.get(p.id)!.period].toLowerCase()
                    : ''}
                </small>
              )}
            </span>
            {selected.includes(p.id) ? <Check /> : <ChevronRight size={19} />}
          </button>
        ))}
        {!filtered.length && <p>Здесь пока нет средств. Попробуй другой фильтр.</p>}
      </div>
    </>
  )
}
export function Catalog() {
  const { d, today } = useDiary()
  const [filter, set] = useState(0),
    [item, edit] = useState<Product>(),
    [roleFilter, setRole] = useState(''),
    [opened, open] = useState(true),
    [view, setView] = useState<'shelf' | 'list'>('shelf')
  const schedule = upcomingUses(d, today)
  const featured = d.products
    .filter((p) => p.status !== 'Закончились' && p.status !== 'Отложены')
    .sort((a, b) =>
      (schedule.get(a.id)?.date ?? '9999').localeCompare(schedule.get(b.id)?.date ?? '9999'),
    )
    .slice(0, 3)
  return (
    <>
      <section className={'vanity ' + (opened ? 'is-open' : '')} aria-label="Сумочка со средствами">
        <div className="vanity-top">
          <div>
            <h2>Моя коллекция</h2>
            <small>Средств в косметичке · {d.products.length}</small>
          </div>
          <button
            className="vanity-toggle"
            aria-expanded={opened}
            aria-controls="collection-contents"
            aria-label={opened ? 'Закрыть косметичку' : 'Открыть косметичку'}
            onClick={() => open((value) => !value)}
          >
            {opened ? 'Закрыть' : 'Открыть'} <ChevronDown size={18} />
          </button>
        </div>
        <div className="vanity-scene">
          <div className="vanity-products" inert={!opened} aria-hidden={!opened}>
            {featured.map((p) => (
              <button
                key={p.id}
                aria-label={'Быстрый доступ: ' + p.name}
                title={p.name}
                onClick={() => edit(p)}
                className="vanity-product"
              >
                <Bottle p={p} />
              </button>
            ))}
          </div>
          <button
            className="vanity-pouch"
            aria-label={opened ? 'Закрыть сумочку' : 'Открыть сумочку'}
            aria-expanded={opened}
            aria-controls="collection-contents"
            onClick={() => open((value) => !value)}
          >
            <img src={import.meta.env.BASE_URL + 'vanity-pouch.webp'} alt="" width="960" height="448" />
          </button>
        </div>
      </section>
      <div id="collection-contents" className="collection-contents" hidden={!opened}>
        <div className="flex items-center justify-between collection-title">
          <h2>Мои средства</h2>
          <button className="link" onClick={() => edit(blank(crypto.randomUUID()))}>
            <Plus /> Добавить
          </button>
        </div>
        <Choices items={['Все', ...statuses]} selected={filter} change={set} />
        <div className="collection-tools">
          <label className="catalog-role">
            Роль в уходе{' '}
            <select value={roleFilter} onChange={(e) => setRole(e.target.value)}>
              <option value="">Все роли</option>
              {[...new Set(d.products.map(role))].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <div className="view-toggle" aria-label="Вид коллекции" role="group">
            <button aria-pressed={view === 'shelf'} aria-label="Полка" onClick={() => setView('shelf')}>
              <LayoutGrid size={18} />
            </button>
            <button aria-pressed={view === 'list'} aria-label="Список" onClick={() => setView('list')}>
              <ListIcon size={20} />
            </button>
          </div>
        </div>
        <List
          items={d.products.filter(
            (p) =>
              (!filter || p.status === statuses[filter - 1]) && (!roleFilter || role(p) === roleFilter),
          )}
          choose={edit}
          schedule={schedule}
          collectionView={view}
        />
      </div>
      {item && <Detail item={item} close={() => edit(undefined)} />}
    </>
  )
}
export function Countdown({ seconds }: { seconds: number }) {
  const [end, set] = useState(0),
    [left, tick] = useState(seconds)
  useEffect(() => {
    if (!end) return
    const id = setInterval(() => {
      const n = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      tick(n)
      if (!n) set(0)
    }, 300)
    return () => clearInterval(id)
  }, [end])
  return (
    <button
      className="soft"
      onClick={() => {
        tick(seconds)
        set(end ? 0 : Date.now() + seconds * 1000)
      }}
    >
      <Timer />
      {end
        ? 'Остановить · ' + left + ' с'
        : left
          ? 'Таймер · ' + seconds + ' с'
          : 'Время вышло · Повторить'}
    </button>
  )
}
export function Detail({
  item,
  close,
  ended = false,
}: {
  item: Product
  close: () => void
  ended?: boolean
}) {
  const { d, commit, today } = useDiary()
  const [p, set] = useState<Product>(ended ? { ...item, status: 'Закончились', remaining: 0 } : item),
    [plan, show] = useState(false),
    [saved, done] = useState(false),
    [replacement, setReplacement] = useState<Product>(),
    [rebuild, setRebuild] = useState(false)
  const built = p.id.startsWith('P'),
    newItem = !d.products.some((q) => q.id === p.id)
  const change = (x: Partial<Product>) => {
    set({ ...p, ...x })
    done(false)
  }
  const last = Object.keys(d.days)
    .sort()
    .reverse()
    .find((x) => [d.days[x].am, d.days[x].pm].some((s) => s?.marks.some((m) => m.id === p.id && m.done)))
  const upcoming = nextUse(d, p.id, today)
  const program = currentProgram(d, today)
  const applications = Object.keys(d.days)
    .sort()
    .reverse()
    .filter((x) =>
      [d.days[x].am, d.days[x].pm].some((s) => s?.marks.some((m) => m.id === p.id && m.done)),
    )
  const expiry = expires(p)
  const off =
    p.status === 'Закончились' ||
    p.status === 'Отложены' ||
    p.remaining === 0 ||
    (!!expiry && expiry < today)
  const alternatives = off && saved ? replacementOptions(d, today, p) : []
  async function save() {
    if (
      await commit((data) => {
        const index = data.products.findIndex((q) => q.id === p.id)
        const status = p.remaining === 0 ? 'Закончились' : p.status
        const changes = [...(data.products[index]?.changes ?? p.changes ?? [])]
        if (index < 0 || data.products[index].status !== status) changes.push({ date: today, status })
        const stored = { ...p, status, changes }
        if (index < 0) data.products.push(stored)
        else data.products[index] = stored
        if (off || (!active(item) && active(p)) || item.kind !== p.kind) retire(data, p.id, today)
      })
    ) {
      if (p.remaining === 0) set({ ...p, status: 'Закончились' })
      done(true)
    }
  }
  return (
    <Sheet title={newItem ? 'Новое средство' : 'О средстве'} close={close}>
      {built ? (
        <div className="showcase">
          <Bottle p={p} />
          <h3>{p.name}</h3>
        </div>
      ) : (
        <>
          <Field label="Бренд и название" value={p.name} change={(name) => change({ name })} />
          <label>
            Шаг
            <select value={p.kind} onChange={(e) => change({ kind: +e.target.value })}>
              {kinds.map((k, i) => (
                <option value={i} key={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <Field label="Область применения" value={p.area} change={(area) => change({ area })} />
          <Note
            label="Задача и порядок нанесения"
            value={p.instruction}
            change={(instruction) => change({ instruction })}
          />
          <Toggle
            label="Содержит ретиноид"
            value={p.retinoid}
            change={(retinoid) => change({ retinoid })}
          />
        </>
      )}
      <small>
        {built ? p.id + ' · ' : ''}
        {p.area} · {label(p)}
      </small>
      {built && <p>{p.instruction}</p>}
      {p.retinoid && <p className="hint">{caution}</p>}
      <small>Последнее применение · {last ? display(last, { dateStyle: 'long' }) : 'Нет записей'}</small>
      <div className="program-trial stack compact">
        <b>{role(p)}</b>
        <p>
          {upcoming
            ? (upcoming.conditional ? 'Предварительное знакомство · ' : 'Следующее применение · ') +
              display(upcoming.date) +
              ', ' +
              names[upcoming.period].toLowerCase()
            : program && !newItem
              ? exclusion(d, program, today, p)
              : 'В ближайших планах пока нет'}
        </p>
        <small>Дней с отметкой применения · {applications.length}</small>
      </div>
      {!!applications.length && (
        <details>
          <summary>История применения · {applications.length}</summary>
          <div className="stack compact">
            {applications.map((date) => (
              <div key={date}>
                <b>{display(date, { dateStyle: 'long' })}</b>
                <small>
                  {[0, 1]
                    .filter((period) =>
                      d.days[date][period ? 'pm' : 'am']?.marks.some((m) => m.id === p.id && m.done),
                    )
                    .map((period) => names[period])
                    .join(' · ')}
                </small>
                {!!d.days[date].skin?.feel?.length && (
                  <small>
                    Наблюдения за этот день ·{' '}
                    {d.days[date].skin!.feel!.map((i) => symptoms[i]).join(', ')}
                  </small>
                )}
              </div>
            ))}
            <small>Совпадение по дате не определяет причину реакции.</small>
          </div>
        </details>
      )}
      {!newItem && p.kind !== 11 && (
        <details>
          <summary>Анализ применения</summary>
          <ProductObservations product={p} end={today} />
        </details>
      )}
      <Choices
        items={statuses}
        selected={statuses.indexOf(p.status)}
        change={(i) => change({ status: statuses[i] })}
      />
      <small>
        {off
          ? 'Сохранение уберёт средство из будущего плана. Прошлые отметки останутся.'
          : 'Привычное средство можно учесть при пересборке программы.'}
      </small>
      {p.seconds > 0 && <Countdown seconds={p.seconds} key={p.seconds} />}
      <h3>Состав и ограничения</h3>
      {built ? (
        <p>{p.components}</p>
      ) : (
        <Note
          label="Важные компоненты"
          value={p.components}
          change={(components) => change({ components })}
        />
      )}
      <small>
        {p.verified && p.verified <= today && p.inci.trim() && p.source.trim() && p.version.trim()
          ? 'Сверено с упаковкой · ' + display(p.verified, { dateStyle: 'long' })
          : 'Список неполный. Совместимость не подтверждена.'}
      </small>
      {!p.link && p.inci && (
        <small>Текст INCI доступен ниже. Ссылку на карточку предстоит уточнить.</small>
      )}
      {!p.link && !p.inci && <small>Ссылка на INCI пока не подтверждена.</small>}
      {p.link && (
        <a href={p.link} target="_blank" rel="noreferrer">
          Источник состава · {p.source}
        </a>
      )}
      <details>
        <summary>INCI и сверка этикетки</summary>
        <div className="stack">
          <Note
            label="Полный список INCI"
            value={p.inci}
            change={(inci) => change({ inci, verified: undefined })}
          />
          <Field
            label="Версия"
            value={p.version}
            change={(version) => change({ version, verified: undefined })}
          />
          <Field
            label="Источник"
            value={p.source}
            change={(source) => change({ source, verified: undefined })}
          />
          {!built && (
            <Field label="Ссылка на INCI (https)" value={p.link} change={(link) => change({ link })} />
          )}
          <Note
            label="Расхождения и сомнения"
            value={p.difference}
            change={(difference) => change({ difference })}
          />
          <Field
            type="date"
            label="Я сверила эту версию с упаковкой"
            value={p.verified}
            max={today}
            change={(v) => change({ verified: v || undefined })}
          />
        </div>
      </details>
      <a
        href="https://www.aad.org/public/everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products"
        target="_blank"
        rel="noreferrer"
      >
        Как проверить переносимость · AAD
      </a>
      <Field
        type="date"
        label="Дата открытия"
        value={p.opened}
        max={today}
        change={(v) => change({ opened: v || undefined })}
      />
      <Field
        type="date"
        label="Годен до"
        value={p.expiry}
        change={(v) => change({ expiry: v || undefined })}
      />
      <Field
        type="number"
        label="Срок после вскрытия, месяцев по маркировке"
        value={p.paoMonths}
        min="1"
        max="60"
        change={(v) => change({ paoMonths: v ? +v : undefined })}
      />
      <Field
        type="number"
        label="Примерный остаток, %"
        value={p.remaining}
        min="0"
        max="100"
        change={(v) =>
          change({ remaining: v ? +v : undefined, ...(v === '0' ? { status: 'Закончились' } : {}) })
        }
      />
      {expiry && <small>Использовать до · {display(expiry, { dateStyle: 'long' })}</small>}
      {expiry && expiry < today && <p className="hint">Срок годности истёк</p>}
      {([0, 1, 2, 5, 11].includes(p.kind) || p.id === 'P17') && (
        <Field
          label="Таймер в секундах, только по инструкции"
          type="number"
          max="43200"
          min="0"
          value={p.seconds || ''}
          change={(v) => change({ seconds: +v })}
        />
      )}
      {(p.seconds < 0 || p.seconds > 43200 || !Number.isInteger(p.seconds)) && (
        <small>Укажи целое число секунд от 0 до 43200.</small>
      )}
      <Note label="Заметка" value={p.note} change={(note) => change({ note })} />
      {p.link && !/^https:\/\//.test(p.link) && (
        <small>Адрес источника должен начинаться с https://</small>
      )}
      <button
        className="primary"
        disabled={
          !p.name.trim() ||
          p.seconds < 0 ||
          p.seconds > 43200 ||
          !Number.isInteger(p.seconds) ||
          saved ||
          (!!p.link && !/^https:\/\//.test(p.link)) ||
          (p.paoMonths !== undefined &&
            (!Number.isInteger(p.paoMonths) || p.paoMonths < 1 || p.paoMonths > 60)) ||
          (p.remaining !== undefined &&
            (!Number.isInteger(p.remaining) || p.remaining < 0 || p.remaining > 100))
        }
        onClick={save}
      >
        {saved ? 'Сохранено' : 'Сохранить средство'}
      </button>
      {saved && off && p.kind !== 11 && (
        <div className="program-trial stack compact">
          <h3>Возможная замена</h3>
          {alternatives.length ? (
            <>
              <p>
                Эти средства выполняют ту же роль. Проверь знакомство и инструкцию перед обновлением
                программы.
              </p>
              {alternatives.map((q) => (
                <button className="picked" key={q.id} onClick={() => setReplacement(q)}>
                  <Bottle p={q} />
                  <span>{q.name}</span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </>
          ) : (
            <p>Подходящего средства той же роли в косметичке пока нет.</p>
          )}
        </div>
      )}
      {saved && p.kind !== 11 && (
        <>
          <button className="soft" onClick={() => setRebuild(true)}>
            Пересобрать программу
          </button>
          <button className="soft" onClick={() => show(true)}>
            Настроить план дня
          </button>
        </>
      )}
      {(replacement || rebuild) && (
        <ProgramSheet
          date={today}
          replacement={replacement}
          editing
          close={() => {
            setReplacement(undefined)
            setRebuild(false)
          }}
        />
      )}
      {plan && <Plan date={today} initial={active(p) ? 1 : 0} close={() => show(false)} />}
    </Sheet>
  )
}
export function Plan({ date, initial, close }: { date: string; initial: Period; close: () => void }) {
  const [period, set] = useState(initial)
  return (
    <Sheet title={'План · ' + display(date)} close={close}>
      <PeriodSwitch period={period} set={set} />
      <PlanForm key={period} date={date} period={period} close={close} />
    </Sheet>
  )
}
function PlanForm({ date, period, close }: { date: string; period: Period; close: () => void }) {
  const { d, commit } = useDiary()
  const current = routine(d, date, period)
  const [ids, set] = useState(current.state.plan.filter((id) => id !== 'remove')),
    [once, single] = useState(true),
    [info, tell] = useState(''),
    [ok, confirm] = useState(false)
  const chosen = ids.map((id) => get(d, id))
  const ret = chosen.some((p) => p.retinoid)
  const problem = (p: Product) => reason(d, date, period, p, [...current.actual, ...chosen])
  const extra = chosen.filter((p) => !base(p) && p.kind !== 10)
  const issue =
    chosen.map(problem).find(Boolean) ||
    (period && extra.length > 1 ? 'Оставь одно дополнение к вечерней базе.' : '')
  function toggle(p: Product) {
    tell('')
    confirm(false)
    if (ids.includes(p.id)) {
      set(ids.filter((id) => id !== p.id))
      return
    }
    const why = problem(p)
    if (why) {
      tell(why)
      return
    }
    if (period && !base(p) && extra.length && !extra.some((q) => q.kind === p.kind && p.kind === 7)) {
      tell('Для вечера выбери одно дополнение. Сначала убери «' + extra[0].name + '».')
      return
    }
    const next = chosen.filter(
      (q) => ![0, 1, 7, 10].includes(p.kind) || q.kind !== p.kind || active(q) !== active(p),
    )
    if (active(p)) single(true)
    set([...next.map((q) => q.id), p.id])
  }
  return (
    <>
      <p>Подтверди каждое средство отдельно. Новые средства добавляй по одному.</p>
      <div className="stack compact">
        {chosen.map((p) => (
          <button className="picked" key={p.id} onClick={() => toggle(p)}>
            <Bottle p={p} />
            <span>{p.name}</span> ×
          </button>
        ))}
      </div>
      {ret && (
        <>
          <p className="hint">{caution}</p>
          <a
            href="https://www.aad.org/public/everyday-care/skin-care-secrets/routine/pregnancy-skin-care"
            rel="noreferrer"
            target="_blank"
          >
            Ограничения при беременности · AAD
          </a>
          <Toggle label="Ограничения учтены, выбираю вручную" value={ok} change={confirm} />
        </>
      )}
      {chosen.some((p) => !placeholder(p.id) && !p.verified) && (
        <small>Составы могут быть неполными. Совместимость не подтверждена.</small>
      )}
      {!chosen.some(active) ? (
        <Toggle label="Только эта дата" value={once} change={single} />
      ) : (
        <small>Активный шаг добавляется только на выбранную дату.</small>
      )}
      {!once && <small>Новый план действует с этой даты. Отдельно выбранные дни сохранятся.</small>}
      {issue && <p className="hint">{issue}</p>}
      <button
        disabled={!!issue || (ret && !ok)}
        className="primary"
        onClick={async () => {
          if (
            await commit((data) => {
              setPlan(data, date, period, once, ids)
              if (
                !once &&
                current.state.version &&
                data.plans.some((p) => p.once && p.id === current.state.version)
              )
                setPlan(data, date, period, true, ids)
            })
          )
            close()
        }}
      >
        Сохранить · {names[period]}
      </button>
      <div className="chips">
        {['wash', 'cream'].map((id) => (
          <button key={id} aria-pressed={ids.includes(id)} onClick={() => toggle(get(d, id))}>
            {label(get(d, id))} без названия
          </button>
        ))}
      </div>
      {info && (
        <p role="status" className="hint reason">
          {info}
        </p>
      )}
      <List items={d.products.filter((p) => p.kind !== 11)} choose={toggle} selected={ids} />
    </>
  )
}
