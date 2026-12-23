import { useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  Camera,
  Check,
  ChevronRight,
  Clock3,
  PackageCheck,
  Pause,
  Pencil,
  Trash2,
} from 'lucide-react'
import { Bottle } from './Bottle'
import { LabelScan } from './LabelScan'
import { Field, Note, Sheet, Toggle, useDiary } from './ui'
import {
  active,
  base,
  caution,
  currentProgram,
  directions,
  display,
  expires,
  kinds,
  label,
  saveProduct,
  type Product,
} from './model'
import { canInclude, containsRetinoid, periodOf, setIncluded } from './adaptive'
import { nextUse } from './program'
import { scheduleReason, visits, visitLabel, type Visit } from './collection'
import { processPhoto, type Picture } from './storage'

function ProductCalendar({ item, close }: { item: Product; close: () => void }) {
  const { d, today, openDay } = useDiary()
  const { plan, past } = useMemo(() => visits(d, item.id, today), [d, item.id, today])
  const next = plan[0] ?? (currentProgram(d, today) && nextUse(d, item.id, today))
  const jump = ({ date, period }: Visit) => {
    close()
    openDay(date, period)
  }
  const link = (entry: Visit) => (
    <button className="visit-link" key={entry.date + entry.period} onClick={() => jump(entry)}>
      {visitLabel(entry, today)} <ChevronRight size={16} />
    </button>
  )
  return (
    <section className="product-calendar">
      {next ? (
        <button className="row" onClick={() => jump(next)}>
          <CalendarDays size={20} />
          <span>
            <small>Ближайшее применение</small>
            <b>{visitLabel(next, today)}</b>
          </span>
          <ChevronRight size={18} />
        </button>
      ) : (
        <p className="hint">{scheduleReason(d, item, today)}</p>
      )}
      {plan.length > 0 && (
        <details className="options">
          <summary>
            <CalendarDays size={18} />В плане на 28 дней · {plan.length}
          </summary>
          <div className="visit-list">{plan.map(link)}</div>
        </details>
      )}
      {past.length > 0 && (
        <details className="options">
          <summary>
            <Clock3 size={18} />
            История применений · {past.length}
          </summary>
          <div className="visit-list">{past.map(link)}</div>
        </details>
      )}
    </section>
  )
}

