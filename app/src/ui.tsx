import { createContext, useContext, useEffect, useId, useRef, type ReactNode } from 'react'
import { X, ChevronRight, Sun, Moon } from 'lucide-react'
import { names, type Period, type Diary } from './model'
import type { MediaChange } from './storage'
export type Commit = (fn: (d: Diary) => void, media?: MediaChange) => Promise<boolean>
export const Context = createContext<{
  d: Diary
  commit: Commit
  today: string
  error: string
  settings: (backup?: boolean) => void
  openDay: (date: string) => void
}>(null!)
export const useDiary = () => useContext(Context)
export function Sheet({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const exit = useRef<Animation | null>(null)
  const { error } = useDiary()
  useEffect(() => {
    const el = ref.current!
    const previous = document.activeElement
    el.showModal()
    return () => {
      exit.current?.cancel()
      el.close()
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true })
    }
  }, [])
  function dismiss() {
    const el = ref.current
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close()
      return
    }
    if (exit.current) return
    const style = getComputedStyle(el)
    el.dataset.closing = 'true'
    exit.current = el.animate(
      [
        { transform: style.transform, opacity: style.opacity },
        { transform: 'translateY(36px)', opacity: 0 },
      ],
      { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' },
    )
    exit.current.finished.then(close, () => {})
  }
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss()
      }}
    >
      <div className="sheet">
        <header className="flex items-center justify-between">
          <h2>{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={dismiss}>
            <X />
          </button>
        </header>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <div className="stack">{children}</div>
      </div>
    </dialog>
  )
}
export function Switch({
  labels,
  index,
  change,
}: {
  labels: readonly string[]
  index: number
  change: (n: number) => void
}) {
  return (
    <div className="switch">
      <span
        className="runner"
        aria-hidden="true"
        style={{ width: 100 / labels.length + '%', transform: 'translateX(' + index * 100 + '%)' }}
      >
        <i />
      </span>
      {labels.map((v, i) => (
        <button aria-pressed={i === index} key={v} onClick={() => change(i)}>
          {labels === names && (i ? <Moon size={19} /> : <Sun size={20} />)}
          {v}
        </button>
      ))}
    </div>
  )
}
export function PeriodSwitch({ period, set }: { period: Period; set: (p: Period) => void }) {
  return <Switch labels={names} index={period} change={(i) => set(i as Period)} />
}
export function Row({
  children,
  click,
  icon = <ChevronRight size={20} />,
}: {
  children: ReactNode
  click: () => void
  icon?: ReactNode
}) {
  return (
    <button className="row" onClick={click}>
      <span className="flex gap-3 items-center">{children}</span>
      {icon}
    </button>
  )
}
export function Toggle({
  label,
  value,
  change,
}: {
  label: string
  value: boolean
  change: (b: boolean) => void
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  )
}
export function Choices({
  items,
  selected,
  change,
}: {
  items: readonly string[]
  selected: number[] | number | undefined
  change: (i: number) => void
}) {
  return (
    <div className="chips">
      {items.map((s, i) => (
        <button
          key={s}
          aria-pressed={Array.isArray(selected) ? selected.includes(i) : selected === i}
          onClick={() => change(i)}
        >
          {s}
        </button>
      ))}
    </div>
  )
}
export function Field({
  label,
  value,
  change,
  type = 'text',
  max,
  min,
  placeholder,
}: {
  label: string
  value?: string | number
  change: (v: string) => void
  type?: string
  max?: string
  min?: string
  placeholder?: string
}) {
  const id = useId()
  return (
    <label htmlFor={id}>
      {label}
      <input
        id={id}
        type={type}
        value={value ?? ''}
        onChange={(e) => change(e.target.value)}
        min={min}
        max={max}
        placeholder={placeholder}
        autoComplete={type === 'password' ? 'new-password' : 'off'}
        maxLength={500}
      />
    </label>
  )
}
export function Note({
  label,
  value,
  change,
}: {
  label: string
  value?: string
  change: (s: string) => void
}) {
  return (
    <label>
      {label}
      <textarea maxLength={5000} rows={3} value={value ?? ''} onChange={(e) => change(e.target.value)} />
    </label>
  )
}
