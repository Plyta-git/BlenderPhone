import {createGame} from './engine.js'
import {decode} from './glb.js'
import {signal,channel,roomCode} from './wire.js'

function references(view, ref) {
  return {...view,previous:ref(view.previous),gallery:view.gallery.map(e=>({
    ...e,model:ref(e.model),parts:e.parts?.map(ref)
  }))}
}

export async function room(name, invite, update, error) {
  const code = invite || roomCode()
  if (!/^[A-HJ-NP-Z2-9]{12}$/.test(code)) throw Error('Sprawdź kod pokoju.')
  const game = invite ? null : createGame()
  const guests = new Map(), tickets = new Map(), files = new Map(), pending = new Map()
  let wire, state, status = '', disconnected = false, offset = 0, sampled = false
  let seq = 0, timer, rejectJoin, resolveJoin, joinTimeout, stopped = false
  const now = ()=>Date.now()+offset
  const render = ()=>{ if (!stopped && state) update({...state,now:now(),connection:status,disconnected}) }
  const link = signal(game ? code : null, message=>{
    status = message
    if (invite && !state && message) rejectJoin?.(Error(message))
    render()
  })

  function broadcast() {
    state = game.view('host',now())
    if (state.phase === 'lobby') files.clear()
    render()
    for (const [id,guest] of guests) {
      if (state.phase === 'lobby') guest.sent.clear()
      const queue = new Map()
      function ref(model) {
        if (!model) return null
        if (!files.has(model)) files.set(model,crypto.randomUUID())
        const key = files.get(model)
        if (!guest.sent.has(key)) queue.set(key,model)
        return key
      }
      const view = references(game.view(id,now()),ref)
      function sendFile(key) {
        if (!queue.has(key)) return
        guest.sent.add(key)
        guest.wire.send({key,blob:queue.get(key)})
        queue.delete(key)
      }
      sendFile(view.previous)
      guest.wire.send({view})
      // Send only the work currently on stage. Earlier pieces remain cached.
      const current = view.gallery[view.index]
      if (current) {
        sendFile(current.model)
        current.parts?.forEach(sendFile)
      }
      if (['results','vote'].includes(view.phase)) queue.forEach((_,key)=>sendFile(key))
    }
  }

  function apply(id,action) {
    if (game.tick(now())) broadcast()
    if (action.type === 'submit') {
      if (action.roundId !== state.roundId) throw Error('Ta runda już się skończyła.')
      if (action.model) decode(action.model,state.maxBytes)
    }
    game.act(id,action,now())
    broadcast()
  }

  function accept(conn) {
    if (!game || conn.serialization !== 'json') return conn.close()
    let id, upload
    const timeout = setTimeout(()=>{if (!id) conn.close()},10000)
    const w = channel(conn,msg=>{
      try {
        if (!id) {
          if (typeof msg.ticket !== 'string' || !/^[a-f0-9-]{36}$/.test(msg.ticket)) return w.end()
          const seat = tickets.get(msg.ticket) || crypto.randomUUID()
          if (guests.has(seat)) throw Error('Ten gracz jest już połączony.')
          game.join(seat,msg.name)
          id = seat
          tickets.set(msg.ticket,id)
          guests.set(id,{wire:w,sent:new Set()})
          clearTimeout(timeout)
          broadcast()
        } else if (Number.isFinite(msg.ping)) {
          w.send({pong:msg.ping,time:now()})
        } else if (typeof msg.blob === 'string') {
          upload = msg.blob
        } else {
          const {type,text,target,roundId} = msg.action
          if (!['submit','vote'].includes(type)) throw Error('Niedostępna akcja.')
          const model = upload
          upload = null
          apply(id,{type,text,target,roundId,model})
          w.send({ack:msg.seq})
        }
      } catch(e) {w.send({error:e.message,ack:msg.seq})}
    },()=>{
      clearTimeout(timeout)
      if (!id || stopped) return
      guests.delete(id)
      game.leave(id)
      broadcast()
    })
  }

  let raw
  function receive(msg) {
    if (msg.error && !state) return rejectJoin(Error(msg.error))
    if (msg.ack) {
      const job = pending.get(msg.ack)
      pending.delete(msg.ack)
      if (job) msg.error ? job.reject(Error(msg.error)) : job.resolve()
      return
    }
    if (msg.pong) {
      const delta = Date.now()-msg.pong
      if (delta < 2000) {
        offset = msg.time+Math.round(delta/2)-Date.now()
        sampled = true
      }
      return
    }
    if (msg.blob) {
      if (files.size >= 64) throw Error()
      decode(msg.blob)
      files.set(msg.key,msg.blob)
      if (!raw) return
    } else if (msg.view) {
      raw = msg.view
      if (raw.phase === 'lobby') files.clear()
      if (!sampled) offset = raw.now-Date.now()
    } else return
    state = references(raw,key=>files.get(key)||null)
    state.gallery.forEach((entry,i)=>{
      const source = raw.gallery[i]
      entry.loading = !!((source.model && !entry.model) || source.parts?.some(key=>key && !files.has(key)))
    })
    render()
    resolveJoin()
  }
  function stop() {
    stopped = true
    clearInterval(timer)
    clearTimeout(joinTimeout)
    link.peer.destroy()
    for (const job of pending.values()) job.reject(Error('Pokój zamknięty.'))
    pending.clear()
  }
  try {
    link.peer.on('connection',accept)
    await link.opened
    if (game) {
      game.join('host',name)
      broadcast()
      timer = setInterval(()=>{if (game.tick(now())) broadcast()},100)
    } else {
      const key = 'bp-'+code
      const ticket = sessionStorage.getItem(key) || crypto.randomUUID()
      sessionStorage.setItem(key,ticket)
      await new Promise((resolve,reject)=>{
        resolveJoin = resolve
        rejectJoin = reject
        joinTimeout = setTimeout(()=>reject(Error('Brak połączenia WebRTC. Sprawdź kod i spróbuj innej sieci.')),18000)
        const conn = link.connect(code)
        wire = channel(conn,receive,()=>{
          if (stopped) return
          disconnected = true
          status = 'Utracono połączenie. Odśwież kartę, aby dołączyć ponownie.'
          if (!state) return reject(Error(status))
          clearInterval(timer)
          render()
          error(status)
        })
        conn.on('open',()=>{
          wire.send({name,ticket})
          wire.send({ping:Date.now()})
        })
      })
      clearTimeout(joinTimeout)
      timer = setInterval(()=>wire.send({ping:Date.now()}),4000)
    }
    return {code,stop,now,async act(action) {
      if (disconnected || stopped) throw Error('Utracono połączenie.')
      if (action.type === 'submit') action = {roundId:state.roundId,...action}
      if (game) return apply('host',action)
      const {model,...rest} = action
      if (model) {
        decode(model,state.maxBytes)
        wire.send({blob:model})
      }
      const n = ++seq
      return new Promise((resolve,reject)=>{
        pending.set(n,{resolve,reject})
        wire.send({seq:n,action:rest})
        setTimeout(()=>{
          if (pending.delete(n)) reject(Error('Brak potwierdzenia od gospodarza.'))
        },25000)
      })
    }}
  } catch(e) {stop();throw e}
}
