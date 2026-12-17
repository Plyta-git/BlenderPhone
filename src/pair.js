export async function pair(token, read, submit, error, lost) {
  const match = /^(\d{5})-([a-f0-9]{32})$/i.exec(token.trim())
  if (!match || +match[1] < 38471 || +match[1] >= 38571) throw Error('Wklej cały kod z panelu BlenderPhone.')
  const session = crypto.randomUUID()
  let stopped = false, timer, loaded, lastError, failures = 0, sending
  async function post(data) {
    const response = await fetch('http://127.0.0.1:'+match[1]+'/sync',{
      method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+match[2]},
      body:JSON.stringify({session,...data}),signal:AbortSignal.timeout(data.disconnect ? 1200 : 12000)
    })
    if (!response.ok) throw Error('Sprawdź kod dodatku.')
    return response.json()
  }
  async function disconnect() {
    stopped = true
    clearTimeout(timer)
    await post({disconnect:true}).catch(()=>{})
  }
  async function sync(first) {
    const s = read()
    if (!s || s.disconnected) return disconnect()
    const {roundId,mode,phase,task,prompt,restrictions,maxBytes} = s
    const submitted = s.players.find(p=>p.id === s.me)?.submitted || false
    const remaining = Math.round(s.deadline-s.now)
    const previous = loaded !== roundId && ['evolution','pipeline'].includes(mode) ? s.previous : undefined
    try {
      const result = await post({roundId,mode,phase,task,prompt,restrictions,maxBytes,submitted,remaining,previous})
      if (stopped) return
      if (result.error && first && !result.loaded) throw Error(result.error)
      if (result.error && result.error !== lastError) error(result.error)
      lastError = result.error
      failures = 0
      if (result.loaded) loaded = result.loaded
      if (result.model && result.roundId === roundId && !submitted && task === 'model' && sending !== roundId &&
          read()?.roundId === roundId) {
        sending = roundId
        Promise.resolve().then(()=>submit({type:'submit',model:result.model,roundId})).catch(e=>{
          error(e.message)
          setTimeout(()=>{if (sending === roundId) sending = null},3000)
        })
      }
    } catch(e) {
      if (stopped) return
      if (first) throw Error(e instanceof TypeError ? 'Włącz dodatek i zezwól przeglądarce na dostęp do sieci lokalnej.' : e.message)
      if (++failures >= 3) {
        lost()
        error('Utracono połączenie z Blenderem. Połącz ponownie.')
        return
      }
    }
    if (!stopped) timer = setTimeout(()=>sync(false),600)
  }
  await sync(true)
  return disconnect
}
