import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {convertMarkdown,splitChapters,hash,checkOwnership,safePath,rewriteNotionLink,notionGet,loadSources,buildOutputs,sync,imageExtension,validateConfig} from '../scripts/notion-sync.mjs'

const config = JSON.parse(await readFile(new URL('../notion.config.json',import.meta.url)))
const page = config.pages[2]
test('approved mapping keeps existing URLs and rejects arbitrary sources',()=>{
  validateConfig(config)
  assert(config.pages.every(p=>p.sourceTitle.startsWith('인포디오') && !p.title.includes('?')))
  const bad=structuredClone(config);bad.pages[0].id='0'.repeat(32)
  assert.throws(()=>validateConfig(bad),/Unapproved/)
  assert.throws(()=>safePath(process.cwd(),'../outside'),/Unsafe/)
})
test('conversion preserves code and converts supported Notion containers',()=>{
  const input='# 1. 서비스 개요\n\n<callout icon="💡">\n안내\n</callout>\n\n<toggle>\n설정\n\n내용\n</toggle>\n\n```html\n<script>alert(1)</script>\n# fake\n```\n'
  const output=convertMarkdown(input)
  assert.match(output,/> 안내/);assert.match(output,/<summary>설정<\/summary>/)
  assert.match(output,/<script>alert\(1\)<\/script>/)
  assert.equal(splitChapters(output,page).size,1)
  assert.throws(()=>convertMarkdown('<script>alert(1)</script>'),/Unsupported/)
  assert.throws(()=>convertMarkdown('{{ secret }}'),/Executable/)
  assert.throws(()=>convertMarkdown('```js\nunclosed'),/Unclosed/)
  assert.throws(()=>splitChapters('# 새 장\n',page),/Unmapped/)
  assert.throws(()=>splitChapters('intro\n# 1. 서비스 개요\n',page),/preamble/)
})
test('Notion links require approved page and resolved block anchor',()=>{
  assert.equal(rewriteNotionLink(`https://www.notion.so/${page.id}`,config),'/partner/')
  assert.throws(()=>rewriteNotionLink('https://notion.so/'+'0'.repeat(32),config),/unapproved/)
  assert.throws(()=>rewriteNotionLink(`https://notion.so/${page.id}#unknown`,config),/Unresolved/)
})
test('authentication and incomplete API responses cannot masquerade as deletions',async()=>{
  await assert.rejects(notionGet('pages/x',''),/required/)
  await assert.rejects(notionGet('pages/x','test',async()=>new Response('',{status:404})),/not considered deleted/)
  await assert.rejects(loadSources(config,'test',async url=>Response.json(url.includes('/markdown')?{markdown:'# partial',truncated:true}:{})),/Incomplete Markdown/)
  await assert.rejects(loadSources(config,'test',async()=>Response.json({archived:true})),/Archived/)
})
test('generated outputs are deterministic and exclude children',async()=>{
  const source={page,children:[],markdown:`# ${page.sourceTitle}\n\n# 1. 서비스 개요\n\n본문\n`,blocks:[]}
  const first=await buildOutputs([source],config),second=await buildOutputs([source],config)
  assert.deepEqual(first,second)
  assert(first.has('docs/partner/chapter-1.md'))
  await assert.rejects(buildOutputs([{...source,children:[{title:'internal'}]}],config),/Unapproved child/)
})
test('heading discovery follows containers but never enters child pages',async()=>{
  const calls=[]
  const sources=await loadSources({pages:[page]},'test',async(url,options)=>{
    calls.push(url)
    assert.equal(options.headers['Notion-Version'],'2026-12-01')
    if(url.includes('/markdown?')) return Response.json({markdown:'# 1. 서비스 개요',truncated:false,unknown_block_ids:[]})
    if(url.includes('/pages/')) return Response.json({archived:false})
    if(url.includes('/blocks/container/')) return Response.json({results:[{id:'nested',type:'heading_2'}],has_more:false})
    return Response.json({results:[{id:'container',type:'column',has_children:true},{id:'private',type:'child_page',has_children:true}],has_more:false})
  })
  assert.deepEqual(sources[0].blocks.map(b=>b.id),['container','nested','private'])
  assert(!calls.some(url=>url.includes('/blocks/private/')))
})
test('image conversion downloads bytes locally and resolves heading block links',async()=>{
  const blockId='11111111-1111-1111-1111-111111111111'
  const source={page,children:[],markdown:`# 1. 서비스 개요\n\n![화면](https://images.unsplash.com/test.png)\n\n[링크](https://notion.so/${page.id}#${blockId})\n`,blocks:[{id:blockId,type:'heading_1',heading_1:{rich_text:[{plain_text:'1. 서비스 개요'}]}}]}
  const bytes=Buffer.from([137,80,78,71,13,10,26,10])
  const output=await buildOutputs([source],config,async()=>new Response(bytes,{headers:{'content-type':'image/png'}}))
  const body=output.get('docs/partner/chapter-1.md').toString()
  assert.match(body,/\/images\/notion\/[a-f0-9]{64}\.png/)
  assert.match(body,/\/partner\/chapter-1#/)
  assert.doesNotMatch(body,/#null/)
  assert.throws(()=>imageExtension(Buffer.from('<html>')),/invalid/)
})
test('manual edits and unowned collisions stop sync',async()=>{
  const root=await mkdtemp(join(tmpdir(),'notion-test-'))
  try {
    await mkdir(join(root,'docs'));await writeFile(join(root,'docs/a.md'),'manual')
    await assert.rejects(checkOwnership(root,{files:{'docs/a.md':hash('old')}},new Map()),/Manual edit/)
    await assert.rejects(checkOwnership(root,{files:{}},new Map([['docs/a.md',Buffer.from('new')]])),/Unmanaged/)
  } finally {await rm(root,{recursive:true,force:true})}
})
test('dry-run and failed build preserve files, successful sync records deletions',async()=>{
  const root=await mkdtemp(join(tmpdir(),'notion-test-'))
  try {
    await mkdir(join(root,'docs'));await writeFile(join(root,'docs/a.md'),'# Old\n');await writeFile(join(root,'docs/b.md'),'# B\n')
    const manifest={version:1,files:{'docs/a.md':hash('# Old\n'),'docs/b.md':hash('# B\n')}}
    await writeFile(join(root,'notion.manifest.json'),JSON.stringify(manifest))
    const output=new Map([['docs/a.md',Buffer.from('# New\n')]])
    await sync(root,output,manifest,{dryRun:true,verify:async()=>{}})
    assert.equal(await readFile(join(root,'docs/a.md'),'utf8'),'# Old\n')
    await assert.rejects(sync(root,output,manifest,{verify:async()=>{throw Error('build failed')}}),/build failed/)
    assert.equal(await readFile(join(root,'docs/b.md'),'utf8'),'# B\n')
    await sync(root,output,manifest,{verify:async()=>{}})
    await assert.rejects(readFile(join(root,'docs/b.md')),/ENOENT/)
    assert.equal(JSON.parse(await readFile(join(root,'notion.manifest.json'))).files['docs/a.md'],hash('# New\n'))
  } finally {await rm(root,{recursive:true,force:true})}
})
