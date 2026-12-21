import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile() && x.name !== 'sw.js')
  .map((x) => '/' + (x.parentPath + '/' + x.name).replaceAll('\\', '/').slice(5))
const sw = readFileSync('tools/sw.js', 'utf8')
const hash = createHash('sha256').update(sw)
paths.forEach((p) => hash.update(readFileSync('dist' + p)))
writeFileSync(
  'dist/sw.js',
  'const assets=' +
    JSON.stringify(paths) +
    ', version="diary-' +
    hash.digest('hex').slice(0, 16) +
    '";\n' +
    sw,
)
