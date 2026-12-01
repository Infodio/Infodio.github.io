import { existsSync, readFileSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { dirname, extname, join, normalize, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMarkdownRenderer } from 'vitepress'

const external = /^(?:https?:|mailto:|tel:|data:|javascript:)/i
const assetExtension = /\.(?:avif|gif|ico|jpe?g|png|svg|webp|mp3|mp4|pdf|zip)$/i

async function markdownFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (entry.name === '.vitepress' || entry.name.startsWith('.')) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await markdownFiles(path))
    else if (entry.name.endsWith('.md')) files.push(path)
  }
  return files
}

function attributes(html) {
  const result = []
  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) result.push(decodeHtml(match[1]))
  return result
}

function decodeHtml(value) {
  return value.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>')
}

// VitePress parses frontmatter before rendering files; this standalone renderer does not.
function frontmatterLinks(content) {
  const block = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1]
  if (!block) return []
  return [...block.matchAll(/^\s*(?:-\s*)?(?:link|src):\s*(.+?)\s*$/gm)].map((match) => match[1].replace(/^(?:['"])(.*)(?:['"])$/, '$1'))
}

function getIds(html) {
  return new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => decodeURIComponent(match[1]).normalize('NFC')))
}

function candidates(docsDir, source, pathname) {
  const decoded = decodeURIComponent(pathname)
  if (decoded === '/') return [join(docsDir, 'index.md')]
  const absolute = decoded.startsWith('/')
  const root = absolute ? docsDir : dirname(source)
  const requested = resolve(root, `.${absolute ? decoded : `/${decoded}`}`)
  const file = normalize(requested)
  const inside = relative(docsDir, file)
  if (inside.startsWith('..') || resolve(docsDir) === file) return []
  const extension = extname(file)
  if (assetExtension.test(extension)) return absolute ? [join(docsDir, 'public', decoded), file] : [file]
  if (extension === '.html') return [file.replace(/\.html$/i, '.md'), file.replace(/\.html$/i, '/index.md')]
  if (extension === '.md') return [file]
  if (!extension) return [file + '.md', join(file, 'index.md')]
  return [file]
}

function sidebarLinks(value, result = []) {
  if (Array.isArray(value)) value.forEach((item) => sidebarLinks(item, result))
  else if (value && typeof value === 'object') {
    if (typeof value.link === 'string') result.push(value.link)
    Object.values(value).forEach((item) => sidebarLinks(item, result))
  }
  return result
}

export async function validateDocs(docsDir) {
  const root = resolve(docsDir)
  const renderer = await createMarkdownRenderer(root)
  const files = await markdownFiles(root)
  const rendered = new Map()
  const issues = []

  for (const file of files) {
    const content = readFileSync(file, 'utf8')
    const env = { path: `/${relative(root, file).replaceAll('\\', '/')}`, relativePath: relative(root, file), frontmatter: {} }
    const html = renderer.render(content, env)
    rendered.set(file, { html, ids: getIds(html) })
  }

  const validateLink = (source, link) => {
    if (!link || external.test(link)) return
    const [pathname, fragment] = link.split('#', 2)
    const target = pathname ? candidates(root, source, pathname).find(existsSync) : source
    if (!target) {
      issues.push(`${relative(root, source)}: missing ${link}`)
      return
    }
    if (fragment && target.endsWith('.md')) {
      const targetRendered = rendered.get(target)
      if (!targetRendered?.ids.has(decodeURIComponent(fragment).normalize('NFC'))) {
        issues.push(`${relative(root, source)}: missing anchor ${link}`)
      }
    }
  }

  for (const [file, { html }] of rendered) {
    attributes(html).forEach((link) => validateLink(file, link))
    frontmatterLinks(readFileSync(file, 'utf8')).forEach((link) => validateLink(file, link))
  }

  const vitepress = join(root, '.vitepress')
  if (existsSync(vitepress)) {
    for (const entry of await readdir(vitepress)) {
      if (!entry.endsWith('sidebars.json')) continue
      const links = sidebarLinks(JSON.parse(readFileSync(join(vitepress, entry), 'utf8')))
      links.forEach((link) => validateLink(join(root, 'index.md'), link))
    }
  }

  if (issues.length) throw new Error(`Documentation validation failed:\n${issues.join('\n')}`)
  return { files: files.length }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const docsDir = resolve(process.argv[2] ?? 'docs')
  validateDocs(docsDir).then(({ files }) => console.log(`Validated ${files} Markdown files.`))
}
