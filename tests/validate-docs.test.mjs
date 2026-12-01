import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { validateDocs } from '../scripts/validate-docs.mjs'

async function fixture(files) {
  const root = await mkdtemp(join(tmpdir(), 'infodio-docs-'))
  await Promise.all(Object.entries(files).map(async ([path, content]) => {
    await mkdir(join(root, path, '..'), { recursive: true })
    await writeFile(join(root, path), content)
  }))
  return root
}

test('validates VitePress routes, Korean anchors, images, frontmatter, and sidebars', async () => {
  const root = await fixture({
    'index.md': '---\nhero:\n  image:\n    src: /images/a.png\n  actions:\n    - link: /guide/\n---\n# 역할 선택\n\n[문서](/guide/#한글-제목)\n[홈](/#역할-선택)',
    'guide/index.md': '# 한글 제목\n![그림](/images/a.png)',
    'public/images/a.png': 'image',
    '.vitepress/role-sidebars.json': '{"/guide/":[{"link":"/guide/"}]}'
  })
  try { assert.deepEqual(await validateDocs(root), { files: 2 }) } finally { await rm(root, { recursive: true, force: true }) }
})

test('reports missing local image and anchor', async () => {
  const root = await fixture({ 'index.md': '---\nhero:\n  actions:\n    - link: /없음\n---\n[문서](/guide#없음)\n[여기](#없음)\n![없음](/images/missing.png)', 'guide.md': '# 있음' })
  try {
    await assert.rejects(validateDocs(root), (error) => {
      assert.match(error.message, /missing \/없음/)
      assert.match(error.message, /missing anchor \/guide\.html#없음/)
      assert.match(error.message, /missing anchor #없음/)
      assert.match(error.message, /missing \/images\/missing\.png/)
      return true
    })
  } finally { await rm(root, { recursive: true, force: true }) }
})
