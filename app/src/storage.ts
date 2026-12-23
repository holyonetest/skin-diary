import { openDB, deleteDB } from 'idb'
import { CompactEncrypt, compactDecrypt, base64url } from 'jose'
import { z } from 'zod'
import { initial, original, placeholder, schema, events, gap, type Diary } from './model.ts'

const dbName =
  typeof location !== 'undefined' && location.pathname.startsWith('/skin-diary/')
    ? 'skin-diary-pages'
    : 'skin-diary'
const connect = () =>
  openDB(dbName, 1, {
    upgrade(db) {
      db.createObjectStore('journal')
      db.createObjectStore('media')
    },
    blocking() {
      location.reload()
    },
  })
let connection: ReturnType<typeof connect>
const db = () => (connection ??= connect())
let revision: string | undefined
export type Picture = { full: Blob; thumb: Blob }
export type MediaChange = { put?: Map<string, Picture>; remove?: string[]; replace?: boolean }
export async function read(): Promise<Diary> {
  const data = await (await db()).get('journal', 'data')
  revision = data?.revision
  if (!data) {
    const d = initial()
    try {
      await save(d)
      return d
    } catch (error) {
      if (error instanceof Error && error.message === 'stale') return read()
      throw error
    }
  }
  return schema.parse(data.value)
}
export async function save(d: Diary, media: MediaChange = {}) {
  const value = schema.parse(d)
  // WebKit в приватных окнах может отклонять Blob в IndexedDB.
  const buffers = await Promise.all(
    Array.from(media.put ?? [], async ([id, p]) => ({
      id,
      full: await p.full.arrayBuffer(),
      thumb: await p.thumb.arrayBuffer(),
    })),
  )
  const tx = (await db()).transaction(['journal', 'media'], 'readwrite')
  const journal = tx.objectStore('journal'),
    files = tx.objectStore('media')
  const next = crypto.randomUUID()
  const writes: Promise<unknown>[] = []
  try {
    const previous = await journal.get('data')
    if (previous?.revision !== revision) {
      await tx.done
      throw Error('stale')
    }
    if (media.replace) writes.push(files.clear())
    for (const id of media.remove ?? []) writes.push(files.delete(id))
    for (const p of buffers) writes.push(files.put(p, p.id))
    writes.push(journal.put({ value, revision: next }, 'data'))
    await Promise.all([...writes, tx.done])
    revision = next
  } catch (error) {
    // Синхронный отказ одного запроса тоже должен отменить всю замену.
    try {
      tx.abort()
    } catch {
      /* Транзакция уже завершилась. */
    }
    await Promise.allSettled([...writes, tx.done])
    throw error
  }
}
export async function wipe() {
  const reg = await navigator.serviceWorker?.getRegistration()
  const push = await reg?.pushManager?.getSubscription()
  if (push) await push.unsubscribe()
  for (const n of (await reg?.getNotifications?.()) ?? []) n.close()
  const handle = await db()
  handle.close()
  await deleteDB(dbName)
}
export async function picture(id: string): Promise<Picture> {
  const data = await (await db()).get('media', id)
  const jpeg = (a: ArrayBuffer) => new Blob([a], { type: 'image/jpeg' })
  return { full: jpeg(data.full), thumb: jpeg(data.thumb) }
}
export async function thumbnail(id: string) {
  const image = await (await db()).get('media', id)
  return image?.thumb ? new Blob([image.thumb], { type: 'image/jpeg' }) : undefined
}
async function decode(blob: Blob) {
  const img = new Image(),
    url = URL.createObjectURL(blob)
  try {
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function processPhoto(blob: Blob): Promise<Picture> {
  const img = await decode(blob)
  function render(limit: number, quality: number) {
    const canvas = document.createElement('canvas'),
      s = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.max(1, Math.round(img.naturalWidth * s))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * s))
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return new Promise<Blob>((ok, no) =>
      canvas.toBlob(
        (b) => {
          canvas.width = 0
          b ? ok(b) : no()
        },
        'image/jpeg',
        quality,
      ),
    )
  }
  return { full: await render(2560, 0.93), thumb: await render(320, 0.8) }
}
const envelope = z.strictObject({
  date: z.iso.datetime(),
  diary: schema,
  images: z.record(z.uuid(), z.string()),
})
const alg = 'PBES2-HS512+A256KW',
  enc = 'A256GCM',
  iterations = 240000
