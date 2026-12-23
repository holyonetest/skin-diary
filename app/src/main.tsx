import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  House,
  CalendarDays,
  ShoppingBag,
  Settings as Gear,
  Bell,
  ArrowRight,
  Heart,
  Archive,
} from 'lucide-react'
import { clock, currentProgram, display, local, routine, type Diary, type Period } from './model'
import { read, save } from './storage'
import { Context, PeriodSwitch, useDiary, type Commit } from './ui'
import { Settings } from './Settings'
import { CollectionSetup, SimpleCatalog } from './Vanity'
import { SimpleToday } from './SimpleCare'
import { DailyPeony } from './Peony'
import { SimpleSchedule } from './Schedule'
import { adaptiveEnd, migrateAdaptive, syncAdaptive } from './adaptive'
import './styles.css'
import './bloom.css'
import './simple.css'
import './vanity.css'
import './peony.css'

const tabs = ['Сегодня', 'Расписание', 'Косметичка']
const icons = [House, CalendarDays, ShoppingBag]
const coverKey = 'diary-cover-v3:' + import.meta.env.BASE_URL

function firstVisit() {
  try {
    return localStorage.getItem(coverKey) !== 'seen'
  } catch {
    return true
  }
}

function Cover({ enter }: { enter: (tab: number) => void }) {
  const { d, today, settings, error } = useDiary()
  const [setup, setSetup] = useState(false)
  const returning = !!currentProgram(d, today)
  return (
    <main className="cover">
      <div className="cover-photo">
        <img
          src={import.meta.env.BASE_URL + 'cover.webp'}
          alt=""
          width="1122"
          height="1402"
          fetchPriority="high"
        />
      </div>
      <div className="cover-copy">
        <h1>
          Привет, <em>{d.name || 'Катя'}!</em>
        </h1>
        <p>
          {returning
            ? 'Твой уход уже расписан. Посмотрим, что на сегодня?'
            : 'Выбери свои средства, и я составлю для тебя уход на каждое утро и вечер.'}
        </p>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <button className="primary" onClick={() => (returning ? enter(0) : setSetup(true))}>
          {returning ? 'Открыть уход' : 'Составить уход'} <ArrowRight size={20} />
        </button>
        <div className="cover-links">
          <button onClick={() => enter(2)}>
            <ShoppingBag size={18} /> Косметичка
          </button>
          {returning ? (
            <button onClick={() => enter(1)}>
              <CalendarDays size={18} /> Расписание
            </button>
          ) : (
            <button onClick={() => settings(true)}>
              <Archive size={18} /> Из копии
            </button>
          )}
        </div>
      </div>
      {setup && <CollectionSetup close={() => setSetup(false)} complete={() => enter(0)} />}
    </main>
  )
}

