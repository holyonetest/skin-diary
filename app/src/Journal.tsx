import { useRef, useState } from 'react'
import { MapPin, Camera } from 'lucide-react'
import {
  doctor,
  adaptationPaused,
  display,
  evenings,
  events,
  eveningInfo,
  removeMakeupPlan,
  onMap,
  stages,
  symptoms,
  trouble,
  warning,
  zones,
  type Skin,
  type Spot,
} from './model'
import { Choices, Field, Note, Sheet, Toggle, useDiary } from './ui'
import { Gallery } from './Photos'
export function Journal({
  date,
  close,
  quick = false,
}: {
  date: string
  close: () => void
  quick?: boolean
}) {
  const { d, commit } = useDiary()
  const [skin, set] = useState<Skin>(d.days[date]?.skin ?? {}),
    [spots, map] = useState(d.spots),
    [cycle, toggle] = useState(d.cycles.includes(date))
  const saving = useRef(false)
  const update = (patch: Partial<Skin>) => set({ ...skin, ...patch })
  const suggestion = eveningInfo(d, date).derived
  const n = skin.newSpots,
    count = onMap({ ...d, spots }, date)
  function toggleFeel(i: number) {
    const prev = skin.feel ?? []
    update({
      feel: prev.includes(i) ? prev.filter((x) => x !== i) : i ? [...prev.filter(Boolean), i] : [0],
    })
  }
  const save = async () => {
    if (saving.current) return
    saving.current = true
    try {
      if (
        await commit((data) => {
          const row = (data.days[date] ??= {})
          const answered = Object.values(skin).some(
            (x) => x !== undefined && x !== '' && (!Array.isArray(x) || x.length),
          )
          if (answered) row.skin = skin
          else {
            delete row.skin
            if (!row.pm && !row.am) delete data.days[date]
          }
          if (!skin.makeup && row.pm) removeMakeupPlan(row.pm)
          data.spots = spots
          if (data.cycle)
            data.cycles = [...data.cycles.filter((x) => x !== date), ...(cycle ? [date] : [])]
        })
      )
        close()
    } finally {
      saving.current = false
    }
  }
  return (
    <Sheet title={'Запись · ' + display(date)} close={close}>
      {quick && (
        <p className="quick-journal-hint">
          Отметь то, что заметила сегодня. Можно пропустить любой вопрос.
        </p>
      )}
      {quick && adaptationPaused(d, date) && (
        <p className="hint">Дополнения в уходе сейчас на паузе. Новая запись поможет уточнить план.</p>
      )}
      <div className="quick-journal-fields">
        <h3>Как чувствует себя кожа?</h3>
        <Choices items={symptoms.slice(0, 6)} selected={skin.feel} change={toggleFeel} />
        <details open={skin.feel?.some((i) => i >= 6) || undefined}>
          <summary>Другие ощущения и сильный дискомфорт</summary>
          <Choices
            items={symptoms.slice(6)}
            selected={skin.feel?.filter((i) => i >= 6).map((i) => i - 6)}
            change={(i) => toggleFeel(i + 6)}
          />
        </details>
        {(doctor(skin) || trouble(skin)) && <p className="hint">{warning}</p>}
        <h3>Новые воспаления, по желанию</h3>
        <Choices
          items={['0', '1', '2', '3', '4+']}
          selected={n === '4+' ? 4 : Math.min(n ?? -1, 4)}
          change={(i) =>
            update({ newSpots: i === 4 ? (n === '4+' ? undefined : '4+') : i === n ? undefined : i })
          }
        />
        {(n === '4+' || Number(n) >= 4) && (
          <Exact initial={n} set={(newSpots) => update({ newSpots })} />
        )}
        {count > 0 && n !== '4+' && count > (n ?? -1) && (
          <button className="soft" onClick={() => update({ newSpots: count })}>
            Взять итог с карты · {count}
          </button>
        )}
      </div>
      <details open={(!quick && !!skin.evening) || undefined}>
        <summary>Отметка вечера{suggestion ? ' · ' + evenings[suggestion] : ''}</summary>
        <div className="stack compact">
          {suggestion && (
            <small>
              По отметкам · {evenings[suggestion]}. Можно подтвердить другой вариант вручную.
            </small>
          )}
          {skin.evening && skin.eveningSource !== 'marks' && (
            <small>
              Подтверждено вручную
              {skin.evening !== suggestion
                ? ' · по шагам ' + (suggestion ? evenings[suggestion] : 'нет отметок')
                : ''}
            </small>
          )}
          <Choices
            items={Object.values(evenings)}
            selected={Object.keys(evenings).indexOf(skin.evening ?? suggestion ?? '')}
            change={(i) => {
              const evening = (Object.keys(evenings) as (keyof typeof evenings)[])[i]
              update({
                evening: skin.evening === evening ? undefined : evening,
                eveningSource: skin.evening === evening ? undefined : 'manual',
              })
            }}
          />
          {skin.evening && (
            <button
              className="link"
              onClick={() => update({ evening: undefined, eveningSource: undefined })}
            >
              Использовать отметки ухода
            </button>
          )}
        </div>
      </details>
      <details>
        <summary>
          <MapPin size={20} />
          Карта лица · {count} новых
        </summary>
        <Face date={date} spots={spots} set={map} />
      </details>
      <details>
        <summary>
          <Camera size={20} />
          Фотографии
        </summary>
        <div className="stack">
          <Gallery date={date} add />
        </div>
      </details>
      <details>
        <summary>Заметка и самочувствие</summary>
        <div className="stack">
          <Note label="Заметка" value={skin.note} change={(note) => update({ note })} />
          <Choices
            items={['Был макияж', 'Без макияжа']}
            selected={skin.makeup === undefined ? -1 : skin.makeup ? 0 : 1}
            change={(i) => update({ makeup: skin.makeup === !i ? undefined : !i })}
          />
          {d.cycle && <Toggle label="Начало цикла" value={cycle} change={toggle} />}
        </div>
      </details>
      <div className="savebar">
        <button className="primary" onClick={save}>
          Сохранить запись
        </button>
        <button onClick={close}>Позже</button>
      </div>
    </Sheet>
  )
}
function Exact({ initial, set }: { initial: Skin['newSpots']; set: (n: Skin['newSpots']) => void }) {
  const [v, change] = useState(initial === '4+' ? '' : String(initial))
  return (
    <>
      <Field
        type="number"
        label="Точное число, если известно"
        min="4"
        max="9999"
        value={v}
        change={(x) => {
          change(x)
          set(/^\d+$/.test(x) && +x >= 4 && +x <= 9999 ? +x : '4+')
        }}
      />
      {v && initial === '4+' && <small>Укажи целое число от 4 до 9999. Пока сохранится «4+».</small>}
    </>
  )
}
const points = [
  [50, 14],
  [14, 29],
  [86, 29],
  [24, 56],
  [76, 56],
  [50, 50],
  [50, 86],
  [50, 69],
  [50, 32],
]
function Face({ spots, date, set }: { spots: Spot[]; date: string; set: (spots: Spot[]) => void }) {
  const [zone, select] = useState(0)
  const here = spots.filter((s) => s.zone === zone && events(s)[0][0] <= date)
  const ongoing = spots.filter((s) => {
    const last = events(s)
      .filter(([day]) => day <= date)
      .at(-1)
    return last && last[1] !== 'Исчезло'
  })
  function edit(s: Spot, stage?: (typeof stages)[number]) {
    const copy = structuredClone(s)
    if (stage) copy.events[date] = stage
    else delete copy.events[date]
    set(spots.flatMap((x) => (x.id !== s.id ? [x] : events(copy).length ? [copy] : [])))
  }
  function create(unknown: boolean) {
    set([...spots, { zone, id: crypto.randomUUID(), unknown, events: { [date]: stages[0] } }])
  }
  return (
    <div className="stack">
      {!!ongoing.length && (
        <div className="program-trial stack compact">
          <h3>Сейчас наблюдаю · {ongoing.length}</h3>
          {ongoing.map((s) => (
            <button
              className="soft"
              key={s.id}
              aria-pressed={zone === s.zone}
              onClick={() => select(s.zone)}
            >
              {zones[s.zone]} ·{' '}
              {
                events(s)
                  .filter(([day]) => day <= date)
                  .at(-1)?.[1]
              }{' '}
              · {s.unknown ? 'уже было' : display(events(s)[0][0])}
            </button>
          ))}
        </div>
      )}
      <small>
        Стороны указаны относительно тебя. Выбери зону, затем добавь элемент или обнови его стадию.
      </small>
      <div className="face">
        <svg viewBox="0 0 260 290" aria-hidden="true">
          <path
            d="M29 115C18 -24 242 -24 231 115C252 88 261 161 224 167C207 235 167 274 130 274C93 274 53 235 36 167C-1 161 8 88 29 115Z"
            fill="#ffedf0"
          />
          <path
            d="M48 89Q73 74 105 93M155 93Q187 74 212 89M52 108Q78 127 103 110M157 110Q182 127 208 108M116 162Q130 172 144 162M96 202Q130 215 164 202"
            fill="none"
          />
        </svg>
        {points.map(([x, y], i) => (
          <button
            aria-label={zones[i]}
            key={i}
            aria-pressed={i === zone}
            style={{ left: x + '%', top: y + '%' }}
            onClick={() => select(i)}
          >
            <span>{i + 1}</span>
          </button>
        ))}
      </div>
      <label>
        Зона
        <select value={zone} onChange={(e) => select(+e.target.value)}>
          {zones.map((z, i) => (
            <option value={i} key={z}>
              {i + 1}. {z}
            </option>
          ))}
        </select>
      </label>
      {here.map((s, i) => {
        const log = events(s).filter(([x]) => x <= date)
        return (
          <div className="stack compact" key={s.id}>
            <b>
              № {i + 1} · {s.unknown ? 'Уже был' : display(log[0][0])}
            </b>
            <small>{log.map(([day, stage]) => display(day) + ' · ' + stage).join(' → ')}</small>
            <Choices
              items={stages}
              selected={stages.indexOf(log.at(-1)![1])}
              change={(n) => edit(s, stages[n])}
            />
            {s.events[date] && (
              <button className="link" onClick={() => edit(s)}>
                Убрать отметку за день
              </button>
            )}
          </div>
        )
      })}
      <button className="soft" onClick={() => create(false)}>
        + Новое воспаление
      </button>
      <button onClick={() => create(true)}>+ Уже было раньше</button>
    </div>
  )
}
