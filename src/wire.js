import {Peer} from '../vendor/peer.js'
import {MAX} from './glb.js'

export const roomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(12)),
  b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b%32]).join('')
const prefix = 'blenderphone-v1-'

// Keep each SCTP message small. Limit queued bytes so a gallery doesn't fill
// the browser's data channel buffer or hold up timers on the host.
export function channel(conn, receive, closed) {
  let chunks = [], size = 0, queue = [], draining = false, done = false
  function end() {
    if (done) return
    done = true
    queue = []
    closed()
    conn.close()
  }
  conn.on('close',end)
  conn.on('error',end)
  conn.on('data', frame => {
    try {
      if (typeof frame !== 'string' || (size += frame.length) > MAX*4/3 + 131072) return end()
      chunks.push(frame.slice(1))
      if (frame[0] === '.') {
        const message = JSON.parse(chunks.join(''))
        chunks = []
        size = 0
        receive(message)
      }
    } catch {end()}
  })
  function drain() {
    if (done) return
    while (queue.length) {
      if (conn.dataChannel.bufferedAmount > 512*1024 || conn.bufferSize) {
        setTimeout(drain,12)
        return
      }
      const head = queue[0]
      const next = head.i + head.step
      const final = next >= head.s.length
      conn.send((final ? '.' : '+') + head.s.slice(head.i,next))
      if (final) queue.shift()
      else head.i = next
    }
    draining = false
  }
  return {
    send(message) {
      if (done || !conn.open) return
      queue.push({s:JSON.stringify(message),i:0,step:message.blob ? 12000 : 2200})
      if (!draining) {
        draining = true
        drain()
      }
    },
    end
  }
}

export function signal(code, onStatus) {
  // Public signalling only. No account, metered TURN or hosted model storage.
  const peer = new Peer(code ? prefix+code : crypto.randomUUID(), {
    config:{iceServers:[{urls:'stun:stun.l.google.com:19302'}]}
  })
  let ready = false
  const opened = new Promise((resolve,reject)=>{
    const timer = setTimeout(()=>reject(Error('Brak odpowiedzi PeerJS. Sprawdź sieć i spróbuj ponownie.')),12000)
    peer.on('open',()=>{
      ready = true
      clearTimeout(timer)
      onStatus('')
      resolve()
    })
    peer.on('error', e=>{
      if (!ready) {
        clearTimeout(timer)
        reject(Error('Sygnalizacja PeerJS jest niedostępna. Spróbuj ponownie.'))
      } else if (e.type === 'peer-unavailable') onStatus('Nie znaleziono pokoju. Sprawdź kod.')
    })
    peer.on('disconnected',()=>{
      if (!ready || peer.destroyed) return
      onStatus('Sygnalizacja niedostępna. Nowe osoby mogą mieć problem z dołączeniem.')
      setTimeout(()=>{if (!peer.destroyed && peer.disconnected) peer.reconnect()},3500)
    })
  })
  return {peer, opened, connect:code=>peer.connect(prefix+code,{serialization:'json',reliable:true})}
}
