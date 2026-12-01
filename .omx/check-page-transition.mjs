import fs from 'node:fs'
import assert from 'node:assert/strict'
const source = fs.readFileSync('docs/.vitepress/theme/index.js', 'utf8')
  .replace(/^import .*\n/gm, '').replace('export default', 'return')
let navigate, dispose, reduced = false, calls = 0, cancelled = 0
const theme = new Function('DefaultTheme', 'useRoute', 'defineComponent', 'h', 'nextTick', 'onBeforeUnmount', 'watch', 'window', 'document', source)(
  { Layout: {} }, () => ({ path: '/' }), component => component, () => {}, async () => {},
  callback => { dispose = callback }, (_, callback) => { navigate = callback },
  { matchMedia: () => ({ matches: reduced }) },
  { getElementById: () => ({ animate: (frames, options) => {
    assert.equal(options.duration, 200)
    assert.equal(frames.at(-1).opacity, 1)
    calls++
    return { cancel: () => { cancelled++ } }
  } }) }
)
theme.Layout.setup()
await navigate()
assert.equal(calls, 1)
await navigate()
assert.equal(calls, 2)
assert.equal(cancelled, 1)
reduced = true
await navigate()
assert.equal(calls, 2)
assert.equal(cancelled, 2)
dispose()
console.log('PASS: route animation, replacement cancellation, reduced-motion preference, and cleanup.')