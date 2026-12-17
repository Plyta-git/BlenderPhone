import {mount} from './ui.js'
import {room} from './room.js'
import {pair} from './pair.js'

let active, state, disconnect
function read() {return active && state ? {...state,now:active.now()} : null}
function paint() {
  const view = read()
  ui.render(view && {...view,code:active.code,link:location.href,paired:!!disconnect})
}
async function unpair() {
  const close = disconnect
  disconnect = null
  paint()
  await close?.()
}
async function enter(name,code) {
  active = await room(name,code,s=>{
    state = s
    if (s.disconnected) unpair()
    else if (active) paint()
  },ui.error)
  history.replaceState(null,'','#'+active.code)
  paint()
}
const api = {
  invite:location.hash.slice(1).toUpperCase(),
  async create(name){return enter(name)},
  async join(name,code){return enter(name,code.trim().toUpperCase())},
  async act(action){return active.act(action)},
  async pair(token) {
    const current = active
    const close = await pair(token,read,a=>current.act(a),ui.error,()=>{disconnect = null;paint()})
    if (active !== current || state.disconnected) return close()
    disconnect = close
    paint()
  },
  unpair,
  async exit() {
    active.stop()
    active = state = null
    api.invite = ''
    history.replaceState(null,'',location.pathname)
    await unpair()
  }
}
const ui = mount(api)
window.addEventListener('pagehide',()=>{active?.stop();disconnect?.()})
window.addEventListener('beforeunload',event=>{
  if (state?.me === 'host' && state.players.length > 1) {
    event.preventDefault()
    event.returnValue = true
  }
})
