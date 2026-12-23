import { useEffect, useState } from 'react'
import { Camera, Images, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { angles, display, type Photo } from './model'
import { picture, processPhoto } from './storage'
import { Sheet, Switch, useDiary } from './ui'
function Frame({ photo, full = false, zoom = 1 }: { photo: Photo; full?: boolean; zoom?: number }) {
  const [url, set] = useState('')
  useEffect(() => {
    let active = true,
      src = ''
    picture(photo.id)
      .then((file) => {
        if (active) {
          src = URL.createObjectURL(full ? file.full : file.thumb)
          set(src)
        }
      })
      .catch(() => set(''))
    return () => {
      active = false
      URL.revokeObjectURL(src)
    }
  }, [photo.id, full])
  return url ? (
    <img
      src={url}
      alt={angles[photo.angle] + ' · ' + display(photo.date)}
      style={{ transform: 'scale(' + zoom + ')' }}
    />
  ) : (
    <small>Загрузка…</small>
  )
}
export function Gallery({ date, add = false }: { date: string; add?: boolean }) {
  const { d, commit } = useDiary(),
    [view, show] = useState<Photo>(),
    [angle, set] = useState(0),
    [msg, info] = useState('')
  const photos = d.photos.filter((p) => p.date === date)
  async function upload(file?: File) {
    if (!file) return
    info('Подготовка снимка…')
    try {
      const photo = { date, angle, id: crypto.randomUUID() },
        image = await processPhoto(file)
      if (await commit((data) => data.photos.push(photo), { put: new Map([[photo.id, image]]) }))
        info('Фото сохранено')
      else info('Не удалось сохранить снимок.')
    } catch {
      info('Не удалось открыть фото. Попробуй JPEG или PNG из галереи.')
    }
  }
  return (
    <>
      {photos.length > 0 && (
        <div className="thumbs">
          {photos.map((p) => (
            <button key={p.id} onClick={() => show(p)}>
              <Frame photo={p} />
              <small>{angles[p.angle]}</small>
            </button>
          ))}
        </div>
      )}
      {add && (
        <>
          <small>
            Снимай с одного расстояния, при одинаковом свете и без фильтров. Снимки сохраняются сразу,
            без геометок.
          </small>
          <label>
            Ракурс
            <select value={angle} onChange={(e) => set(+e.target.value)}>
              {angles.map((a, i) => (
                <option key={a} value={i}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            {['Сделать фото', 'Из галереи'].map((l, i) => (
              <label className="file" key={l}>
                {i ? <Images /> : <Camera />}
                {l}
                <input
                  aria-label={l}
                  type="file"
                  accept="image/*"
                  capture={i ? undefined : 'user'}
                  disabled={msg.includes('…')}
                  onChange={(e) => {
                    upload(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            ))}
          </div>
          {msg && <small role="status">{msg}</small>}
        </>
      )}
      {view && <Inspect photo={view} close={() => show(undefined)} />}
    </>
  )
}
function Inspect({ photo, close }: { photo: Photo; close: () => void }) {
  const { commit } = useDiary()
  const [ask, confirm] = useState(false),
    [zoom, set] = useState(1)
  return (
    <Sheet title={display(photo.date) + ' · ' + angles[photo.angle]} close={close}>
      <div className="inspect">
        <div style={{ width: zoom * 100 + '%' }}>
          <Frame full photo={photo} />
        </div>
      </div>
      <Zoom zoom={zoom} set={set} />
      {ask ? (
        <>
          <p>Удалить кадр и миниатюру из дневника?</p>
          <button
            className="danger"
            onClick={async () => {
              if (
                await commit(
                  (data) => {
                    data.photos = data.photos.filter((p) => p.id !== photo.id)
                  },
                  { remove: [photo.id] },
                )
              )
                close()
            }}
          >
            Подтвердить удаление
          </button>
        </>
      ) : (
        <button onClick={() => confirm(true)}>
          <Trash2 />
          Удалить фото
        </button>
      )}
    </Sheet>
  )
}
function Zoom({ zoom, set }: { zoom: number; set: (n: number) => void }) {
  return (
    <div className="flex justify-center gap-2 items-center">
      <button aria-label="Уменьшить" disabled={zoom <= 1} onClick={() => set(zoom - 0.5)}>
        <ZoomOut />
      </button>
      {zoom}×
      <button aria-label="Увеличить" disabled={zoom >= 4} onClick={() => set(zoom + 0.5)}>
        <ZoomIn />
      </button>
    </div>
  )
}
export function Compare({ start, end }: { start: string; end: string }) {
  const { d } = useDiary(),
    [angle, set] = useState<number>(),
    [view, show] = useState<Photo>()
  const range = d.photos
    .filter((p) => p.date >= start && p.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date))
  const choices = angles
    .map((a, i) => ({ a, i, n: new Set(range.filter((p) => p.angle === i).map((p) => p.date)).size }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
  const current = choices.find((x) => x.i === angle) ?? choices[0]
  const photos = range.filter((p) => p.angle === current?.i)
  return (
    <details className="card photo-comparison">
      <summary>Сравнить фотографии</summary>
      <div className="stack">
        <small>Снимков в дневнике · {range.length}</small>
        {current && (
          <label>
            Ракурс
            <select value={current.i} onChange={(e) => set(+e.target.value)}>
              {choices.map((x) => (
                <option key={x.i} value={x.i}>
                  {x.a}
                </option>
              ))}
            </select>
          </label>
        )}
        {current?.n >= 2 ? (
          <Pair key={photos.map((p) => p.id).join()} photos={photos} show={show} />
        ) : (
          <>
            <p>Для сравнения добавь в запись снимки одного ракурса за две разные даты.</p>
            <div className="thumbs">
              {photos.map((p) => (
                <button key={p.id} onClick={() => show(p)}>
                  <Frame photo={p} />
                </button>
              ))}
            </div>
          </>
        )}
        {view && <Inspect photo={view} close={() => show(undefined)} />}
      </div>
    </details>
  )
}
function Pair({ photos, show }: { photos: Photo[]; show: (p: Photo) => void }) {
  const [pair, set] = useState([photos[0], photos.at(-1)!]),
    [slide, mode] = useState(0),
    [pos, move] = useState(50),
    [zoom, scale] = useState(1)
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {pair.map((p, i) => (
          <select
            key={i}
            aria-label={'Дата фото ' + (i + 1)}
            value={p.id}
            onChange={(e) =>
              set(pair.map((q, j) => (i === j ? photos.find((f) => f.id === e.target.value)! : q)))
            }
          >
            {photos.map((f, k) => (
              <option key={f.id} value={f.id}>
                {display(f.date, { dateStyle: 'short' })} · {k + 1}
              </option>
            ))}
          </select>
        ))}
      </div>
      {pair[0].date === pair[1].date ? (
        <small>Выбери разные даты.</small>
      ) : (
        <>
          <Switch labels={['Рядом', 'Ползунок']} index={slide} change={mode} />
          <div className={slide ? 'compare slide' : 'compare'}>
            {pair.map((p, i) => (
              <button
                key={i}
                onClick={() => show(p)}
                style={slide && i ? { clipPath: 'inset(0 0 0 ' + pos + '%)' } : {}}
              >
                <Frame full photo={p} zoom={zoom} />
              </button>
            ))}
            {slide === 1 && <i style={{ left: pos + '%' }} />}
          </div>
          {!!slide && (
            <div className="flex items-center">
              <button aria-label="Левее" onClick={() => move(Math.max(0, pos - 10))}>
                −
              </button>
              <input
                type="range"
                aria-label="Граница сравнения"
                value={pos}
                onChange={(e) => move(+e.target.value)}
              />
              <button aria-label="Правее" onClick={() => move(Math.min(100, pos + 10))}>
                +
              </button>
            </div>
          )}
          <small>
            {angles[pair[0].angle]} ·{' '}
            {pair.map((p) => display(p.date, { dateStyle: 'medium' })).join(' и ')}. Оцени изменения
            сама.
          </small>
          <Zoom zoom={zoom} set={scale} />
        </>
      )}
    </>
  )
}