const utf = new TextEncoder()
export async function pack(d: Diary, password: string, photos: boolean, cycle: boolean) {
  const diary = structuredClone(d)
  if (!cycle) {
    diary.cycles = []
    diary.cycle = false
  }
  if (!photos) {
    diary.photos = []
    for (const product of diary.products) delete product.imageId
  }
  const images: Record<string, string> = {}
  for (const id of pictureIds(diary))
    images[id] = base64url.encode(new Uint8Array(await (await picture(id)).full.arrayBuffer()))
  const bytes = utf.encode(JSON.stringify({ date: new Date().toISOString(), diary, images }))
  return new CompactEncrypt(bytes)
    .setProtectedHeader({ alg, enc, typ: 'diary-v2' })
    .setKeyManagementParameters({ p2c: iterations })
    .encrypt(utf.encode(password))
}
export function pictureIds(d: Diary) {
  return [...d.photos.map((p) => p.id), ...d.products.flatMap((p) => (p.imageId ? [p.imageId] : []))]
}
export function validate(d: Diary, images: Record<string, string>) {
  function check(value: boolean) {
    if (!value) throw Error('links')
  }
  for (const list of [d.photos, d.spots, d.products, d.plans, d.programs])
    check(new Set(list.map((x) => x.id)).size === list.length)

  const ids = pictureIds(d)
  check(
    new Set(ids).size === ids.length &&
      ids.length === Object.keys(images).length &&
      ids.every((id) => !!images[id]),
  )
  check(d.spots.every((s) => events(s).length > 0))
  check(d.products.every((p) => !placeholder(p.id)))
  for (const p of original)
    check(
      d.products.some(
        (q) => q.id === p.id && p.retinoid === q.retinoid && p.kind === q.kind && p.name === q.name,
      ),
    )
  const valid = (id: string) => placeholder(id) || d.products.some((p) => p.id === id)
  for (const p of d.programs) {
    check(
      p.available.every((id) => valid(id) && !placeholder(id)) &&
        p.familiar.every((id) => p.available.includes(id)),
    )
    check(!p.trial || p.available.includes(p.trial))
    if (p.mode === 'adaptive') {
      const dated = d.plans.filter((plan) => plan.programId === p.id)
      check(dated.every((plan) => plan.once && plan.start >= p.start))
      check(new Set(dated.map((plan) => plan.start + ':' + plan.period)).size === dated.length)
      check(
        (p.introductions ?? []).every(
          (i) =>
            (p.available.includes(i.id) || (!!i.approved && valid(i.id))) &&
            i.first >= i.testStart &&
            (!i.approved || i.approved >= i.first),
        ),
      )
      continue
    }
    const recurring = d.plans.filter((plan) => plan.programId === p.id && !plan.once)
    check(
      recurring.length === 14 &&
        recurring.every((plan) => plan.start === p.start && plan.weekday !== undefined),
    )
    check(new Set(recurring.map((plan) => plan.period + ':' + plan.weekday)).size === 14)
    if (p.mode === 'rotation') {
      check(!!p.end && !!p.introductions)
      const length = gap(p.start, p.end!) + 1
      const dated = d.plans.filter((plan) => plan.programId === p.id && plan.once)
      check(length > 0 && length % 7 === 0 && dated.length === length * 2)
      check(
        new Set(dated.map((plan) => plan.start + ':' + plan.period)).size === dated.length &&
          dated.every((plan) => plan.start >= p.start && plan.start <= p.end!),
      )
      check(
        new Set(p.introductions!.map((i) => i.id)).size === p.introductions!.length &&
          p.introductions!.every(
            (i) =>
              p.available.includes(i.id) &&
              i.testStart >= p.start &&
              i.first >= i.testStart &&
              i.first <= p.end! &&
              (!i.approved || i.approved >= i.first),
          ),
      )
    }
  }
  for (const p of d.plans) {
    check(p.ids.every(valid))
    check(!p.programId || d.programs.some((program) => program.id === p.programId))
    check(p.weekday === undefined || (!!p.programId && !p.once))
  }
  for (const e of Object.values(d.days)) {
    for (const session of [e.am, e.pm])
      if (session) {
        check(!session.version || d.plans.some((p) => p.id === session.version))
        check(session.plan.every(valid) && session.marks.every((m) => valid(m.id)))
        for (const m of session.marks) if (m.zone) new Intl.DateTimeFormat('ru', { timeZone: m.zone })
      }
    check(!e.skin?.feel?.includes(0) || e.skin.feel.length === 1)
  }
}
export async function unpack(raw: string, password: string) {
  const { plaintext, protectedHeader } = await compactDecrypt(raw, utf.encode(password), {
    keyManagementAlgorithms: [alg],
    contentEncryptionAlgorithms: [enc],
    maxPBES2Count: iterations,
  })
  if (
    !['diary-v1', 'diary-v2'].includes(protectedHeader.typ ?? '') ||
    protectedHeader.p2c !== iterations
  )
    throw Error('version')
  const { date, diary, images } = envelope.parse(JSON.parse(new TextDecoder().decode(plaintext)))
  validate(diary, images)
  const space = await navigator.storage?.estimate?.()
  if (space?.quota && space.quota - (space.usage ?? 0) < plaintext.length) throw Error('space')
  const put = new Map<string, Picture>()
  for (const [id, str] of Object.entries(images)) {
    const full = new Blob([new Uint8Array(base64url.decode(str))], { type: 'image/jpeg' })
    const out = await processPhoto(full)
    put.set(id, { full, thumb: out.thumb })
  }
  return { date, diary, put }
}
