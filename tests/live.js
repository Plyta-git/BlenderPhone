import {chromium} from 'playwright'
import {tetra} from './model.js'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const url = process.argv[2] || 'http://127.0.0.1:4173/'
const browser=await chromium.launch({channel:'chrome'})
const pages=[], errors=[]
try {
  await mkdir('.local',{recursive:true})
  const page = async (target,name)=>{
    const p=await browser.newPage({viewport:{width:1366,height:768}})
    pages.push(p)
    p.on('pageerror',err=>errors.push(err.message))
    p.setDefaultTimeout(22000)
    await p.goto(target)
    await p.fill('#name',name)
    if (pages.length===1) await p.screenshot({path:'.local/home.png'})
    await p.click('#enter')
    await p.waitForSelector('#roomCode')
    return p
  }
  const host=await page(url,'Kiwi')
  const guest=await page(host.url(),'Mango')
  await host.waitForSelector('#players li:nth-child(2)')
  await host.selectOption('#seconds','30')
  await host.fill('#topic','Kosmiczna piramida')
  await host.click('#start')
  const start=Date.now()
  console.log('Opened two contexts, joined via invite, started round')
  for (const [i,p] of pages.entries()) {
    await p.waitForSelector('#file')
    assert.match(await p.textContent('#prompt'),/Kosmiczna piramida/)
    await p.setInputFiles('#file',{name:'toy.glb',mimeType:'model/gltf-binary',buffer:tetra(i)})
    await p.click('#send button')
  }
  await guest.waitForSelector('#author',{timeout:61000})
  const elapsed=Date.now()-start
  console.log('Gallery after',elapsed,'ms')
  assert.ok(elapsed>49000 && elapsed<60000)
  await guest.waitForSelector('#viewer canvas')
  await guest.waitForTimeout(500)
  await guest.screenshot({path:'.local/gallery.png'})
  await host.click('#next')
  await guest.waitForSelector('#viewer canvas')
  await host.click('#next')
  for (const p of pages) await p.click('#vote')
  for (const p of pages) {
    await p.waitForSelector('#scores')
    console.log(await p.textContent('#scores'))
  }
  await host.click('#again')
  await guest.waitForSelector('#roomCode')
  assert.deepEqual(errors,[])
  console.log('Speed Modeling OK')
} catch(e) {
  console.error(errors)
  for(const p of pages) console.error((await p.innerText('body')).replace(/[A-Z2-9]{12}/g,'[room]'))
  throw e
} finally {await browser.close()}
