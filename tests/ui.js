// Browser test against the real UI, game and 3D viewer. Only transport,
// the other player's actions and the timeline are supplied by the harness.
import {chromium} from 'playwright'
import {tetra} from './model.js'
import {MODES} from '../src/engine.js'
import assert from 'node:assert/strict'

const url = process.argv[2] || 'http://127.0.0.1:4173/'
const model = tetra(0.1)
const browser = await chromium.launch({channel:'chrome'})
const errors = []
try {
  const page = await browser.newPage()
  page.on('pageerror', e=>errors.push(e.message))
  page.setDefaultTimeout(4500)
  await page.route('**/src/main.js',route=>route.fulfill({
    contentType:'text/javascript',
    body:`
      import {mount} from './ui.js'
      import {createGame} from './engine.js'
      const game = createGame()
      let now = Date.now()
      const view = ()=>game.view('host',now)
      const paint = ()=>ui.render({...view(),code:'ABCD23EFGH45',link:location.href})
      const ui = mount({
        async create(name) {
          game.join('host',name)
          game.join('guest','Gość')
          paint()
        },
        async act(action) { game.act('host',action,now); paint() }
      })
      window.advance = ms=>{now+=ms; game.tick(now); paint()}
      window.partner = ()=> {
        const {roundId,task}=view()
        game.act('guest', {type:'submit',roundId,...(task==='text'?
          {text:'<b>Model numer dwa</b>'} : {model:'${tetra(.9).toString('base64')}'})},now)
        paint()
      }
      window.view = view
    `
  }))
  const checkWidth = async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const advance = ms=>page.evaluate(ms=>window.advance(ms),ms)
  await page.goto(url)
  await page.waitForSelector('#name')
  for (const [width,height] of [[1366,768],[1024,640],[390,844],[320,640]]) {
    await page.setViewportSize({width,height})
    await checkWidth()
    if(width>900) assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight))
  }
  await page.click('#addon')
  assert.ok(await page.isVisible('#modal a[download]'))
  await page.click('#close')
  await page.fill('#name','Królik łąkowy')
  await page.click('#enter')
  for(const [index,mode] of Object.keys(MODES).entries()) {
    await page.setViewportSize(index%2?{width:390,height:844}:{width:1366,height:768})
    await page.click('[data-mode='+mode+']')
    await page.selectOption('#seconds','30')
    if(mode!=='memory') await page.fill('#topic','<b>Próba</b>')
    await checkWidth()
    await page.click('#start')
    if(mode==='memory') {
      await page.waitForSelector('#viewer canvas')
      await advance(12000)
    }
    const rounds = await page.evaluate(()=>view().rounds)
    for(let n=0;n<rounds;n++) {
      const text = await page.isVisible('#text')
      if(await page.evaluate(()=>Boolean(view().previous))) await page.waitForSelector('#viewer canvas')
      assert.equal(await page.locator('#prompt b').count(),0)
      if(text) await page.fill('#text','Opis <div>11</div>')
      else {
        await page.setInputFiles('#file',{name:'model.glb',mimeType:'model/gltf-binary',buffer:model})
        await advance(8000)
        if(mode==='sabotage') assert.match(await page.innerText('#restriction'),/skróty/)
        await advance(22000)
        assert.match(await page.innerText('#phase'),/20 sekund/)
        assert.ok(await page.evaluate(()=>document.querySelector('#file').files.length===1))
      }
      await checkWidth()
      await page.click('#send button')
      await page.waitForFunction(()=>view().players.find(p=>p.id==='host').submitted)
      await page.evaluate(()=>window.partner())
      if(!text) await advance(20000)
    }
    const count = await page.evaluate(()=>view().gallery.length)
    assert.ok(count>0)
    for(let i=0;i<count;i++) {
      if(await page.isVisible('#viewer')) await page.waitForSelector('#viewer canvas')
      if(await page.isVisible('#compare')) {
        await page.click('#compare')
        await page.click('#compare')
      }
      assert.equal(await page.locator('#quote div, #slideTitle b').count(),0)
      await checkWidth()
      await page.click('#next')
    }
    if(['speed','memory','sabotage'].includes(mode)) {
      await page.click('#vote')
      await advance(45000)
      assert.match(await page.innerText('#finalTitle'),/Gość/)
    }
    await page.click('#again')
    assert.deepEqual(errors,[])
    console.log(MODES[mode], 'UI OK')
  }
} finally { await browser.close() }
