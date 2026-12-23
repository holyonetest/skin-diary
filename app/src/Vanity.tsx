import { useMemo, useRef, useState, type MouseEvent } from 'react'
import { Check, ChevronRight, CircleCheck, Info, Plus, Search, X } from 'lucide-react'
import { Bottle } from './Bottle'
import { Sheet, useDiary } from './ui'
import { blank, currentProgram, label, type Product } from './model'
import { canInclude, setIncluded, startAdaptive } from './adaptive'
import { availableProduct, upcomingUses } from './program'
import { availability, matchesSearch, scheduleReason, shelfTitle, visitLabel } from './collection'
import { ProductEditor } from './ProductEditor'

export function CollectionSetup({
  close,
  complete = close,
}: {
  close: () => void
  complete?: () => void
}) {
  const { d, today, commit } = useDiary()
  const old = currentProgram(d, today)
  const selectable = d.products.filter((p) => availableProduct(today, p))
  const [values, set] = useState<string[]>(() =>
    selectable.filter((p) => !old || old.available.includes(p.id)).map((p) => p.id),
  )
  const [busy, setBusy] = useState(false)
  const all = values.length === selectable.length
  return (
    <Sheet title="Что есть в косметичке?" close={close}>
      <div className="setup-help">
        <p>Оставь только те средства, которые у тебя есть.</p>
        <div className="between">
          <small role="status">
            Выбрано {values.length} из {selectable.length}
          </small>
          <button className="link" onClick={() => set(all ? [] : selectable.map((p) => p.id))}>
            {all ? 'Снять выбор' : 'Выбрать все'}
          </button>
        </div>
      </div>
      <div className="simple-setup">
        {selectable.map((p) => (
          <button
            key={p.id}
            className="setup-line"
            aria-pressed={values.includes(p.id)}
            onClick={() =>
              set((current) =>
                current.includes(p.id) ? current.filter((id) => id !== p.id) : [...current, p.id],
              )
            }
          >
            <Bottle p={p} />
            <span>
              <small>{label(p)}</small>
              <b>{p.name}</b>
            </span>
            <span className="pick-indicator">{values.includes(p.id) && <Check size={17} />}</span>
          </button>
        ))}
      </div>
      <div className="savebar">
        <button
          className="primary"
          disabled={busy || !values.length}
          onClick={async () => {
            setBusy(true)
            if (await commit((data) => startAdaptive(data, today, values))) complete()
            else setBusy(false)
          }}
        >
          Составить уход
        </button>
      </div>
    </Sheet>
  )
}

const filters = ['Все', 'В уходе', 'Вне плана', 'На паузе']
const sample = ['P01', 'P03', 'P11', 'P12', 'P05']

function Pouch({
  chosen,
  latest,
  active,
  onPress,
}: {
  chosen: Product[]
  latest: string
  active: boolean
  onPress: () => void
}) {
  const order = [latest, ...sample]
  const priority = (p: Product) => (order.includes(p.id) ? order.indexOf(p.id) : order.length)
  const visible = [...chosen].sort((a, b) => priority(a) - priority(b)).slice(0, 5)
  return (
    <button
      className={'pouch' + (chosen.length ? ' filled' : '')}
      onClick={onPress}
      aria-label={active ? 'Показать всю косметичку' : 'Показать средства в уходе'}
      aria-pressed={active}
    >
      <span className="pouch-stage" aria-hidden="true">
        <span className="pouch-lining" />
        <span className="pouch-items">
          {visible.map((p, index) => {
            const position = index - (visible.length - 1) / 2
            return (
              <span
                key={p.id}
                className="pouch-item"
                style={{
                  transform:
                    'translateX(' +
                    position * 54 +
                    '%) translateY(' +
                    Math.abs(position) * 7 +
                    '%) rotate(' +
                    position * 7 +
                    'deg)',
                }}
              >
                <span className="pouch-bottle">
                  <Bottle p={p} />
                </span>
              </span>
            )
          })}
        </span>
        <img
          className="pouch-front"
          src={import.meta.env.BASE_URL + 'pouch.webp'}
          alt=""
          width={960}
          height={320}
        />
      </span>
    </button>
  )
}

