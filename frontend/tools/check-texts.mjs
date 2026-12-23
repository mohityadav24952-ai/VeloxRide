// Fails when a text in the interface has no Hindi translation.
import { readFileSync, readdirSync } from 'node:fs'

const hi = JSON.parse(readFileSync('src/data/hi.json', 'utf8'))
const files = readdirSync('src', { recursive: true }).filter(name => /\.jsx?$/.test(name))
const missing = new Set()

for (const file of files) {
  const code = readFileSync(`src/${file}`, 'utf8')
  // t('text'), t('text', values), t(test ? 'one' : 'two')
  for (const [, first] of code.matchAll(/(?<![\w.])t\(((?:'(?:[^'\\]|\\.)*'|[^'(),])+)/g)) {
    for (const [, text] of first.replace(/=== '\w+'/g, '').matchAll(/'((?:[^'\\]|\\.)+)'/g)) {
      const key = text.replace(/\\'/g, "'")
      if (!hi[key]) missing.add(`${file}: ${key}`)
    }
  }
}

if (missing.size) {
  console.error(`No Hindi translation in src/data/hi.json:\n${[...missing].join('\n')}`)
  process.exit(1)
}
console.log('Every text has a Hindi translation.')
