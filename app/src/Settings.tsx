import { useState, useEffect } from 'react'
import { Archive, Bell, CalendarHeart, Download, Heart, Settings2, Trash2 } from 'lucide-react'
import { expires, get, local, routine, setPlan } from './model'
import { Field, Row, Sheet, Toggle, useDiary } from './ui'
import { pack, unpack, wipe } from './storage'
import { Bottle } from './Bottle'
import { Plan } from './Catalog'
import { ProgramSheet } from './ProgramWizard'

function calendarFile(time: string) {
  const start = local().replaceAll('-', '') + 'T' + time.replace(':', '') + '00'
  const stamp = new Date().toISOString().replaceAll('-', '').replaceAll(':', '').split('.')[0] + 'Z'
  const content = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Diary//Reminder//RU',
    'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@local',
    'DTSTAMP:' + stamp,
    'DTSTART:' + start,
    'DURATION:PT5M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Время вечернего ухода',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Время вечернего ухода',
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }))
  link.download = 'reminder.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
export function Setup() {
  const { commit, settings } = useDiary()
  const [open, show] = useState(false)
  return (
    <section className="card stack compact setup">
      <h3>Твой дневник ухода</h3>
      <small>
        Записи остаются на устройстве. После очистки данных браузера их можно вернуть только из копии.
      </small>
      <button className="soft" onClick={() => show(true)}>
        <Heart />
        Настроить дневник
      </button>
      <div className="links">
        <button onClick={() => settings(true)}>Восстановить копию</button>
        <button
          onClick={() =>
            commit((d) => {
              d.started = true
            })
          }
        >
          Пропустить
        </button>
      </div>
      {open && <Welcome close={() => show(false)} />}
    </section>
  )
}
function Welcome({ close }: { close: () => void }) {
  const { d, commit, today } = useDiary(),
    [name, set] = useState(d.name),
    [time, remind] = useState(d.reminder),
    [ids, choose] = useState<string[]>([])
  return (
    <Sheet title="Твой дневник" close={close}>
      <Field label="Как к тебе обращаться?" placeholder="Можно без имени" value={name} change={set} />
      <p>
        Для начала можно оставить умывание и крем. Выбери только те средства, которые у тебя есть.
        Остальные доступны в косметичке.
      </p>
      {['P01', 'P05']
        .filter((id) => {
          const p = get(d, id)
          const expiry = expires(p)
          return (!expiry || expiry >= today) && !['Отложены', 'Закончились'].includes(p.status)
        })
        .map((id) => {
          const p = get(d, id)
          return (
            <div key={id} className="flex items-center">
              <Bottle p={p} />
              <Toggle
                label={p.name}
                value={ids.includes(id)}
                change={(v) => choose(v ? [...ids, id] : ids.filter((x) => x !== id))}
              />
            </div>
          )
        })}
      <Field
        label="Напомнить вечером, если дневник открыт"
        value={time}
        type="time"
        change={(x) => remind(x || undefined)}
      />
      <button
        className="primary"
        onClick={async () => {
          if (
            await commit((data) => {
              data.started = true
              data.name = name.trim()
              data.reminder = time
              for (const period of [0, 1] as const) {
                const r = routine(data, today, period)
                if (!r.state.version && ids.length)
                  setPlan(
                    data,
                    today,
                    period,
                    false,
                    r.state.plan.map((id) =>
                      id === 'wash' && ids.includes('P01')
                        ? 'P01'
                        : id === 'cream' && ids.includes('P05')
                          ? 'P05'
                          : id,
                    ),
                  )
              }
            })
          )
            close()
        }}
      >
        Готово
      </button>
    </Sheet>
  )
}
export function Settings({ close, backup = false }: { close: () => void; backup?: boolean }) {
  const { d, commit, today } = useDiary()
  const [panel, show] = useState(backup ? 'backup' : ''),
    [form, set] = useState({ name: d.name, evening: d.evening, reminder: d.reminder, pause: d.pause }),
    [msg, tell] = useState('')
  const update = (patch: Partial<typeof form>) => {
    set({ ...form, ...patch })
    tell('')
  }
  const back = () => show('')
  if (backup) return <Backup close={close} />
  return (
    <Sheet title="Настройки" close={close}>
      <Field label="Имя для приветствия" value={form.name} change={(name) => update({ name })} />
      <Field
        label="Вечер начинается в"
        type="time"
        value={form.evening}
        change={(evening) => update({ evening })}
      />
      <h3 className="flex items-center gap-2">
        <Bell size={20} />
        Напоминание
      </h3>
      <Field
        label="Время, по желанию"
        type="time"
        value={form.reminder}
        change={(x) => update({ reminder: x || undefined })}
      />
      <Toggle
        label="Приостановить напоминания"
        value={form.pause}
        change={(pause) => update({ pause })}
      />
      <small>
        Подсказка появляется в открытом дневнике. Фоновая доставка отключена. Для сигнала при закрытом
        приложении создай в «Напоминаниях» iPhone задачу «Время вечернего ухода» с ежедневным повтором
        {form.reminder ? ' в ' + form.reminder : ''}.
      </small>
      {form.reminder && !form.pause && (
        <>
          <button className="soft" onClick={() => calendarFile(form.reminder!)}>
            <Download size={19} />
            Напоминание для календаря
          </button>
          <small>
            Файл .ics с ежедневным сигналом. Импортируй его в календарь с поддержкой напоминаний. Пауза и
            сброс в дневнике не изменяют импортированные события.
          </small>
        </>
      )}
      <button
        className="primary"
        disabled={!form.evening}
        onClick={async () => {
          if (
            await commit((data) => Object.assign(data, form, { name: form.name.trim(), started: true }))
          )
            tell('Настройки сохранены')
        }}
      >
        Сохранить настройки
      </button>
      {msg && <small role="status">{msg}</small>}
      <Row click={() => show('plan')}>
        <Settings2 />
        План ухода
      </Row>
      <Row click={() => show('program')}>
        <Heart /> Умная программа ухода
      </Row>
      <h3 className="flex gap-2 items-center">
        <CalendarHeart />
        Цикл
      </h3>
      <Toggle
        label="Отмечать начало цикла"
        value={d.cycle}
        change={(v) =>
          commit((data) => {
            data.cycle = v
          })
        }
      />
      <small>
        Даты можно отметить в записи о коже. При отключении они останутся на устройстве до удаления.
      </small>
      <Toggle
        label="Предлагать фото раз в неделю"
        value={!!d.photoReminder}
        change={(v) =>
          commit((data) => {
            data.photoReminder = v
          })
        }
      />
      {!!d.cycles.length && (
        <button className="danger" onClick={() => show('cycle')}>
          Удалить даты и сводки · {d.cycles.length}
        </button>
      )}
      <Row click={() => show('backup')}>
        <Archive />
        Копия и восстановление
      </Row>
      <OfflineStatus />
      <small>
        На iPhone открой сайт в Safari и выбери «Поделиться» → «На экран Домой». Храни копию отдельно.
        Данные могут исчезнуть при очистке браузера или нехватке места.
      </small>
      <button className="danger" onClick={() => show('reset')}>
        <Trash2 />
        Удалить все данные
      </button>
      {panel === 'plan' && <Plan date={today} initial={0} close={back} />}
      {panel === 'program' && <ProgramSheet date={today} close={back} />}
      {panel === 'backup' && <Backup close={back} />}
      {panel === 'cycle' && (
        <Sheet title="Удалить все даты цикла?" close={back}>
          <p>Сводки тоже исчезнут. Остальные записи останутся.</p>
          <button
            className="danger"
            onClick={async () => {
              if (
                await commit((data) => {
                  data.cycles = []
                  data.cycle = false
                })
              )
                back()
            }}
          >
            Да, удалить даты
          </button>
        </Sheet>
      )}
      {panel === 'reset' && (
        <Sheet title="Удалить дневник?" close={back}>
          <p>
            Все записи, настройки и фото на этом устройстве будут удалены. Системные напоминания,
            выгруженные копии и галерея останутся.
          </p>
          <button
            className="danger"
            onClick={async () => {
              try {
                await wipe()
                location.reload()
              } catch {
                tell('Сброс не завершён. Закрой другие окна дневника и перезапусти приложение.')
                back()
              }
            }}
          >
            Подтверждаю полный сброс
          </button>
        </Sheet>
      )}
    </Sheet>
  )
}
function OfflineStatus() {
  const [ready, set] = useState(false)
  useEffect(() => {
    navigator.serviceWorker?.ready.then(() => set(true)).catch(() => set(false))
  }, [])
  return (
    <small role="status">
      {ready
        ? 'Дневник готов к работе без сети.'
        : 'Офлайн-режим пока не подтверждён. Для первой загрузки оставь подключение включённым.'}
    </small>
  )
}
function Backup({ close }: { close: () => void }) {
  const { d, commit } = useDiary()
  const [photos, images] = useState(false),
    [cycle, dates] = useState(false),
    [pass, password] = useState(''),
    [again, repeat] = useState(''),
    [file, choose] = useState<File>(),
    [busy, wait] = useState(false),
    [msg, info] = useState(''),
    [copy, preview] = useState<Awaited<ReturnType<typeof unpack>>>()
  async function run(load: boolean) {
    wait(true)
    info('')
    try {
      if (load) preview(undefined)
      if (load && file) preview(await unpack(await file.text(), pass))
      else {
        const blob = new Blob([await pack(d, pass, photos, cycle)], { type: 'application/octet-stream' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = 'diary-' + local() + '.diary'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 60000)
        info('Копия подготовлена. Проверь файл в загрузках.')
      }
    } catch (e) {
      info(
        load
          ? e instanceof Error && e.message === 'space'
            ? 'Недостаточно места.'
            : 'Не удалось проверить файл. Проверь пароль, версию и целостность копии.'
          : 'Не удалось собрать копию. Проверь место на устройстве.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <Sheet title="Резервная копия" close={close}>
      <p>
        Копия включает настройки, косметичку, планы, записи, заметки и карту. Фото и даты цикла
        добавляются отдельно.
      </p>
      <Toggle label={'Включить фото · ' + d.photos.length} value={photos} change={images} />
      <Toggle label={'Включить цикл · ' + d.cycles.length} value={cycle} change={dates} />
      <Field
        label="Пароль для файла"
        type="password"
        value={pass}
        change={(v) => {
          password(v)
          preview(undefined)
        }}
      />
      <small>
        Для новой копии выбери длинный уникальный пароль от 12 символов. Без него восстановление
        невозможно.
      </small>
      <Field label="Повтори пароль для новой копии" type="password" value={again} change={repeat} />
      {again && again !== pass && <small role="status">Пароли не совпадают</small>}
      <button
        disabled={busy || pass.length < 12 || pass !== again}
        className="primary"
        onClick={() => run(false)}
      >
        <Download />
        Скачать копию
      </button>
      <h3>Восстановление</h3>
      <small>
        Введи пароль файла в первом поле и выбери копию. Сначала можно скачать текущий дневник выше.
      </small>
      <input
        aria-label="Выбрать резервную копию"
        type="file"
        onChange={(e) => {
          choose(e.target.files?.[0])
          preview(undefined)
          info('')
        }}
      />
      <button className="soft" disabled={busy || !file || !pass} onClick={() => run(true)}>
        Проверить копию
      </button>
      {(msg || busy) && (
        <p role="status" className="hint">
          {busy ? 'Подожди немного…' : msg}
        </p>
      )}
      {copy && (
        <>
          <b>Копия от {new Date(copy.date).toLocaleString('ru-RU')}</b>
          <p>
            Дней с записями · {Object.keys(copy.diary.days).length}. Фото · {copy.diary.photos.length}.
            Дат цикла · {copy.diary.cycles.length}.
          </p>
          <p>Все текущие данные заменятся содержимым файла, включая фотографии и цикл.</p>
          <button
            className="danger"
            disabled={busy}
            onClick={async () => {
              wait(true)
              if (
                await commit((data) => Object.assign(data, { reminder: undefined }, copy.diary), {
                  replace: true,
                  put: copy.put,
                })
              )
                location.reload()
              else wait(false)
            }}
          >
            Заменить дневник из копии
          </button>
        </>
      )}
    </Sheet>
  )
}