function putInBag(source: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const bottle = source.querySelector('.packshot, .bottle')
  const pouch = document.querySelector('.pouch-front')
  if (!bottle || !pouch) return
  const bag = pouch.getBoundingClientRect()
  const target =
    bag.top > 0 ? bag : document.querySelector('nav [aria-current] .nav-icon')?.getBoundingClientRect()
  if (!target) return
  const origin = bottle.getBoundingClientRect()
  if (origin.bottom < 0 || origin.top > innerHeight) return
  const flying = document.createElement('span')
  flying.className = 'flying-product'
  flying.setAttribute('aria-hidden', 'true')
  flying.append(bottle.cloneNode(true))
  flying.style.left = origin.x + origin.width / 2 - 35 + 'px'
  flying.style.top = origin.y + origin.height / 2 - 35 + 'px'
  document.body.append(flying)
  const dx = target.x + target.width / 2 - origin.x - origin.width / 2
  const dy = target.y + target.height / 3 - origin.y - origin.height / 2
  const flight = flying.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 0.9 },
      {
        transform: 'translate(' + dx * 0.55 + 'px,' + (dy * 0.55 - 48) + 'px) rotate(9deg) scale(0.82)',
        opacity: 1,
        offset: 0.55,
      },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(0.4)', opacity: 0 },
    ],
    { duration: 390, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
  )
  flight.finished.finally(() => flying.remove())
}