function App() {
  const [d, set] = useState<Diary>(),
    [error, fail] = useState(''),
    [now, tick] = useState(new Date()),
    [tab, go] = useState(0),
    [cover, showCover] = useState(firstVisit),
    [calendar, selectDate] = useState<{ date: string; period: Period }>(),
    [manual, switchTo] = useState<Period>(),
    [panel, show] = useState(''),
    [hidden, dismiss] = useState(''),
    [offline, notice] = useState(false)
  const pending = useRef(0),
    writes = useRef(Promise.resolve()),
    current = useRef<Diary>(undefined)
  useEffect(() => {
    let updateWaiting = false
    const sw = navigator.serviceWorker
    const hadController = !!sw?.controller
    const refreshIfSafe = () => {
      if (
        updateWaiting &&
        current.current &&
        !pending.current &&
        !document.querySelector('dialog[open], [aria-busy="true"], input:focus, textarea:focus')
      )
        location.reload()
    }
    const updated = () => {
      if (hadController) {
        updateWaiting = true
        refreshIfSafe()
      }
    }
    read()
      .then(async (data) => {
        const date = local()
        const changed = migrateAdaptive(data, date)
        const program = currentProgram(data, date)
        if (
          changed ||
          (program?.mode === 'adaptive' &&
            (program.strategy !== 'balanced' || program.end !== adaptiveEnd(data, date)))
        ) {
          syncAdaptive(data, date)
          await save(data)
        }
        current.current = data
        set(data)
        refreshIfSafe()
      })
      .catch(() =>
        fail('Не удалось открыть хранилище. Проверь свободное место и доступ к данным сайтов.'),
      )
    const update = () => {
      if (!document.querySelector('dialog[open]')) tick(new Date())
      refreshIfSafe()
    }
    const timer = setInterval(update, 15000)
    document.addEventListener('visibilitychange', update)
    if (import.meta.env.PROD) {
      if ('serviceWorker' in navigator)
        navigator.serviceWorker
          .register(import.meta.env.BASE_URL + 'sw.js')
          .then(() => navigator.serviceWorker.ready)
          .catch(() => notice(true))
      else notice(true)
      sw?.addEventListener('controllerchange', updated)
    }
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      sw?.removeEventListener('controllerchange', updated)
    }
  }, [])

  const today = local(now),
    auto: Period = clock(now) >= (d?.evening ?? '18:00') ? 1 : 0,
    period = manual ?? auto
  useEffect(() => switchTo(undefined), [today, auto])

  const commit: Commit = (fn, media) => {
    // Каждое касание применяется к последней успешно записанной версии.
    pending.current++
    const write = writes.current.then(async () => {
      try {
        if (!current.current) return false
        const next = structuredClone(current.current)
        fn(next)
        migrateAdaptive(next, today)
        syncAdaptive(next, today)
        await save(next, media)
        current.current = next
        set(next)
        fail('')
        return true
      } catch (e) {
        fail(
          e instanceof Error && e.message === 'stale'
            ? 'Дневник изменён в другом окне. Обнови страницу.'
            : 'Не удалось сохранить. Проверь введённые значения и свободное место. Предыдущие данные сохранены.',
        )
        return false
      } finally {
        pending.current--
      }
    })
    writes.current = write.then(() => {})
    return write
  }
  const loaded = !!d
  useEffect(() => {
    if (
      loaded &&
      currentProgram(current.current!, today)?.mode === 'adaptive' &&
      currentProgram(current.current!, today)?.end !== adaptiveEnd(current.current!, today)
    )
      void commit(() => {})
  }, [today, loaded])
  useEffect(() => {
    const nav = document.querySelector('nav')
    if (!nav) return
    const size = new ResizeObserver(() =>
      document.documentElement.style.setProperty('--nav-height', nav.offsetHeight + 'px'),
    )
    size.observe(nav, { box: 'border-box' })
    return () => size.disconnect()
  }, [loaded, cover])
  useEffect(() => {
    const meta = document.querySelector('meta[name=theme-color]')
    meta?.setAttribute('content', cover ? '#edc2c7' : tab ? '#fff7f7' : period ? '#32152c' : '#fcdde0')
  }, [cover, tab, period])
  if (!d)
    return (
      <main className="loading">
        <img src={import.meta.env.BASE_URL + 'katya.png'} width="74" height="74" alt="" />
        <p role="status">{error || 'Открываем дневник…'}</p>
        {error && (
          <button className="soft" onClick={() => location.reload()}>
            Повторить
          </button>
        )}
      </main>
    )
  const settings = (backup = false) => show(backup ? 'backup' : 'settings')
  const reminder =
    tab !== 0 &&
    !!currentProgram(d, today) &&
    clock(now) >= (auto ? d.evening : (d.morning ?? '08:00')) &&
    !d.pause &&
    hidden !== today + auto &&
    !routine(d, today, auto).finished &&
    routine(d, today, auto).shown.length > 0
  function navigate(target: number) {
    if (cover) {
      showCover(false)
      try {
        localStorage.setItem(coverKey, 'seen')
      } catch {
        /* Сеанс доступен и без localStorage. */
      }
    }
    selectDate(undefined)
    show('')
    go(target)
    window.scrollTo(0, 0)
  }
  const openDay = (date: string, period: Period = 0) => {
    navigate(1)
    selectDate({ date, period })
  }
  const gear = (
    <button className="gear" aria-label="Настройки" onClick={() => settings()}>
      <Gear size={21} />
    </button>
  )
  return (
    <Context.Provider
      value={{ d, commit, today, settings, error, openDay, openCatalog: () => navigate(2) }}
    >
      {cover ? (
        <Cover enter={navigate} />
      ) : (
        <>
          <main key={tab} className={'page page-' + tab + (!tab && period ? ' dusk' : '')}>
            {tab === 0 ? (
              <header className="greeting">
                <div className="sky" aria-hidden="true">
                  <img
                    src={import.meta.env.BASE_URL + 'peony-morning.webp'}
                    width="1402"
                    height="559"
                    alt=""
                  />
                  <img
                    src={import.meta.env.BASE_URL + 'peony-evening.webp'}
                    width="1402"
                    height="559"
                    alt=""
                  />
                </div>
                <div className="headline">
                  <button className="date-link" onClick={() => openDay(today, period)}>
                    <CalendarDays size={16} />{' '}
                    {display(today, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </button>
                  {gear}
                </div>
                <h1>
                  {period ? 'Добрый вечер,' : 'Доброе утро,'}
                  <br />
                  <em>
                    {d.name || 'Катя'}
                    <Heart size={20} aria-hidden="true" />
                  </em>
                </h1>
                <DailyPeony key={today} />
                <PeriodSwitch period={period} set={switchTo} />
              </header>
            ) : (
              <header className="headline section-heading">
                <h1>{tabs[tab]}</h1>
                {gear}
              </header>
            )}
            {error && (
              <p role="alert" className="problem">
                {error}
              </p>
            )}
            {offline && (
              <small>Пока нет доступа без сети. Проверь подключение и перезагрузи дневник.</small>
            )}
            {tab === 0 ? (
              <SimpleToday key={today + period} period={period} changePeriod={switchTo} />
            ) : tab === 1 ? (
              <SimpleSchedule
                key={calendar ? calendar.date + calendar.period : today}
                initialDate={calendar?.date}
                initialPeriod={calendar?.period ?? auto}
              />
            ) : (
              <SimpleCatalog />
            )}
          </main>
          <nav aria-label="Вкладки">
            <div className="tab-bar">
              <span
                className="nav-runner"
                aria-hidden="true"
                style={{ transform: 'translateX(' + tab * 100 + '%)' }}
              >
                <i />
              </span>
              {tabs.map((name, i) => {
                const Icon = icons[i]
                return (
                  <button
                    key={i}
                    aria-current={tab === i ? 'page' : undefined}
                    onClick={() => navigate(i)}
                  >
                    <span className="nav-icon">
                      <Icon size={22} />
                      {i === 0 && reminder && (
                        <Bell size={13} className="reminder-dot" aria-hidden="true" />
                      )}
                    </span>
                    {name}
                  </button>
                )
              })}
            </div>
            {reminder && (
              <button
                className="reminder"
                onClick={() => {
                  dismiss(today + auto)
                  navigate(0)
                  switchTo(auto)
                }}
              >
                <Bell size={16} />
                {auto ? 'Время вечернего ухода' : 'Время утреннего ухода'}
              </button>
            )}
          </nav>
        </>
      )}
      {panel && (
        <Settings
          close={() => show('')}
          backup={panel === 'backup'}
          welcome={() => {
            show('')
            showCover(true)
            window.scrollTo(0, 0)
          }}
        />
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
