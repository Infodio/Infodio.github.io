import fs from 'node:fs'
import assert from 'node:assert/strict'
const root = 'docs/.vitepress/dist'
for (const role of ['super-admin', 'project-admin', 'partner']) {
  assert(fs.readFileSync(`${root}/${role}/index.html`, 'utf8').includes('INFODIO GUIDE'))
  assert(fs.readFileSync(`${root}/index.html`, 'utf8').includes(`/${role}/`))
}
const sidebars = JSON.parse(fs.readFileSync('docs/.vitepress/role-sidebars.json', 'utf8'))
for (const groups of Object.values(sidebars)) {
  for (const group of groups) {
    for (const { link } of group.items) {
      assert(fs.existsSync(root + link + (link.endsWith('/') ? 'index.html' : '.html')), link)
    }
  }
}
console.log('PASS: three role homes, selection links, and every role sidebar destination.')
