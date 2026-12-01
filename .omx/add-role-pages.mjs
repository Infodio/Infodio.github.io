import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const roles = [
  { id: 'super-admin', name: '슈퍼관리자', description: '전체 프로젝트와 서비스 운영을 관리합니다.' },
  { id: 'project-admin', name: '프로젝트 관리자', description: '담당 프로젝트의 설정과 콘텐츠를 관리합니다.' },
  { id: 'partner', name: '파트너', description: '공지사항 등록과 스탬프 투어 보상 업무를 확인합니다.' }
]
const originalHome = fs.readFileSync('docs/index.md', 'utf8')
const sidebars = {}
for (const role of roles) {
  const directory = `docs/${role.id}`
  fs.mkdirSync(directory, { recursive: true })
  if (role.id === 'super-admin') {
    fs.writeFileSync(`${directory}/index.md`, originalHome.replace('text: 인포디오 사용자 매뉴얼', `text: ${role.name} 매뉴얼`))
    continue
  }
  const source = `.omx/role-source/${role.id}`
  const files = fs.readdirSync(source)
  const markdown = files.find(file => file.endsWith('.md'))
  assert(markdown, `${role.id}: missing manual`)
  const content = fs.readFileSync(path.join(source, markdown), 'utf8')
  const chapters = [...content.matchAll(/^# (\d+)\. (.+)\r?$/gm)]
  assert(chapters.length > 0, `${role.id}: missing chapters`)
  const imageDirectory = `docs/public/images/${role.id}`
  fs.mkdirSync(imageDirectory, { recursive: true })
  const items = chapters.map((match, index) => {
    let body = content.slice(match.index, chapters[index + 1]?.index ?? content.length)
    body = body.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, reference) => {
      const file = decodeURIComponent(reference)
      assert(fs.existsSync(path.join(source, file)), `Missing image: ${file}`)
      fs.copyFileSync(path.join(source, file), path.join(imageDirectory, path.basename(file)))
      return `![${alt}](/images/${role.id}/${encodeURIComponent(path.basename(file))})`
    })
    const link = `/${role.id}/chapter-${match[1]}`
    fs.writeFileSync(`docs${link}.md`, body)
    return { text: `${match[1]}. ${match[2].trim()}`, link }
  })
  sidebars[`/${role.id}/`] = [{ text: `${role.name} 매뉴얼`, items: [{ text: '홈', link: `/${role.id}/` }, ...items] }]
  const features = items.slice(0, 3).map(item => `  - title: ${item.text}\n    link: ${item.link}\n    linkText: 가이드 보기`).join('\n')
  fs.writeFileSync(`${directory}/index.md`, `---\nlayout: home\nhero:\n  name: INFODIO GUIDE\n  text: ${role.name} 매뉴얼\n  tagline: ${role.description}\n  image:\n    src: /brand-logo.png\n    alt: 인포디오 기린 로고\n  actions:\n    - theme: brand\n      text: 처음 시작하기\n      link: /${role.id}/chapter-2\n    - theme: alt\n      text: 역할 다시 선택\n      link: /\nfeatures:\n${features}\n---\n\n## 전체 목차\n\n${items.map(item => `- [${item.text}](${item.link})`).join('\n')}\n`)
}
fs.writeFileSync('docs/.vitepress/role-sidebars.json', JSON.stringify(sidebars, null, 2) + '\n')
fs.writeFileSync('docs/index.md', `---\nlayout: home\nhero:\n  name: INFODIO GUIDE\n  text: 어떤 역할로 이용하시나요?\n  tagline: 담당 역할을 선택하면 해당 사용자 매뉴얼로 이동합니다.\n  image:\n    src: /brand-logo.png\n    alt: 인포디오 기린 로고\nfeatures:\n${roles.map(role => `  - title: ${role.name}\n    details: ${role.description}\n    link: /${role.id}/\n    linkText: 매뉴얼 보기`).join('\n')}\n---\n`)
assert(roles.every(role => fs.existsSync(`docs/${role.id}/index.md`)))
console.log('Created three role homes and verified source images and chapters.')
