// В сборку попадают только строки публичного каталога. Сервер не раздаёт родительскую папку.
import { readFileSync, writeFileSync } from 'node:fs'
const doc = readFileSync('../PRODUCTS.md', 'utf8')
const source = doc.match(/\]\((https:\/\/hollyshop[^)]+)\)/)[1]
const rows = doc
  .split(/\r?\n/)
  .filter((x) => x.startsWith('| P'))
  .map((line) => {
    const [, code, title, components, instruction] = line.split('|').map((x) => x.trim())
    const id = code.slice(0, 3)
    const match = title.match(/^\[(.*)\]\((.*)\)$/)
    return {
      id,
      name: match?.[1] || title,
      components,
      instruction,
      link: match?.[2] || (code.length > 3 ? source : ''),
      inci: id === 'P06' ? doc.match(/^Aqua,.*$/m)[0] : '',
    }
  })
if (rows.length !== 18) throw Error('Проверьте таблицу')
writeFileSync('src/catalog.json', JSON.stringify(rows, null, 2) + '\n')
