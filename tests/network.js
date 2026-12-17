// Real RTC data channels. Advance only the game's clock to test long games.
import {chromium} from 'playwright'
import {tetra} from './model.js'
import {MODES} from '../src/engine.js'
import assert from 'node:assert/strict'
const browser = await chromium.launch({channel:'chrome'})
const url = new URL('./src/room.js',process.argv[2] || 'http://127.0.0.1:4173/').href
try {
  const pages = await Promise.all([0,1,2].map(async ()=>{
    const p = await browser.newPage()
    p.setDefaultTimeout(15000)
    await p.goto(url)
    p.on('pageerror',console.error)
    return p
  }))
  const all = fn=>Promise.all(pages.map(fn))
  const enter = (p,name,code)=>p.evaluate(async({name,code})=>{
    const {room} = await import(location.href)
    const real = Date.now
    window.offset = 0
    Date.now = ()=>real()+window.offset
    window.r = await room(name,code,s=>window.s=s,console.error)
    return r.code
  },{name,code})
  const [host,b,c]=pages
  const code = await enter(host,'A')
  await enter(b,'B',code)
  await enter(c,'C',code)
  const wait = phase=>all(p=>p.waitForFunction(phase=>s.phase===phase,phase))
  const act = (p,a)=>p.evaluate(a=>r.act(a),a)
  const advance = ms=>all(p=>p.evaluate(ms=>window.offset+=ms,ms))
  const models=[0,.5,1].map(n=>tetra(n).toString('base64'))
  for (const mode of Object.keys(MODES)) {
    await act(host,{type:'configure',seconds:30,mode})
    await act(host,{type:'start'})
    if (mode==='memory') {
      await wait('preview')
      await advance(12000)
    }
    const rounds = await host.evaluate(()=>s.rounds)
    for (let i=1;i<=rounds;i++) {
      await all(p=>p.waitForFunction(i=>s.phase==='play' && s.round===i,i))
      const task = await host.evaluate(()=>s.task)
      if (i>1 && (mode!=='telephone' || task==='text')) {
        const previous=await all(p=>p.evaluate(()=>s.previous))
        assert.deepEqual(previous,[models[2],models[0],models[1]])
      }
      if(mode==='sabotage') {
        await advance(8000)
        await all(p=>p.waitForFunction(()=>s.restrictions.length>0))
      }
      await all((p,j)=>act(p,task==='model'?{type:'submit',model:models[j]}:{type:'submit',text:'Kot '+j}))
      if(task==='model') {
        await advance(mode==='sabotage'?22000:30000)
        await wait('grace')
        await advance(20000)
      }
    }
    await wait('gallery')
    const count=await host.evaluate(()=>s.gallery.length)
    for(let i=0;i<count;i++) {
      await all(p=>p.waitForFunction(i=>s.index===i && !s.gallery[i].loading,i))
      const slides = await all(p=>p.evaluate(()=>{
        const {loading,...entry}=s.gallery[s.index]
        return JSON.stringify(entry)
      }))
      assert.equal(slides[1],slides[0])
      assert.equal(slides[2],slides[0])
      await act(host,{type:'next'})
    }
    if (['speed','memory','sabotage'].includes(mode)) {
      await wait('vote')
      const seats = await host.evaluate(()=>s.players.map(p=>p.id))
      await all((p,i)=>act(p,{type:'vote',target:seats[(i+1)%3]}))
    }
    await wait('results')
    console.log(mode,rounds,'rounds,',count,'slides OK')
    await act(host,{type:'reset'})
    await wait('lobby')
  }
} finally {await browser.close()}