export function SimpleCatalog() {
  const { d, today, commit } = useDiary()
  const program = currentProgram(d, today)
  const [query, search] = useState(''),
    [filter, setFilter] = useState(0),
    [item, open] = useState<Product>(),
    [latest, setLatest] = useState(''),
    [pending, setPending] = useState<Record<string, boolean>>({})
  const sequence = useRef(0),
    tokens = useRef(new Map<string, number>())
  const upcoming = useMemo(() => (program ? upcomingUses(d, today) : new Map()), [d, program, today])
  const selected = (p: Product) =>
    pending[p.id] ?? !!(program?.available.includes(p.id) && availableProduct(today, p))
  const chosen = d.products.filter(selected)
  async function changeCollection(ids: string[], value: boolean, restore = false) {
    if (!ids.length) return
    const token = ++sequence.current
    for (const id of ids) tokens.current.set(id, token)
    if (value) setLatest(ids[0])
    setPending((current) => ({ ...current, ...Object.fromEntries(ids.map((id) => [id, value])) }))
    await commit((data) => setIncluded(data, ids, value, today, restore))
    const finished = ids.filter((id) => tokens.current.get(id) === token)
    for (const id of finished) tokens.current.delete(id)
    setPending((current) => {
      const next = { ...current }
      for (const id of finished) delete next[id]
      return next
    })
  }
  function status(p: Product) {
    if (selected(p)) return 1
    if (p.kind !== 11 && availability(p, today)) return 3
    return 2
  }
  const products = d.products.filter((p) => (!filter || status(p) === filter) && matchesSearch(p, query))
  const bulk = products.filter((p) => !selected(p) && availableProduct(today, p)).map((p) => p.id)
  function toggle(e: MouseEvent<HTMLButtonElement>, p: Product) {
    if (!canInclude(p, today)) return open(p)
    const value = !selected(p)
    if (value && e.detail) putInBag(e.currentTarget)
    void changeCollection([p.id], value, true)
  }
  function clear() {
    search('')
    setFilter(0)
  }
  return (
    <div className="vanity">
      <div className="vanity-hero">
        <Pouch
          chosen={chosen}
          latest={latest}
          active={filter === 1}
          onPress={() => {
            search('')
            setFilter(filter === 1 ? 0 : 1)
          }}
        />
        <div className="catalog-bulk" aria-busy={Object.keys(pending).length > 0}>
          <small role="status" aria-atomic="true">
            {chosen.length} в программе
          </small>
          {!!bulk.length && (
            <button className="link" onClick={() => changeCollection(bulk, true)}>
              <CircleCheck size={16} />
              {query || filter ? 'Добавить найденные' : 'Добавить все'} ({bulk.length})
            </button>
          )}
        </div>
      </div>
      <div className="catalog-controls">
        <div className="catalog-tools">
          <label className="search-line">
            <Search size={19} />
            <input
              aria-label="Поиск средств"
              name="product-search"
              type="search"
              autoComplete="off"
              placeholder="Название или тип…"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button
            className="icon add-product"
            aria-label="Добавить средство"
            onClick={() => open(blank(crypto.randomUUID()))}
          >
            <Plus />
          </button>
        </div>
        <div className="simple-filters" role="group" aria-label="Статус средства">
          {filters.map((f, i) => (
            <button key={f} aria-pressed={filter === i} onClick={() => setFilter(i)}>
              {f}
            </button>
          ))}
        </div>
      </div>
      <section className="product-grid" aria-label="Средства">
        {products.map((p) => {
          const next = upcoming.get(p.id)
          const enabled = selected(p)
          const selectable = canInclude(p, today)
          const title = shelfTitle(p)
          const inactive = availability(p, today)
          const hint = enabled
            ? next
              ? visitLabel(next, today)
              : pending[p.id]
                ? 'В уходе'
                : scheduleReason(d, p, today)
            : inactive || 'Добавить в уход'
          return (
            <article key={p.id} className={'simple-product catalog-product tone-' + p.kind}>
              <button
                className="catalog-choice"
                aria-pressed={selectable ? enabled : undefined}
                onClick={(e) => toggle(e, p)}
              >
                <span className="shelf-photo">
                  <Bottle p={p} />
                  {selectable && (
                    <span className="pick-indicator" aria-hidden="true">
                      <Plus size={19} />
                      <Check size={17} />
                    </span>
                  )}
                </span>
                <span className="shelf-copy">
                  <b>{title.brand}</b>
                  <span>{title.name}</span>
                  <small>{hint}</small>
                </span>
                <span className="sr-only">
                  {!selectable
                    ? 'О средстве'
                    : enabled
                      ? 'Убрать из ухода'
                      : inactive
                        ? 'Вернуть в уход'
                        : ''}
                </span>
              </button>
              {selectable && (
                <button
                  className="catalog-detail"
                  aria-label={'О средстве · ' + p.name}
                  onClick={() => open(p)}
                >
                  <Info size={19} />
                </button>
              )}
            </article>
          )
        })}
      </section>
      {!products.length && (
        <section className="empty">
          <h2>
            {query
              ? 'Ничего не нашлось'
              : ['Пока пусто', 'Уход пока пуст', 'Все средства в уходе', 'На паузе ничего нет'][filter]}
          </h2>
          <button className="soft" onClick={clear}>
            <X size={16} /> Показать все средства
          </button>
        </section>
      )}
      {item && (
        <ProductEditor
          key={item.id}
          item={item}
          close={() => open(undefined)}
          onCreated={(id) => {
            clear()
            setLatest(id)
            window.scrollTo(0, 0)
          }}
        />
      )}
    </div>
  )
}

export function ProductVisit({
  p,
  date,
  period,
  click,
}: {
  p: Product
  date: string
  period: 0 | 1
  click: () => void
}) {
  const { today } = useDiary()
  return (
    <button className="product-visit" onClick={click}>
      <Bottle p={p} />
      <span>
        <b>{p.name}</b>
        <small>{visitLabel({ date, period }, today)}</small>
      </span>
      <ChevronRight size={17} />
    </button>
  )
}
