import fs from 'node:fs'
const file = 'docs/.vitepress/config.mjs'
let content = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
content = content.replace('"text": "매뉴얼",\n        "link": "/overview"', '"text": "역할 선택",\n        "link": "/"')
content = content.replace('"text": "FAQ",\n        "link": "/faq"', '"text": "매뉴얼",\n        "items": [{ "text": "슈퍼관리자", "link": "/super-admin/" }, { "text": "프로젝트 관리자", "link": "/project-admin/" }, { "text": "파트너", "link": "/partner/" }]')
content = content.replace('    ],\n    "outline"', '    ] },\n    "outline"')
fs.writeFileSync(file, content)
