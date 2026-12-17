import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {createInterface} from 'node:readline'

const child = spawn(process.env.BLENDER || 'blender', [
  '--background', '--factory-startup', '--disable-autoexec',
  '--python-exit-code', '1', '--python', 'addon/test_browser.py'
],{windowsHide:true})
child.stderr.pipe(process.stderr)
const exit = once(child, 'close')
const browser = await chromium.launch({channel:'chrome'})
try {
  const page = await browser.newPage()
  await page.goto(process.env.TEST_URL || 'http://127.0.0.1:4173/src/wire.js')
  let passed = false
  for await (const line of createInterface({input:child.stdout})) {
    if (line === 'PASS') passed = true
    if (!line.startsWith('PAIR ')) continue
    const result = await page.evaluate(async token => {
      const {pair} = await import(new URL('./pair.js', location.href).href)
      const {createGame} = await import(new URL('./engine.js', location.href).href)
      const {decode} = await import(new URL('./glb.js', location.href).href)
      const game = createGame()
      game.join('host','Test')
      const start = Date.now()
      const read = () => {
        game.tick(Date.now())
        return game.view('host',Date.now())
      }
      const submits = [], errors = []
      const disconnect = await pair(token, read, action => {
        const elapsed = Date.now() - start
        const bytes = decode(action.model).byteLength
        game.act('host',action,Date.now())
        submits.push({elapsed,bytes})
      }, message => errors.push(message), () => errors.push('lost'))
      game.act('host',{type:'configure',seconds:30},start)
      game.act('host',{type:'start'},start)
      while (Date.now() - start < 55000 && read().phase !== 'gallery' && !errors.length)
        await new Promise(resolve => setTimeout(resolve,200))
      await new Promise(resolve => setTimeout(resolve,1400))
      await disconnect()
      return {phase:read().phase,submits,errors}
    },line.slice(5))
    console.log(result)
    assert.deepEqual(result.errors,[])
    assert.equal(result.phase,'gallery')
    assert.equal(result.submits.length,1)
    assert.ok(result.submits[0].elapsed >= 50000)
  }
  assert.equal((await exit)[0],0)
  assert.ok(passed)
  console.log('PASS: Chrome ↔ Blender, 30 + 20 s real time, one automatic GLB in gallery')
} finally {
  await browser.close()
  if (child.exitCode === null) child.kill()
}
