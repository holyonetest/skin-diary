import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { House, CalendarDays, ShoppingBag, Settings as Gear, Bell, Flower2 } from 'lucide-react'
import { clock, currentProgram, display, local, routine, type Diary, type Period } from './model'
import { read, save } from './storage'
import { Context, PeriodSwitch, type Commit } from './ui'
import { Settings } from './Settings'
import { SimpleCatalog, SimpleSchedule, SimpleToday } from './SimpleCare'
import { adaptiveEnd, migrateAdaptive, syncAdaptive } from './adaptive'
import './styles.css'
import './bloom.css'
import './simple.css'
const tabs = ['Сегодня', 'Расписание', 'Косметичка']
const icons = [House, CalendarDays, ShoppingBag]
function App() {
  const [d, set] = useState<Diary>(),
    [error, fail] = useState(''),
    [now, tick] = useState(new Date()),
    [tab, go] = useState(0),
    [calendarDate, selectDate] = useState<string>(),
    [manual, switchTo] = useState<Period>(),
    [panel, show] = useState(''),
    [hidden, dismiss] = useState(''),
    [offline, notice] = useState(false)
  const pending = useRef(false),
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
        !document.querySelector('dialog[open], [aria-busy="true"]')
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
        if (
          changed ||
          (currentProgram(data, date)?.mode === 'adaptive' &&
            (currentProgram(data, date)?.strategy !== 'conditional' ||
              currentProgram(data, date)?.end !== adaptiveEnd(data, date)))
        ) {
          syncAdaptive(data, date)
          await save(data)
        }
        current.current = data
        set(data)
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
  const commit: Commit = async (fn, media) => {
    if (!current.current) return false
    if (pending.current) {
      fail('Ещё сохраняем предыдущую запись. Повтори действие через секунду.')
      return false
    }
    pending.current = true
    try {
      const next = structuredClone(current.current)
      fn(next)
      migrateAdaptive(next, today)
      syncAdaptive(next, today)
      fail('')
      await save(next, media)
      set(next)
      current.current = next
      return true
    } catch (e) {
      fail(
        e instanceof Error && e.message === 'stale'
          ? 'Дневник изменён в другом окне. Обнови страницу.'
          : 'Не удалось сохранить. Проверь введённые значения и свободное место. Предыдущие данные сохранены.',
      )
      return false
    } finally {
      pending.current = false
    }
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
    size.observe(nav)
    return () => size.disconnect()
  }, [loaded])
  if (!d)
    return (
      <main>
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
  const openDay = (date: string) => {
    selectDate(date)
    show('')
    go(1)
    window.scrollTo(0, 0)
  }
  return (
    <Context.Provider value={{ d, commit, today, settings, error, openDay }}>
      <main key={tab} className={'stack simple-page page-' + tab + ' ' + (!tab && period ? 'dusk' : '')}>
        <header className="simple-header">
          <div className="flex items-center justify-between">
            <div className="signature">
              <Flower2 size={20} aria-hidden="true" />
              <span>Дневник ухода</span>
            </div>
            <button className="gear" aria-label="Настройки" onClick={() => settings()}>
              <Gear />
            </button>
          </div>
          <div className="simple-title">
            <h1>
              {tab ? (
                tabs[tab]
              ) : (
                <>
                  {period ? 'Добрый вечер' : 'Доброе утро'}
                  {d.name ? ', ' + d.name : ''}!
                </>
              )}
            </h1>
            {!tab && <small>{display(today, { weekday: 'long', day: 'numeric', month: 'long' })}</small>}
          </div>
        </header>
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        {offline && <small>Офлайн-режим недоступен. Проверь подключение и перезагрузи дневник.</small>}
        {reminder && (
          <button
            className="soft"
            onClick={() => {
              dismiss(today + auto)
              go(0)
              switchTo(auto)
            }}
          >
            <Bell size={19} />
            {auto ? 'Время вечернего ухода' : 'Время утреннего ухода'}
          </button>
        )}
        {tab === 0 ? (
          <div className="stack compact">
            <PeriodSwitch period={period} set={switchTo} />
            <SimpleToday key={today + period} period={period} />
          </div>
        ) : tab === 1 ? (
          <SimpleSchedule key={calendarDate ?? 'today'} initialDate={calendarDate} />
        ) : (
          <SimpleCatalog />
        )}
      </main>
      <nav aria-label="Вкладки" className="simple-nav">
        <div>
          <span
            className="nav-runner"
            aria-hidden="true"
            style={{ transform: `translateX(${tab * 100}%)` }}
          >
            <i />
          </span>
          {tabs.map((name, i) => {
            const Icon = icons[i]
            return (
              <button
                key={i}
                aria-current={tab === i ? 'page' : undefined}
                onClick={() => {
                  if (i === 1) selectDate(undefined)
                  go(i)
                  window.scrollTo(0, 0)
                }}
              >
                <span className="nav-icon">
                  <Icon size={23} />
                </span>
                {name}
              </button>
            )
          })}
        </div>
      </nav>
      {panel && <Settings close={() => show('')} backup={panel === 'backup'} />}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
