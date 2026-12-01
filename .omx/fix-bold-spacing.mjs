import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createMarkdownRenderer } from 'vitepress'
const md = await createMarkdownRenderer(process.cwd())
const files = fs.readdirSync('docs', { recursive: true }).filter(file => file.endsWith('.md') && !file.startsWith('.vitepress'))
let count = 0
const changed = []
for (const file of files) {
  const fullPath = path.join('docs', file)
  const source = fs.readFileSync(fullPath, 'utf8')
  const result = source.replace(/\*\*([^*\r\n]+)\*\*(?=[가-힣A-Za-z0-9])/g, (match, label) => {
    if (!label.trim() || label !== label.trim()) return match
    const tokens = md.parseInline(match + '가', {})[0].children
    if (tokens.some(token => token.type === 'strong_open')) return match
    const fixed = match + ' '
    assert(md.parseInline(fixed + '가', {})[0].children.some(token => token.type === 'strong_open'), fixed)
    console.log(`${file}: ${match} → ${fixed}`)
    count++
    return fixed
  })
  if (result !== source) {
    fs.writeFileSync(fullPath, result)
    changed.push(file)
  }
}
console.log(JSON.stringify({ scanned: files.length, changed, fixes: count }))
let remaining = 0
for (const file of files) {
  const source = fs.readFileSync(path.join('docs', file), 'utf8')
  for (const token of md.parse(source, {})) {
    if (token.type !== 'inline') continue
    for (const child of token.children ?? []) {
      if (child.type === 'text' && child.content.includes('**')) {
        console.log(`Unparsed bold in ${file}: ${child.content}`)
        remaining++
      }
    }
  }
}
assert.equal(remaining, 0, 'Unparsed bold markers remain')
console.log('PASS: no literal bold markers remain in rendered inline text.')