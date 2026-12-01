import { readFile, writeFile, mkdir, cp, rm, mkdtemp, lstat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, dirname, relative, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'

export const hash = value => createHash('sha256').update(value).digest('hex')
const json = async file => JSON.parse(await readFile(file, 'utf8'))
const id = value => value.replaceAll('-', '').toLowerCase()
const route = file => '/' + file.replace(/index\.md$/, '').replace(/\.md$/, '')
const sidebarFile = 'docs/.vitepress/generated-sidebars.json'
const assetPrefix = 'docs/public/images/notion/'

export function safePath(root, file) {
  if (!/^[\w./-]+$/.test(file) || file.includes('..') || file.startsWith('/') || file.includes('//')) throw Error(`Unsafe path: ${file}`)
  const target = resolve(root, file)
  if (relative(root, target).startsWith('..')) throw Error(`Outside workspace: ${file}`)
  return target
}

export function validateConfig(config) {
  if (config.version !== 1 || !Array.isArray(config.pages) || config.pages.length !== 3) throw Error('Expected three approved source pages')
  const allowed = new Set(['4298a89588a181ac92f2e170837f00a2','4298a89588a181dba70bd10cbdc301ee','4298a89588a1811982e5e9682b30e677'])
  const paths = new Set(), ids = new Set()
  for (const page of config.pages) {
    if (!allowed.has(id(page.id)) || ids.has(id(page.id)) || page.approved !== true) throw Error('Unapproved or duplicate source page')
    ids.add(id(page.id))
    const headings = new Set()
    for (const chapter of page.chapters) {
      safePath(process.cwd(), chapter.path)
      if (!chapter.heading || headings.has(chapter.heading) || paths.has(chapter.path) || !chapter.path.endsWith('.md') || /(^|\/)index\.md$|^public\/|^\./.test(chapter.path)) throw Error(`Invalid chapter mapping: ${chapter.path}`)
      headings.add(chapter.heading); paths.add(chapter.path)
    }
  }
}

// Keep fenced and inline code opaque throughout all syntax and URL transforms.
export function protectCode(markdown) {
  const values = []
  if (markdown.includes('\u0000')) throw Error('NUL in source')
  const fenced = markdown.replace(/^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[ \t]*$/gm, value => `\u0000CODE${values.push(value)-1}\u0000`)
  if (/^\s*(`{3,}|~{3,})/m.test(fenced)) throw Error('Unclosed code fence')
  const text = fenced.replace(/(`+)(?!`)([^\n]*?)\1(?!`)/g, value => `\u0000CODE${values.push(value)-1}\u0000`)
  if (/^\s*(`{3,}|~{3,})/m.test(text)) throw Error('Unclosed code fence')
  return { text, restore: value => value.replace(/\u0000CODE(\d+)\u0000/g, (_, n) => values[Number(n)]) }
}

export function convertMarkdown(markdown) {
  const code = protectCode(markdown.replaceAll('\r\n', '\n'))
  let text = code.text
  if (/\{\{|\}\}|\b(?:v-|@|:)\w+\s*=/.test(text)) throw Error('Executable template syntax in Notion source')
  text = text.replace(/<table-of-contents\b[^>]*\/>/g, '')
    .replace(/<p\s*\/>/g, '\n')
    .replace(/<(?:columns|column|span)\b[^>]*>/g, '').replace(/<\/(?:columns|column|span)>/g, '')
    .replace(/<h([1-4])(?:\s[^>]*)?>([\s\S]*?)<\/h\1>/g, (_, n, body) => '\n' + '#'.repeat(Number(n)) + ' ' + body.trim() + '\n')
    .replace(/<image\b[^>]*source="([^"]+)"[^>]*>([\s\S]*?)<\/image>/g, (_, url, label) => `![${label.trim()}](<${url}>)`)
    .replace(/<mention\b[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/mention>/g, (_, url, label) => `[${label}](<${url}>)`)
    .replace(/<(bookmark|embed)\b[^>]*source="([^"]+)"[^>]*\/>/g, (_, type, url) => `[${type}](<${url}>)`)
    .replace(/<(p|quote|callout)\b[^>]*>([\s\S]*?)<\/\1>/g, (_, tag, body) => '\n' + (tag === 'p' ? body.trim() : body.trim().split('\n').map(line => '> ' + line).join('\n')) + '\n')
    .replace(/<toggle\b[^>]*>([\s\S]*?)<\/toggle>/g, (_, body) => {
      const [title, ...rest] = body.trim().split('\n')
      return `\n<details>\n<summary>${title}</summary>\n\n${rest.join('\n').trim()}\n\n</details>\n`
    })
  // Only inert inline formatting and converter-owned disclosure tags survive.
  const tags = text.match(/<\/?[a-zA-Z][^>]*>/g) || []
  for (const tag of tags) if (!/^<\/?(?:b|i|s|u|br|details|summary)\s*\/?>$/.test(tag) && !/^<https?:\/\/[^<>]+>$/.test(tag)) throw Error(`Unsupported Notion syntax: ${tag.slice(0, 60)}`)
  return code.restore(text)
}

export function splitChapters(markdown, page) {
  const code = protectCode(markdown)
  let text = code.text
  if (page.sourceTitle && text.startsWith(`# ${page.sourceTitle}\n`)) text = text.slice(page.sourceTitle.length+3).trimStart()
  const matches = [...text.matchAll(/^# (.+)$/gm)]
  const known = new Map(page.chapters.map(chapter => [chapter.heading, chapter]))
  const found = new Set(), result = new Map()
  for (let n = 0; n < matches.length; n++) {
    const heading = matches[n][1].trim()
    const chapter = known.get(heading)
    // Never silently discard a newly introduced section or preamble.
    if (!chapter) throw Error(`Unmapped top-level heading (${page.role}): ${heading}`)
    if (found.has(heading)) throw Error(`Duplicate chapter: ${heading}`)
    found.add(heading)
    result.set(chapter.path, code.restore(text.slice(matches[n].index, matches[n+1]?.index).trim()) + '\n')
  }
  if (!matches.length || text.slice(0, matches[0].index).trim()) throw Error(`Unmapped preamble or empty source: ${page.role}`)
  return result
}

export async function notionGet(endpoint, token, fetcher = fetch) {
  if (!token) throw Error('NOTION_API_TOKEN is required; never put it in a config file')
  for (let attempt = 0; attempt < 4; attempt++) {
    let response
    try { response = await fetcher(`https://api.notion.com/v1/${endpoint}`, { headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2026-12-01' }, signal: AbortSignal.timeout(30000), redirect: 'error' }) }
    catch { if (attempt === 3) throw Error('Notion network request failed'); await new Promise(r => setTimeout(r, 1000 * 2 ** attempt)); continue }
    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      const seconds = Math.min(30, Math.max(1, Number(response.headers.get('retry-after')) || 2 ** attempt))
      await response.body?.cancel(); await new Promise(r => setTimeout(r, seconds * 1000)); continue
    }
    if (!response.ok) throw Error(`Notion request failed (${response.status}); source is not considered deleted`)
    return response.json()
  }
}

export async function loadSources(config, token, fetcher = fetch) {
  const sources = []
  for (const page of config.pages) {
    const metadata = await notionGet(`pages/${page.id}`, token, fetcher)
    if (metadata.archived || metadata.in_trash) throw Error(`Archived source: ${page.role}; explicit mapping review required`)
    const data = await notionGet(`pages/${page.id}/markdown?markdown_version=v2`, token, fetcher)
    if (typeof data.markdown !== 'string' || data.truncated || data.unknown_block_ids?.length || data.warnings?.length) throw Error(`Incomplete Markdown: ${page.role}`)
    const children = [...data.markdown.matchAll(/<(page|folder|database)\b[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)].map(m => ({ type:m[1], url:m[2], title:m[3] }))
    const blocks = [], visited = new Set()
    async function collect(parent) {
      if (visited.has(parent)) throw Error('Cyclic block metadata')
      visited.add(parent)
      let cursor
      do {
        const batch = await notionGet(`blocks/${parent}/children?page_size=100${cursor ? '&start_cursor='+encodeURIComponent(cursor) : ''}`,token,fetcher)
        if (!Array.isArray(batch.results) || (batch.has_more && !batch.next_cursor)) throw Error('Incomplete heading metadata')
        await new Promise(r => setTimeout(r,350))
        for (const block of batch.results) {
          blocks.push(block)
          if (blocks.length > 10000) throw Error('Source exceeds 10000 blocks; review required')
          if(block.has_children && !['child_page','child_database','synced_block'].includes(block.type)) await collect(block.id)
        }
        cursor = batch.has_more ? batch.next_cursor : null
      } while(cursor)
    }
    await collect(page.id)
    sources.push({ page, markdown:data.markdown, children, blocks })
    await new Promise(r => setTimeout(r, 350))
  }
  return sources
}

export function rewriteNotionLink(url, config, anchors = new Map()) {
  let parsed
  try { parsed = new URL(url) } catch { return url }
  if (!/(^|\.)(notion\.so|notion\.site|app\.notion\.com)$/.test(parsed.hostname)) return url
  const pageId = parsed.pathname.match(/([a-f\d]{32}|[a-f\d-]{36})(?:\/)?$/i)?.[1]
  const page = config.pages.find(p => id(p.id) === id(pageId || ''))
  if (!page) throw Error('Link to unapproved Notion page')
  if (parsed.hash) {
    const target = anchors.get(id(parsed.hash.slice(1)))
    if (!target) throw Error(`Unresolved Notion block anchor in ${page.role}`)
    return target
  }
  return page.home
}

async function rewriteUrls(markdown, config, download, anchors) {
  const code = protectCode(markdown)
  let text = code.text
  // Use Markdown-it tokens to locate all destination strings, including references.
  const { createMarkdownRenderer } = await import('vitepress')
  const md = await createMarkdownRenderer(process.cwd())
  const env = {}, tokens = md.parse(text, env), replacements = new Map()
  async function walk(items) {
    for (const token of items) {
      if (token.type === 'image') {
        const url = token.attrGet('src')
        if (!url?.startsWith('https://')) throw Error('Notion images must use HTTPS')
        replacements.set(url, await download(url))
      } else if (token.type === 'link_open') {
        const url = token.attrGet('href')
        if (/^(?:javascript|data|file):/i.test(url)) throw Error('Unsafe link protocol')
        replacements.set(url, rewriteNotionLink(url, config, anchors))
      }
      if (token.children) await walk(token.children)
    }
  }
  await walk(tokens)
  for (const [url, target] of [...replacements].sort((a,b) => b[0].length-a[0].length)) {
    if (url !== target) {
      text = text.split(url).join(target)
      // Markdown-it normalizes spaces and Unicode in destination URLs.
      try { text = text.split(decodeURI(url)).join(target) } catch { throw Error('Invalid URL encoding') }
      text = text.split(url.replaceAll('&','&amp;')).join(target)
    }
  }
  if (/https?:\/\/(?:[^\s/]+\.)?(?:notion\.so|notion\.site|app\.notion\.com)\//i.test(text)) throw Error('Unresolved Notion URL')
  return code.restore(text)
}

export function imageExtension(bytes) {
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return '.png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return '.jpg'
  if (/^GIF8[79]a/.test(bytes.subarray(0,6).toString())) return '.gif'
  if (bytes.subarray(0,4).toString() === 'RIFF' && bytes.subarray(8,12).toString() === 'WEBP') return '.webp'
  throw Error('Unsupported or invalid downloaded image (PNG/JPEG/GIF/WebP required)')
}

async function downloadImage(url, outputs, fetcher) {
  const parsed = new URL(url)
  // Only known Notion attachment hosts; never send the API Authorization header.
  if (parsed.protocol !== 'https:' || parsed.port || parsed.username || parsed.password || !/^(?:prod-files-secure\.s3\.[a-z0-9-]+\.amazonaws\.com|s3\.[a-z0-9-]+\.amazonaws\.com|file\.notion\.so|(?:www\.)?notion\.so|images\.unsplash\.com)$/.test(parsed.hostname)) throw Error('Image host requires explicit review')
  const response = await fetcher(url, { signal:AbortSignal.timeout(30000), redirect:'error' })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw Error('Image download failed')
  const chunks = []; let size = 0
  for await (const chunk of response.body) { size += chunk.length; if (size > 20*1024*1024) throw Error('Image exceeds 20 MiB'); chunks.push(chunk) }
  const bytes = Buffer.concat(chunks), file = `${assetPrefix}${hash(bytes)}${imageExtension(bytes)}`
  outputs.set(file, bytes)
  return file.replace('docs/public', '')
}

export async function checkOwnership(root, manifest, outputs) {
  for (const file of new Set([...Object.keys(manifest.files),...outputs.keys()])) {
    let target = safePath(root,file)
    while (target !== resolve(root)) {
      const info = await lstat(target).catch(error => {if(error.code==='ENOENT')return null;throw error})
      if (info?.isSymbolicLink()) throw Error(`Managed path is a symbolic link: ${file}`)
      target = dirname(target)
    }
  }
  for (const [file, expected] of Object.entries(manifest.files)) {
    safePath(root, file)
    if (file !== sidebarFile && !file.startsWith(assetPrefix) && !/^docs\/(?:[\w-]+\/)?[\w-]+\.md$/.test(file)) throw Error('Invalid manifest ownership')
    const bytes = await readFile(safePath(root, file)).catch(e => { if(e.code === 'ENOENT') throw Error(`Managed file missing: ${file}`); throw e })
    if (hash(bytes) !== expected) throw Error(`Manual edit conflict: ${file}`)
  }
  for (const file of outputs.keys()) {
    if (manifest.files[file]) continue
    try { await lstat(safePath(root,file)); throw Error(`Unmanaged file collision: ${file}`) }
    catch(e) { if (e.code !== 'ENOENT') throw e }
  }
}

export async function buildOutputs(sources, config, fetcher = fetch) {
  const outputs = new Map(), sidebar = {}, cache = new Map()
  const download = url => { if (!cache.has(url)) cache.set(url, downloadImage(url,outputs,fetcher)); return cache.get(url) }
  const prepared = sources.map(source => ({...source,chapters:splitChapters(convertMarkdown(source.markdown),source.page)}))
  const anchors = new Map()
  const {createMarkdownRenderer} = await import('vitepress')
  const renderer = await createMarkdownRenderer(process.cwd())
  for (const {chapters,blocks=[]} of prepared) {
    const candidates = new Map()
    for (const [file,body] of chapters) {
      const tokens = renderer.parse(body,{})
      for (let n=0;n<tokens.length;n++) if(tokens[n].type === 'heading_open') {
        const label = tokens[n+1].content.replace(/[*_`]/g,'')
        const target = route(file)+'#'+tokens[n].attrGet('id')
        if (!candidates.has(label)) candidates.set(label,[])
        candidates.get(label).push(target)
      }
    }
    for (const block of blocks) if (/^heading_[1-4]$/.test(block.type)) {
      const label = block[block.type].rich_text.map(t=>t.plain_text ?? t.text?.content ?? '').join('')
      const targets = candidates.get(label)
      if (targets?.length) anchors.set(id(block.id),targets.shift())
    }
  }
  for (const {page,children,chapters} of prepared) {
    if (children.length) throw Error(`Unapproved child page references in ${page.role}; run notion:discover and remove internal references before publishing`)
    for (const [file, body] of chapters) outputs.set(`docs/${file}`,Buffer.from(await rewriteUrls(body,config,download,anchors)))
    sidebar[page.sidebar] = [{text:page.title,items:[{text:'홈',link:page.home},...page.chapters.filter(c => chapters.has(c.path)).map(c => ({text:c.heading,link:route(c.path)}))]}]
  }
  outputs.set(sidebarFile,Buffer.from(JSON.stringify(sidebar,null,2)+'\n'))
  return outputs
}

async function put(root, file, bytes) {
  const target = safePath(root,file)
  await mkdir(dirname(target),{recursive:true}); await writeFile(target,bytes)
}

function build(stage) {
  const cli = resolve('node_modules/vitepress/bin/vitepress.js')
  return new Promise((ok,fail) => {
    const child = spawn(process.execPath,[cli,'build',join(stage,'docs')],{cwd:process.cwd(),stdio:'inherit'})
    child.on('error',fail); child.on('exit',code => code === 0 ? ok() : fail(Error(`VitePress build failed (${code})`)))
  })
}

export async function sync(root, outputs, manifest, {dryRun=false, verify} = {}) {
  await checkOwnership(root,manifest,outputs)
  const removed = Object.keys(manifest.files).filter(file => !outputs.has(file))
  const changed = [...outputs].filter(([file,bytes]) => manifest.files[file] !== hash(bytes)).map(([file])=>file)
  const stage = await mkdtemp(join(root,'.notion-stage-'))
  try {
    await cp(join(root,'docs'),join(stage,'docs'),{recursive:true,filter:file => !/[\\/](?:cache|dist)$/.test(file)})
    for (const file of removed) await rm(safePath(stage,file),{force:true})
    for (const [file,bytes] of outputs) await put(stage,file,bytes)
    const {validateDocs} = await import('./validate-docs.mjs')
    await validateDocs(join(stage,'docs'))
    await (verify || build)(stage)
    const summary = {changed,removed,unchanged:outputs.size-changed.length,dryRun}
    console.log(JSON.stringify(summary,null,2))
    if (dryRun) return summary
    await checkOwnership(root,manifest,outputs)
    const backup = new Map()
    for (const file of new Set([...Object.keys(manifest.files),...outputs.keys(),'notion.manifest.json'])) backup.set(file,await readFile(safePath(root,file)).catch(e=>{if(e.code==='ENOENT')return null;throw e}))
    try {
      for (const file of changed) await put(root,file,outputs.get(file))
      for (const file of removed) await rm(safePath(root,file))
      await put(root,'notion.manifest.json',JSON.stringify({version:1,files:Object.fromEntries([...outputs].map(([file,bytes])=>[file,hash(bytes)]))},null,2)+'\n')
    } catch(error) {
      for (const [file,bytes] of backup) { if(bytes === null) await rm(safePath(root,file),{force:true}); else await put(root,file,bytes) }
      throw error
    }
    return summary
  } finally { await rm(stage,{recursive:true,force:true}) }
}

async function main() {
  const root = process.cwd(), args = process.argv.slice(2)
  if (args.some(arg => !['--discover','--dry-run'].includes(arg))) throw Error('Only --discover and --dry-run are supported')
  const config = await json('notion.config.json'); validateConfig(config)
  const sources = await loadSources(config,process.env.NOTION_API_TOKEN)
  if (args.includes('--discover')) {
    for (const {page,markdown,children} of sources) console.log(JSON.stringify({role:page.role,id:page.id,headings:[...protectCode(markdown).text.matchAll(/^#+ (.+)$/gm)].map(m=>m[1]),children},null,2))
    return
  }
  const outputs = await buildOutputs(sources,config)
  await sync(root,outputs,await json('notion.manifest.json'),{dryRun:args.includes('--dry-run')})
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(error => { console.error(error.message); process.exitCode=1 })
