import {
  base,
  currentProgram,
  display,
  expires,
  key,
  label,
  routine,
  shift,
  type Diary,
  type Period,
  type Product,
} from './model.ts'
import { blockReason } from './adaptive.ts'

const shelfNames: Record<string, [string, string, string]> = {
  P01: ['La Roche-Posay', 'Lipikar Syndet AP+', 'ля рош позе липикар умывалка'],
  P02: ['ICON SKIN', 'Herbal Power', 'айкон скин тоник'],
  P03: ['Celimax', 'Retinol Shot Serum', 'селимакс целимакс ретинол сыворотка'],
  P04: ['VOIS', 'Papaya Enzyme Powder', 'вуас воис энзимная пудра'],
  P05: ['Holika Holika', 'Aloe Moist Cream', 'холика алоэ крем'],
  P06: ['SOKOLOV BEAUTY', 'Крем-роллер PDRN', 'соколов роллер'],
  P07: ['By Wishtrend', 'Green Tea Pads', 'виштренд пэды диски пады'],
  P08: ['epii', 'HPT6 Ultra Drop', 'эпи капли'],
  P09: ['medicube', 'PDRN Gel Mask', 'медикуб гелевая маска'],
  P10: ['VT Cosmetics', 'PDRN Stick Balm', 'вт бальзам стик'],
  P11: ['d’Alba', 'White Truffle Spray', 'дальба далба спрей'],
  P12: ['Celimax', 'Retinal Shot Dual Cream', 'селимакс целимакс ретиналь крем'],
  P13: ['GROWUS', 'Damage Therapy EX', 'гроус кондиционер'],
  P14: ['VT Cosmetics', 'V-Mode Gua Sha', 'вт гуаша шея ретиналь'],
  P15: ['numbuzin', 'No.9 Eye Cream', 'намбузин нумбузин ретиналь крем веки'],
  P16: ['medicube', 'Night Wrapping Mask', 'медикуб ночная маска плёнка'],
  P17: ['Celimax', 'TXA Eye Patch', 'селимакс целимакс патчи'],
  P18: ['AXIS-Y', 'Triple PDRN Toner', 'аксис тонер ретиналь'],
}

export function shelfTitle(p: Product) {
  const title = shelfNames[p.id]
  return title ? { brand: title[0], name: title[1] } : { brand: label(p), name: p.name }
}
const normalize = (value: string) =>
  value
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, '')
export function matchesSearch(p: Product, query: string) {
  const text = normalize([p.name, label(p), p.area, ...(shelfNames[p.id] ?? [])].join(' '))
  return query
    .trim()
    .split(/\s+/)
    .every((part) => text.includes(normalize(part)))
}
export type Visit = { date: string; period: Period }
export function visitLabel(when: Visit, today: string) {
  const date =
    when.date === today
      ? 'Сегодня'
      : when.date === shift(today, 1)
        ? 'Завтра'
        : display(when.date, { day: 'numeric', month: 'short' })
  return date + (when.period ? ' вечером' : ' утром')
}

export function availability(p: Product, today: string) {
  if (p.kind === 11 || /(?:волос|hair)/i.test(p.area)) return 'Для волос'
  const expiry = expires(p)
  if (expiry && expiry < today) return 'Истёк срок'
  if (p.status === 'Закончились' || p.remaining === 0) return 'Закончилось'
  if (p.status === 'Отложены') return 'На паузе'
  return ''
}

export function scheduleReason(d: Diary, p: Product, today: string) {
  const program = currentProgram(d, today)
  const unavailable = availability(p, today)
  if (unavailable) return unavailable
  if (!program?.available.includes(p.id)) return 'Вне ухода'
  const reason = blockReason(d, program, p, today)
  if (reason) return reason
  if (p.kind === 0) return 'Вечером после макияжа'
  if (base(p) || p.kind === 10) return 'В запасе для этого шага'
  return 'Пока нет подходящей даты'
}

export function visits(d: Diary, id: string, today: string) {
  const program = currentProgram(d, today)
  const plan: Visit[] = [],
    past: Visit[] = []
  for (const date of Object.keys(d.days).sort().reverse()) {
    for (const period of [1, 0] as const)
      if (d.days[date][key(period)]?.marks.some((m) => m.id === id && m.done))
        past.push({ date, period })
  }
  if (program) {
    for (let i = 0; i < 28; i++) {
      const date = shift(today, i)
      for (const period of [0, 1] as const) {
        const r = routine(d, date, period)
        if (r.shown.includes(id) && !r.state.marks.some((m) => m.id === id)) plan.push({ date, period })
      }
    }
  }
  return { plan, past }
}