export function ProductEditor({
  item,
  close,
  onCreated,
}: {
  item: Product
  close: () => void
  onCreated?: (id: string) => void
}) {
  const { d, today, commit } = useDiary()
  const [p, set] = useState({ ...item }),
    [busy, setBusy] = useState(false),
    [photo, setPhoto] = useState<Picture>(),
    [preview, show] = useState(''),
    [photoError, report] = useState(''),
    [editing, edit] = useState(false)
  const built = /^P\d\d$/.test(p.id)
  const isNew = !d.products.some((q) => q.id === p.id)
  const editable = editing || isNew
  const program = currentProgram(d, today)
  const expired = expires(p)
  const invalidLimit =
    p.weeklyLimit !== undefined &&
    (!Number.isInteger(p.weeklyLimit) || p.weeklyLimit < 1 || p.weeklyLimit > 7)
  const invalidDuration = !Number.isInteger(p.seconds) || p.seconds < 0 || p.seconds > 43200
  const invalidOpening = !!p.opened && p.opened > today
  const invalidMonths =
    p.paoMonths !== undefined && (!Number.isInteger(p.paoMonths) || p.paoMonths < 1 || p.paoMonths > 60)
  const wrongRole = active(p) && [0, 10].includes(p.kind)
  const disabled =
    busy ||
    !p.name.trim() ||
    invalidLimit ||
    invalidDuration ||
    invalidMonths ||
    invalidOpening ||
    wrongRole
  function patch(values: Partial<Product>) {
    set((prev) => ({
      ...prev,
      ...values,
      ...(!built && values.inci && containsRetinoid(values.inci) ? { retinoid: true } : {}),
    }))
  }
  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo.thumb)
    show(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  async function addPhoto(file: File) {
    setBusy(true)
    report('')
    try {
      setPhoto(await processPhoto(file))
      patch({ imageId: crypto.randomUUID() })
    } catch {
      report('Не удалось открыть снимок. Попробуй другое фото.')
    } finally {
      setBusy(false)
    }
  }
  async function save(status = p.status) {
    if (busy) return
    setBusy(true)
    const changed = (
      [
        'kind',
        'inci',
        'area',
        'retinoid',
        'instruction',
        'preferredPeriod',
        'weeklyLimit',
        'seconds',
      ] as const
    ).some((key) => p[key] !== item[key])
    const media = {
      put: photo && p.imageId ? new Map([[p.imageId, photo]]) : undefined,
      remove: item.imageId && item.imageId !== p.imageId ? [item.imageId] : undefined,
    }
    const ok = await commit((data) => {
      const updated = saveProduct(
        data,
        {
          ...p,
          name: p.name.trim(),
          status,
          remaining: status === 'Закончились' ? 0 : p.remaining === 0 ? undefined : p.remaining,
          verified: p.inci !== item.inci ? (p.inci.trim() ? today : undefined) : p.verified,
          source: p.inci.trim() && p.inci !== item.inci ? 'Этикетка упаковки' : p.source,
          version: changed || isNew ? crypto.randomUUID() : p.version,
        },
        today,
      )
      if (isNew) setIncluded(data, [updated.id], true, today)
    }, media)
    if (ok) {
      if (isNew) onCreated?.(p.id)
      close()
    } else setBusy(false)
  }
  const activeInProgram =
    program?.available.includes(p.id) && !['Закончились', 'Отложены'].includes(p.status)
  const canRestore = canInclude(p, today) && !activeInProgram && !isNew
  const fixedPeriod = active(p) || [0, 9, 10, 11].includes(p.kind)
  return (
    <Sheet title={isNew ? 'Новое средство' : editing ? 'Изменить средство' : 'О средстве'} close={close}>
      {(!isNew || p.imageId) && (
        <div className="showcase">
          {photo && preview ? (
            <span className="packshot own">
              <img src={preview} alt="Упаковка" />
            </span>
          ) : (
            <Bottle p={p} />
          )}
          <div>
            <small>
              {label(p)} · {p.area}
            </small>
            <b>{p.name}</b>
          </div>
        </div>
      )}
      {!editable ? (
        <>
          <ProductCalendar item={item} close={close} />
          {directions(p) && <p>{directions(p)}</p>}
          {active(p) && (
            <small className="hint">
              Активный вечер при ежедневной защите SPF 30+. {p.retinoid && caution}
            </small>
          )}
          {p.seconds > 0 && <small>Таймер по этикетке · {p.seconds / 60} мин</small>}
          {!!p.weeklyLimit && <small>Максимум дней за неделю · {p.weeklyLimit}</small>}
          {expired && (
            <small className={expired < today ? 'problem' : ''}>
              Годен до {display(expired, { dateStyle: 'long' })}
            </small>
          )}
          {p.note && <p className="hint">{p.note}</p>}
          {(p.components || p.inci) && (
            <details className="options">
              <summary>Состав и источник</summary>
              <div className="stack compact">
                {p.components && <p>{p.components}</p>}
                {p.inci ? (
                  <p>{p.inci}</p>
                ) : (
                  <small>Указаны отдельные компоненты. Полный состав есть на упаковке.</small>
                )}
                <small>
                  {[p.source, p.verified && display(p.verified, { dateStyle: 'long' }), p.difference]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </div>
            </details>
          )}
          {canRestore && (
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                if (await commit((data) => setIncluded(data, [p.id], true, today, true))) close()
                else setBusy(false)
              }}
            >
              <Check size={18} />
              {p.status === 'Отложены' || p.status === 'Закончились'
                ? 'Вернуть в уход'
                : 'Добавить в уход'}
            </button>
          )}
          <button className="soft" onClick={() => edit(true)}>
            <Pencil size={17} /> Изменить средство
          </button>
          {p.status !== 'Закончились' && (
            <div className="pair">
              {p.status !== 'Отложены' && (
                <button disabled={busy} className="link" onClick={() => save('Отложены')}>
                  <Pause size={17} />
                  Отложить
                </button>
              )}
              <button disabled={busy} className="link" onClick={() => save('Закончились')}>
                <PackageCheck size={18} />
                Закончилось
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="photo-controls">
            <label className="file soft">
              <Camera size={19} /> {p.imageId ? 'Заменить фото' : 'Фото упаковки'}
              <input
                type="file"
                accept="image/*"
                aria-label="Фото упаковки"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void addPhoto(file)
                  e.target.value = ''
                }}
              />
            </label>
            {p.imageId && (
              <button
                aria-label="Убрать фото"
                className="icon"
                disabled={busy}
                onClick={() => {
                  patch({ imageId: undefined })
                  setPhoto(undefined)
                  show('')
                }}
              >
                <Trash2 size={19} />
              </button>
            )}
          </div>
          {photoError && (
            <p className="problem" role="alert">
              {photoError}
            </p>
          )}
          <LabelScan allowName={!built} apply={patch} />
          {!built && (
            <>
              <Field
                label="Название"
                value={p.name}
                change={(name) => patch({ name })}
                placeholder="Как написано на упаковке"
              />
              <label>
                Роль
                <select
                  value={p.kind}
                  onChange={(e) => {
                    const kind = +e.target.value
                    patch({
                      kind,
                      preferredPeriod: undefined,
                      area:
                        kind === 11
                          ? 'Волосы'
                          : kind === 6
                            ? 'Вокруг глаз'
                            : ['Волосы', 'Вокруг глаз'].includes(p.area)
                              ? 'Лицо'
                              : p.area,
                    })
                  }}
                >
                  {kinds.map((k, i) => (
                    <option key={i} value={i}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <Field label="Область нанесения" value={p.area} change={(area) => patch({ area })} />
            </>
          )}
          <Note label="Состав с упаковки (INCI)" value={p.inci} change={(inci) => patch({ inci })} />
          {!built && (
            <Toggle
              label="Содержит ретиноид"
              value={p.retinoid}
              change={(retinoid) => patch({ retinoid: retinoid || containsRetinoid(p.inci) })}
            />
          )}
          {!built && containsRetinoid(p.inci) && (
            <small>В составе есть ретиноид. Приложение выделит для него отдельный вечер.</small>
          )}
          {wrongRole && (
            <small role="alert" className="problem">
              Для ретиноида выбери роль вечернего средства.
            </small>
          )}
          <Note
            label="Инструкция с упаковки"
            value={directions(p)}
            change={(instruction) => patch({ instruction })}
          />
          {!built && !fixedPeriod && (
            <label>
              Когда наносить
              <select
                value={p.preferredPeriod ?? (base(p) ? '' : periodOf(p))}
                onChange={(e) =>
                  patch({ preferredPeriod: e.target.value ? +e.target.value : undefined })
                }
              >
                {base(p) && <option value="">Утром и вечером</option>}
                <option value={0}>Утром</option>
                <option value={1}>Вечером</option>
              </select>
            </label>
          )}
          {p.kind !== 11 && (
            <>
              <Field
                label="Максимум дней в неделю по инструкции"
                type="number"
                min="1"
                max="7"
                value={p.weeklyLimit}
                change={(v) => patch({ weeklyLimit: v ? +v : undefined })}
                placeholder="От 1 до 7"
              />
              {invalidLimit && (
                <small role="alert" className="problem">
                  Укажи целое число от 1 до 7.
                </small>
              )}
              {(base(p) || p.kind === 10) && p.weeklyLimit !== undefined && p.weeklyLimit < 7 && (
                <small className="hint">
                  Для ежедневной базы нужно средство, разрешённое каждый день. Эта упаковка останется в
                  запасе.
                </small>
              )}
              {([2, 5, 9].includes(p.kind) || p.id === 'P17' || p.seconds > 0 || !built) && (
                <>
                  <Field
                    label="Время выдержки по инструкции, минут"
                    type="number"
                    min="0"
                    max="720"
                    step="any"
                    value={p.seconds ? p.seconds / 60 : ''}
                    change={(v) => patch({ seconds: Math.round(Number(v) * 60) })}
                  />
                  {invalidDuration && (
                    <small role="alert" className="problem">
                      Допустимо от 0 до 720 минут.
                    </small>
                  )}
                </>
              )}
            </>
          )}
          <details className="options" open={!!item.opened || !!item.expiry}>
            <summary>Срок годности и заметка</summary>
            <div className="stack">
              <Field
                label="Годен до (если указан)"
                type="date"
                value={p.expiry}
                change={(v) => patch({ expiry: v || undefined })}
              />
              <Field
                label="Дата вскрытия"
                type="date"
                max={today}
                value={p.opened}
                change={(v) => patch({ opened: v || undefined })}
              />
              <Field
                label="После вскрытия, месяцев"
                type="number"
                min="1"
                max="60"
                value={p.paoMonths}
                change={(v) => patch({ paoMonths: v ? +v : undefined })}
              />
              {invalidOpening && (
                <small className="problem" role="alert">
                  Укажи сегодняшнюю или прошедшую дату.
                </small>
              )}
              {invalidMonths && (
                <small className="problem" role="alert">
                  Укажи целое число от 1 до 60.
                </small>
              )}
              {expired && <small>Использовать до {display(expired, { dateStyle: 'long' })}</small>}
              <Note label="Моя заметка" value={p.note} change={(note) => patch({ note })} />
            </div>
          </details>
          {isNew && !canInclude(p, today) && (
            <small>Эта упаковка останется в косметичке вне плана для лица.</small>
          )}
          <div className="savebar">
            <button
              className="primary"
              disabled={disabled}
              onClick={() => save(isNew ? 'Новые' : p.status)}
            >
              {busy ? 'Сохраняю…' : isNew ? 'Добавить средство' : 'Сохранить средство'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}
