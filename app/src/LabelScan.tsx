import { useEffect, useRef, useState } from 'react'
import { ScanText, X } from 'lucide-react'
import { Note } from './ui'
import type { Product } from './model'

export function LabelScan({
  allowName,
  apply,
}: {
  allowName: boolean
  apply: (patch: Partial<Product>) => void
}) {
  const [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [msg, tell] = useState('')
  const scan = useRef<AbortController | null>(null)
  useEffect(() => () => scan.current?.abort(), [])
  const cancel = () => {
    scan.current?.abort()
    setBusy(false)
    setText('')
    tell('')
  }
  async function recognize(file: File) {
    cancel()
    const controller = new AbortController()
    scan.current = controller
    setBusy(true)
    tell('Готовлю распознавание…')
    const timeout = setTimeout(() => {
      controller.abort()
      setBusy(false)
      tell('Снимок не удалось прочитать. Попробуй снять крупнее или введи текст вручную.')
    }, 75000)
    try {
      const { readLabel } = await import('./labelReader')
      const result = await readLabel(file, controller.signal, (n) => tell('Читаю этикетку · ' + n + '%'))
      if (controller.signal.aborted) return
      setText(result)
      tell(
        result
          ? 'Сверь текст с упаковкой и выбери, куда его вставить.'
          : 'Текст не виден. Попробуй снять этикетку поближе без бликов.',
      )
    } catch {
      if (!controller.signal.aborted)
        tell('Не получилось прочитать фото. Попробуй другой снимок или введи текст вручную.')
    } finally {
      clearTimeout(timeout)
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  function insert(field: 'name' | 'instruction' | 'inci') {
    apply({
      [field]:
        field === 'name' ? text.trim().replace(/\s+/g, ' ').slice(0, 500) : text.trim().slice(0, 5000),
    })
    cancel()
  }
  return (
    <div className="scan stack compact">
      {!busy && !text ? (
        <label className="file soft">
          <ScanText size={19} /> Считать этикетку
          <input
            type="file"
            accept="image/*"
            aria-label="Фото этикетки"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void recognize(file)
              e.target.value = ''
            }}
          />
        </label>
      ) : (
        <button className="link" onClick={cancel}>
          <X size={18} />
          {busy ? 'Остановить' : 'Закрыть распознавание'}
        </button>
      )}
      {msg && <small role="status">{msg}</small>}
      {text && (
        <>
          <Note label="Текст с этикетки" value={text} change={setText} />
          <div className="scan-choices">
            {allowName && (
              <button className="soft" onClick={() => insert('name')}>
                В название
              </button>
            )}
            <button className="soft" onClick={() => insert('inci')}>
              В состав
            </button>
            <button className="soft" onClick={() => insert('instruction')}>
              В инструкцию
            </button>
          </div>
        </>
      )}
    </div>
  )
}
