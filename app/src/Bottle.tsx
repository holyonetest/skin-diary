import { useEffect, useId, useState } from 'react'
import { type Product } from './model'
import { thumbnail } from './storage'
const colors = [
  '#d18fa9',
  '#6495c2',
  '#e1aa6d',
  '#86b99e',
  '#ac8acc',
  '#e594aa',
  '#8ca3c1',
  '#e492aa',
  '#a583ba',
  '#e199b1',
  '#ebbb62',
  '#8eb7be',
]
export function Bottle({ p }: { p: Product }) {
  if (p.imageId) return <OwnBottle key={p.imageId} id={p.imageId} p={p} />
  if (/^P(0[1-9]|1[0-8])$/.test(p.id))
    return (
      <span className={'packshot photo-' + p.id} aria-hidden="true">
        <img
          src={import.meta.env.BASE_URL + 'products/' + p.id + '.webp'}
          alt=""
          width="160"
          height="160"
          decoding="async"
        />
      </span>
    )
  return <Drawing p={p} />
}
function OwnBottle({ id, p }: { id: string; p: Product }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let active = true
    let src = ''
    thumbnail(id)
      .then((image) => {
        if (active && image) {
          src = URL.createObjectURL(image)
          setUrl(src)
        }
      })
      .catch(() => {})
    return () => {
      active = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [id])
  return url ? (
    <span className="packshot own" aria-hidden="true">
      <img src={url} alt="" width="160" height="160" />
    </span>
  ) : (
    <Bottle p={{ ...p, imageId: undefined }} />
  )
}
function Drawing({ p }: { p: Product }) {
  const id = 'b' + useId().replace(/\W/g, ''),
    c = colors[p.kind],
    jar = [7, 9, 3].includes(p.kind) && !['P02', 'P18', 'P12'].includes(p.id)
  const tube = [6, 10, 11].includes(p.kind) || p.id === 'P12'
  const pump = [0, 1].includes(p.kind)
  return (
    <svg className="bottle" viewBox="0 0 72 76" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop stopColor={c} />
          <stop offset=".22" stopColor="#fff" stopOpacity=".84" />
          <stop offset=".65" stopColor={c} stopOpacity=".38" />
          <stop offset="1" stopColor={c} />
        </linearGradient>
        <linearGradient id={id + 'c'}>
          <stop stopColor="#503946" stopOpacity=".23" />
          <stop offset=".28" stopColor="white" stopOpacity=".7" />
          <stop offset="1" stopColor="#503946" stopOpacity=".25" />
        </linearGradient>
      </defs>
      <circle cx="36" cy="39" r="34" fill={c} opacity=".13" />
      <ellipse cx="37" cy="66" rx={jar ? 23 : 16} ry="3" fill={c} opacity=".3" />
      <g transform="rotate(5 36 35)" fill={c} stroke={c} strokeWidth=".55">
        {jar ? (
          <>
            <rect x="12" y="33" width="48" height="32" rx="8" fill={'url(#' + id + ')'} />
            <rect x="11" y="24" width="50" height="13" rx="4" fill="white" />
            <rect x="11" y="24" width="50" height="13" rx="4" fill={'url(#' + id + 'c)'} />
          </>
        ) : tube ? (
          <>
            <path d="M19 11H53L46 59H26Z" fill={'url(#' + id + ')'} />
            <path d="M19 13H53" strokeWidth="3" />
            <rect x="26" y="58" width="20" height="9" rx="2" />
          </>
        ) : (
          <>
            {pump ? (
              <>
                <rect x="33" y="9" width="6" height="11" />
                <path d="M25 5H43Q49 5 53 11L43 10H25Z" />
              </>
            ) : (
              <rect x="30" y="5" width="12" height="20" rx="6" fill="#fff" />
            )}
            <rect x="26" y="15" width="20" height="10" rx="2" />
            <rect x="26" y="15" width="20" height="10" rx="2" fill={'url(#' + id + 'c)'} />
            <rect x="20" y="24" width="32" height="42" rx="7" fill={'url(#' + id + ')'} />
          </>
        )}
        <g transform={jar ? 'translate(0 7)' : tube ? 'translate(0 -5)' : ''} stroke="none">
          <rect x="24" y="33" width="24" height="20" rx="1" fill="#fff" opacity=".93" />
          <rect x="30" y="35" width="12" height="6" />
          <path d="M28 44H44M29 47H43M32 50H40" stroke="#715761" strokeWidth=".85" />
        </g>
      </g>
    </svg>
  )
}
