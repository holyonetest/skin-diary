import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'node:fs'
const flower = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">
<defs><radialGradient id="p" cx=".44" cy=".87" r=".9"><stop stop-color="#b63468"/><stop offset=".46" stop-color="#ec7da3"/><stop offset=".86" stop-color="#ffbfd2"/><stop offset="1" stop-color="#ed8aaa"/></radialGradient>
<filter id="wash" x="-25%" y="-25%" width="150%" height="150%"><feTurbulence baseFrequency=".12" numOctaves="3" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter></defs>
<g filter="url(#wash)">
<path d="M47 54Q46 85 12 86Q19 64 47 54M53 51Q96 51 98 77Q68 75 53 51" fill="#9bb392" opacity=".8"/>
${[0, 1, 2, 3, 4].map((i) => `<g transform="rotate(${i * 72 + 14} 49 48)"><path d="M48 53C38 47 19 24 31 11Q39 2 48 10Q66 -1 69 20Q71 36 48 53" opacity=".84" fill="url(#p)"/><path d="M47 49Q32 24 35 19M50 46Q61 30 60 17M48 36L46 14" stroke="#fff4e8" fill="none" stroke-width="1.7" opacity=".48"/></g>`).join('')}
<circle cx="49" cy="48" r="9" fill="#fccd81"/>
${Array.from({ length: 16 }, (_, i) => `<g transform="rotate(${i * 22.5} 49 48)"><path d="M49 48v-13" stroke="#ffe0a6"/><circle cx="49" cy="${34 + (i % 3) * 3}" r="2" fill="${i % 2 ? '#9d5328' : '#ffedb4'}"/></g>`).join('')}</g></svg>`
writeFileSync('public/flower.svg', flower)
for (const size of [180, 192, 512]) {
  const svg = flower
    .replace(
      'width="100" height="100" viewBox="0 0 100 100"',
      `width="${size}" height="${size}" viewBox="-20 -20 140 140"`,
    )
    .replace('<defs>', '<rect x="-20" y="-20" width="140" height="140" fill="#fff1f6"/><defs>')
  writeFileSync('public/' + (size === 180 ? 'apple' : size) + '.png', new Resvg(svg).render().asPng())
}
