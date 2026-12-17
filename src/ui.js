import { MODES } from './engine.js'
import { show } from './viewer.js'

const descriptions = {
  speed: 'Jeden temat dla wszystkich. Modeluj na czas i zagłosuj na najlepszą pracę.',
  telephone: 'Opisz model, potem wymodeluj cudzy opis. W finale zobaczysz, co wyszło z każdej historii.',
  evolution: 'Rozwijaj model poprzedniej osoby. Na koniec porównajcie wszystkie wersje.',
  frankenstein: 'Każdy buduje inny fragment postaci. W finale połączymy je od stóp do głowy.',
  memory: 'Masz 12 sekund na obejrzenie obiektu. Odtwórz go z pamięci i zagłosuj.',
  sabotage: 'Modeluj na czas, gdy dodatek blokuje kolejne skróty w widoku 3D. Na koniec głosowanie.',
  pipeline: 'Przekazujcie sobie sceny. Najpierw bryła, potem materiały, światło i prezentacja.'
}
const paths = {
  speed:'M13.5 2 4 14h7l-1 8 10-13h-7.5z',
  telephone:'M4 3h4l2 5-2.6 2.4a15 15 0 0 0 6.2 6.2L16 14l5 2v4q0 2-3 1A20 20 0 0 1 3 6q-.6-3 1-3z',
  evolution:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  frankenstein:'M4 9V6Q4 3 7 3h10q3 0 3 3v12q0 3-3 3H7q-3 0-3-3zM4 8h16M9 6v4m4-4v4M8 13v1m8-1v1m-6 3h4m-13-3h3m16 0h3',
  memory:'M12 3.8A4 4 0 0 0 5 6a4 4 0 0 0-2 6 4 4 0 0 0 2 6 4 4 0 0 0 7 2 4 4 0 0 0 7-2 4 4 0 0 0 2-6 4 4 0 0 0-2-6 4 4 0 0 0-7-2.2V20M8 8q0 4 4 4m4-4q0 4-4 4M5 18q0-3 3-3m11 3q0-3-3-3',
  sabotage:'M14 8l2-2 3 3-2 2A7.6 7.6 0 1 1 14 8ZM6 14q0-2 2-3m10-8 1-2m2 5 2-1M14 3l-1-2',
  pipeline:'M2 3h7v7H2zM15 14h7v7h-7zM12 6h6v4M5 13v5h6M9 16l2 2-2 2',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3h.01',
  plug:'M9 3v5m6-5v5M5 8h14M7 8v4a5 5 0 0 0 10 0V8m-5 9v4',
  users:'M14 21v-1a6 6 0 0 0-12 0v1M8 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 4a3.6 3.6 0 0 1 0 7m1 4q5 1 5 6',
  user:'M20 21a8 7 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8',
  plus:'M4 12h16M12 4v16', right:'M4 12h16m-7-7 7 7-7 7', left:'M20 12H4m7 7-7-7 7-7',
  exit:'M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5', x:'M5 5l14 14m0-14L5 19',
  copy:'M8 8h13v13H8zM15 5V3H3v12h2', check:'M3 13l6 6L21 5',
  download:'M4 16v5h16v-5M12 3v12m-5-5 5 5 5-5',
  upload:'M4 16v5h16v-5M12 16V3m-5 5 5-5 5 5',
  rotate:'M9 16q-7-1-7-5c0-6 20-6 20 0q0 4-8 5m3-4-4 4 4 4',
  clock:'M12 22a9 9 0 1 1 0-18 9 9 0 1 1 0 18M9 1h6m-3 7v5l3 2'
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
const $ = id => document.getElementById(id)
const put = (id, value) => {
  if ($(id) && $(id).textContent !== value) $(id).textContent = value
}
const duration = s => [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')
const bytesLabel = n => (Math.floor(n/1048576*100)/100).toLocaleString('pl-PL')+' MiB'
const modePicker = () => `<div class="modes" role="group" aria-label="Tryb gry">
  ${Object.entries(MODES).map(([id,name])=>`<button data-mode="${id}">${icon(id)}<span>${name}</span></button>`).join('')}
</div>`
const scope = `<p class="notice"><b>20 sekund po czasie</b> dodatek automatycznie wyśle do pokoju model z osobnej sceny gry, jeśli jeszcze nic nie wysłano. Obejmuje widoczne siatki i krzywe po modyfikatorach, podstawowe kolory i światła. Pomija tekstury, nazwy obiektów i pliki źródłowe.</p>`
const download = `<a class="button" download href="./BlenderPhone.zip">${icon('download')} Pobierz BlenderPhone.zip</a>`

function readModel(file) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Nie udało się odczytać pliku.'))
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.readAsDataURL(file)
  })
}

export function mount(api) {
  let state, key, dispose, notification, selected = 'speed', joining = !!api.invite
  let clockOffset = 0, choice = 0
  const root = $('root'), modal = $('modal')
  const host = () => state.me === 'host'
  const self = () => state.players.find(p=>p.id === state.me)
  function message(text, success=false) {
    const box = modal.open ? $('modalStatus') : $('toast')
    box.classList.toggle('success',success)
    box.textContent = text
    box.hidden = false
    clearTimeout(notification)
    notification = setTimeout(()=>box.hidden=true,7000)
  }
  // Promise failures stay in the current dialog so a player can correct input.
  function click(id, fn, event='onclick') {
    const el = typeof id === 'string' ? $(id) : id
    if (!el) return
    el[event] = async e => {
      if(event==='onsubmit') e.preventDefault()
      const control = e.submitter || el
      if(control.disabled) return
      control.disabled = true
      try { await fn(e) }
      catch (err) { message(err.message || 'Nie udało się wykonać tej czynności.') }
      finally { if(control.isConnected) control.disabled = false }
    }
  }
  function dialog(title, body) {
    $('toast').hidden = true
    modal.innerHTML = `<div class="row"><h2 id="modalHeading">${title}</h2><button class="flat" id="close" aria-label="Zamknij">${icon('x')}</button></div>
      ${body}<div hidden id="modalStatus" role="alert"></div>`
    click('close',()=>modal.close())
    modal.showModal()
  }
  function confirmAction(title, text, label, fn) {
    dialog(title,`<p>${text}</p><div class="row"><button id="cancel">Anuluj</button><button class="primary" id="confirm">${label}</button></div>`)
    click('cancel',()=>modal.close())
    click('confirm',async()=>{await fn(); modal.close()})
  }
  $('help').innerHTML = icon('help') + '<span>Jak grać?</span>'
  click('help',()=>dialog('Jak grać?',`
    <ol>
      <li><b>Załóż pokój</b> i skopiuj link dla znajomych. Możesz też zrobić próbę solo. Jako gospodarz zostaw kartę otwartą do końca gry.</li>
      <li><b>Połącz dodatek</b> lub ręcznie wyślij plik GLB. Graj tylko z zaufanymi osobami. Prace trafiają do uczestników przez połączenie bezpośrednie.</li>
      <li><b>Wybierz tryb i czas.</b> Gospodarz rozpoczyna grę. Każdy dostaje zadanie. Po czasie na modelowanie masz jeszcze 20 sekund na poprawki.</li>
      <li><b>Obejrzyjcie finał.</b> Gospodarz zmienia slajdy. W trybach konkursowych z co najmniej dwiema pracami każdy może zagłosować na cudzą pracę.</li>
    </ol>${scope}${download}`))
  click('addon',()=>{
    if(state?.paired) return confirmAction('Rozłączyć dodatek?', 'Automatyczna wysyłka przestanie działać. Nadal możesz wysłać GLB ręcznie.', 'Rozłącz', ()=>api.unpair())
    dialog('Dodatek do Blendera',`
      ${download}
      <ol>
        <li>W Blenderze 4.3+ otwórz <b>Edycja → Preferencje → Dodatki → ▼ → Instaluj z dysku…</b> Wybierz ZIP i włącz dodatek.</li>
        <li>Otwórz pusty projekt. W widoku 3D wybierz <b>N → BlenderPhone → Włącz i kopiuj kod</b>.</li>
        <li>W pokoju gry wklej kod dodatku. Pozwól przeglądarce na dostęp do sieci lokalnej. Zostaw kartę gry otwartą.</li>
      </ol>${scope}
      ${state ? `<form id="pairing"><label for="token">Kod dodatku</label>
        <input id="token" autocomplete="off" type="password" placeholder="Wklej kod z Blendera" required>
        <button class="primary">${icon('plug')} Połącz i włącz automatyczną wysyłkę</button></form>`
      : '<p>Wejdź do pokoju, by połączyć dodatek.</p>'}`)
    click('pairing', async()=>{await api.pair($('token').value.trim());modal.close();message('Połączono z Blenderem.',true)}, 'onsubmit')
  })
  $('exit').innerHTML = icon('exit')
  click('exit',()=>confirmAction('Wyjść z pokoju?',host()?'To zakończy grę wszystkim uczestnikom i zamknie pokój.':'Stracisz dostęp do bieżącej rozgrywki.', 'Wyjdź', ()=>api.exit()))

  function select(id, locked=false) {
    put('description',descriptions[id])
    root.querySelectorAll('[data-mode]').forEach(button=>{
      button.setAttribute('aria-pressed',String(id===button.dataset.mode))
      button.disabled = locked
      if(!locked) click(button,async()=>{
        selected = button.dataset.mode
        if(state) await configure(selected)
        else select(selected)
      })
    })
  }
  function viewport(options) {
    try { dispose = show($('viewer'),options) }
    catch { put('viewer','Nie udało się włączyć podglądu 3D. Sprawdź obsługę WebGL.') }
  }

  function home() {
    root.innerHTML = `
      <section class="hero">
        <div class="intro">
          <div class="tag">${icon('users')} 2–8 osób <i></i> Gra imprezowa 3D</div>
          <h1>Modeluj.<br><em>Podaj dalej.</em></h1>
          <form id="entry">
            <label class="field">${icon('user')}<input id="name" required minlength="1" maxlength="22" autocomplete="nickname" aria-label="Twój nick" placeholder="Twój nick"></label>
            <label class="field" id="codeField">${icon('users')}<input id="code" autocomplete="off" placeholder="Kod lub link do pokoju" aria-label="Kod lub link do pokoju"></label>
            <div class="actions">
              <button id="enter" class="primary"></button>
              <button type="button" id="switch"></button>
            </div>
            <div id="pending" role="status"></div>
          </form>
        </div>
        <div class="stage">
          <div class="grid"></div><div class="orbit"></div><div id="viewer"></div>
          <span class="drag">${icon('rotate')} Przeciągnij, by obrócić</span>
        </div>
      </section>
      <section class="catalog">
        <div class="row"><h2>Tryby gry</h2><p id="description" aria-live="polite"></p></div>
        ${modePicker()}
      </section>`
    $('code').value = api.invite || ''
    function toggle() {
      $('codeField').hidden = !joining
      $('code').required = joining
      $('enter').innerHTML = joining ? 'Dołącz do pokoju '+icon('right') : icon('plus')+' Stwórz pokój'
      $('switch').innerHTML = joining ? icon('left')+' Wróć' : 'Dołącz '+icon('right')
    }
    toggle()
    click('switch',()=>{joining=!joining;toggle();$(joining?'code':'name').focus()})
    click('entry', async()=>{
      const name = $('name').value.trim()
      if(!name) throw new Error('Wpisz swój nick.')
      const code = $('code').value.split('#').at(-1).trim().toUpperCase()
      if(joining && !code) throw new Error('Wklej link lub kod pokoju.')
      put('pending',joining?'Łączenie z pokojem…':'Tworzenie pokoju…')
      $('switch').disabled = true
      try {
        if(joining) await api.join(name,code)
        else {
          await api.create(name)
          if(selected!=='speed') await api.act({type:'configure',mode:selected,seconds:300,topic:''})
        }
      } finally {
        if($('switch')) $('switch').disabled = false
        put('pending','')
      }
    },'onsubmit')
    select(selected)
    viewport({})
  }

  function configure(mode=state.mode) {
    return api.act({type:'configure',mode,seconds:Number($('seconds').value),topic:$('topic').value.trim()})
  }
  function lobby() {
    root.innerHTML = `
      <div class="room-heading row">
        <h1>Pokój gry</h1>
        <div class="actions"><strong class="code" id="roomCode"></strong>
          <button id="copy">${icon('copy')} Kopiuj link</button></div>
      </div>
      <section class="layout">
        <article class="card">
          <h2>${host()?'Wybierz tryb':'Tryb gry'}</h2>
          ${modePicker()}
          <p id="description" aria-live="polite"></p>
          <div class="settings">
            <label>Czas modelowania
              <select id="seconds">
                ${[30,60,120,180,300,480,600,900,1200,1800].map(t=>`<option value="${t}">${duration(t)}</option>`).join('')}
              </select>
            </label>
            <label id="topicLabel">Temat <input id="topic" placeholder="Losowy" maxlength="100"></label>
          </div>
          <p id="limit"></p>
          ${host()?'<button id="start" class="primary wide"></button>':'<p class="wait">Czekamy, aż gospodarz rozpocznie grę…</p>'}
        </article>
        <aside>
          <article class="card"><h2 id="count"></h2><ul id="players"></ul></article>
          <article class="card pair-card"><button id="pairButton" class="wide"></button>${scope}</article>
        </aside>
      </section>`
    put('roomCode',state.code)
    click('copy',async()=>{
      try { await navigator.clipboard.writeText(state.link);message('Skopiowano link do pokoju.',true) }
      catch { dialog('Skopiuj link', '<input id="manualCopy" readonly>');$('manualCopy').value=state.link;$('manualCopy').select() }
    })
    $('seconds').disabled = $('topic').disabled = !host()
    $('seconds').value = state.seconds
    $('topic').value = state.topic
    if(host()) {
      click('seconds',()=>configure(),'onchange')
      click('topic',()=>configure(),'onchange')
    }
    click('pairButton',()=>$('addon').click())
    click('start',async()=>{await configure();await api.act({type:'start'})})
  }

  function roster() {
    if (!$('players')) return
    const list = state.players
    put('count',`Gracze · ${list.length}/8`)
    const signature = JSON.stringify(list)
    if($('players').dataset.roster === signature) return
    $('players').dataset.roster = signature
    $('players').replaceChildren(...list.map(p=>{
      const li = document.createElement('li')
      li.innerHTML = '<strong></strong><span></span><small></small>'
      li.firstChild.textContent = p.name.charAt(0).toUpperCase()
      li.children[1].textContent = p.name + (p.id===state.me ? ' (Ty)' : '')
      li.lastChild.textContent = !p.online?'Offline': p.submitted?'Wysłano':p.id==='host'?'Gospodarz':''
      li.classList.toggle('submitted',p.online && p.submitted)
      return li
    }))
  }
  function lobbyUpdate() {
    select(state.mode,!host())
    if(!host()) {
      $('seconds').value=state.seconds
      $('topic').value=state.topic
    }
    $('topicLabel').hidden=state.mode==='memory'
    put('limit',`Liczba rund: ${state.rounds} · Limit pliku GLB: ${bytesLabel(state.maxBytes)}`)
    if(host()) $('start').innerHTML = (state.players.length===1?'Rozpocznij próbę solo':'Rozpocznij grę')+' '+icon('right')
    $('pairButton').innerHTML = icon(state.paired?'check':'plug')+(state.paired?'Blender połączony':'Połącz Blender')
  }
  const timer = '<div id="clock"><small id="timerLabel"></small><b id="time" role="timer"></b></div>'
  const quit = () => host()?'<button id="reset" class="flat">Przerwij grę</button>':''
  function interrupt() {
    click('reset',()=>confirmAction('Przerwać grę?', 'Rozgrywka skończy się dla wszystkich. Wrócicie do pokoju bez prac z tej gry.', 'Przerwij', ()=>api.act({type:'reset'})))
  }
  function round() {
    const {mode,task,roundId,previous,memory} = state
    const visual = previous || memory!=null
    const model = task==='model'
    root.innerHTML = `
      <div class="room-heading row">
        <div>
          <div class="tag">${icon(mode)} ${MODES[mode]} <i></i> Runda ${Number(state.round)}/${Number(state.rounds)}</div>
          <h1 id="phase" aria-live="polite"></h1>
        </div>${timer}
      </div>
      <section class="layout">
        <article class="card task">
          <h2 id="prompt"></h2>
          ${visual?'<div class="frame" id="viewer"></div>':''}
          ${model && previous?'<button id="download">'+icon('download')+' Pobierz poprzedni GLB</button>':''}
          <div id="restriction" role="alert"></div>
          <div id="status" role="status"></div>
          ${task==='text'?`<form id="send"><textarea id="text" maxlength="180" rows="3" placeholder="Twój opis" aria-label="Twój opis" required></textarea><button class="primary">Wyślij opis ${icon('right')}</button></form>`:''}
          ${model?`<form id="send"><label for="file">Ręczna wysyłka GLB do ${bytesLabel(state.maxBytes)}</label>
            <input id="file" type="file" accept=".glb" required><button class="primary">${icon('upload')} Wyślij model</button></form>`:''}
        </article>
        <aside><article class="card"><h2 id="count"></h2><ul id="players"></ul></article>${quit()}</aside>
      </section>`
    put('prompt',state.prompt)
    if(visual) viewport({model:previous,memory})
    click('download',()=> {
      const link = document.createElement('a')
      link.href='data:model/gltf-binary;base64,'+previous
      link.download='BlenderPhone.glb'
      link.click()
    })
    click('send',async()=>{
      if(!model) return api.act({type:'submit',roundId,text:$('text').value})
      const file=$('file').files[0]
      if(!file?.name.toLowerCase().endsWith('.glb')) throw new Error('Wybierz plik z rozszerzeniem .glb.')
      if(file.size>state.maxBytes) throw new Error('Plik jest zbyt duży.')
      put('status','Przesyłanie modelu…')
      try {
        const data = await readModel(file)
        if(state?.roundId===roundId) await api.act({type:'submit',roundId,model:data})
      } finally { if(state?.roundId===roundId && $('send')) roundUpdate() }
    },'onsubmit')
    interrupt()
  }
  function roundUpdate() {
    const sent = self().submitted
    const {phase,restrictions,task,paired} = state
    put('phase',phase==='preview'?'Zapamiętaj model':phase==='collect'?'Odbieranie prac':phase==='grace'?'Ostatnie 20 sekund!':task==='text'?'Czas na opis':'Czas na model')
    if($('send')) $('send').hidden=sent||phase==='collect'
    const shortcuts = {undo:'cofanie (Ctrl+Z)',duplicate:'duplikowanie (Shift+D)',scale:'skalowanie (S)',extrude:'wyciąganie (E)'}
    put('restriction',restrictions.length?'Zablokowane skróty w widoku 3D — '+restrictions.map(r=>shortcuts[r]).join(', ')+(!paired?' · Dodatek rozłączony, pomiń te skróty samodzielnie.':''):'')
    put('status',sent?'✓ Wysłano. Czekamy na koniec rundy.':task!=='model'?'':phase==='collect'?'Czas minął. Czekamy na przesłanie modeli.':
      phase==='grace'?(paired?'Za chwilę dodatek wyśle model automatycznie.':'Wyślij plik, zanim skończy się odliczanie.'):
      paired?'Dodatek wyśle model 20 sekund po czasie. Możesz wysłać go wcześniej.':'Połącz dodatek lub wyślij plik z dysku. Wybierz ostateczną wersję.')
  }

  function updateTime() {
    if(!state || !$('time')) return
    const extra = state.phase==='grace'?20000:state.phase==='collect'?45000:0
    const remaining = Math.max(0, Math.ceil((state.deadline + extra - Date.now() - clockOffset)/1000))
    $('clock').classList.toggle('urgent',remaining<=10 || state.phase==='grace')
    put('timerLabel',state.phase==='collect'?'Transfer':state.phase==='grace'?'Do wysyłki':'Pozostało')
    put('time',duration(remaining))
  }
  setInterval(updateTime,150)


  function finale(i) {
    const {phase,gallery,players,me,voted,memory,mode} = state
    const synced = phase==='gallery'
    const voting = phase==='vote'
    const results = phase==='results'
    const contest = ['speed','memory','sabotage'].includes(mode) && players.filter(p=>p.submitted).length>=2
    const last = i===gallery.length-1
    const item = gallery[i]
    const visual = item.model || item.parts?.some(Boolean)
    const winners = players.filter(p=>p.winner)
    root.innerHTML = `
      <div class="room-heading row">
        <h1>${synced?'Wspólny pokaz':voting?'Głosowanie':contest?'Wyniki':'Koniec gry'}</h1>
        ${voting?timer:`<div class="tag">${icon(mode)} ${MODES[mode]}</div>`}
      </div>
      <section class="layout">
        <article class="card task">
          <div class="row"><small id="author"></small><small>${Number(i)+1} / ${gallery.length}</small></div>
          <h2 id="slideTitle"></h2>
          ${item.loading?'<div class="quote" role="status">Pobieranie…</div>':visual?'<div id="viewer" class="frame"></div>':'<div class="quote" id="quote"></div>'}
          <div class="row slides">
            ${!synced||host()?`<button id="back" aria-label="Poprzednia praca" ${!i?'disabled':''}>${icon('left')}</button>`:''}
            ${memory!=null && visual?'<button id="compare">Pokaż wzór</button>':''}
            ${!synced||host()?`<button id="next" class="primary" ${last&&!synced?'disabled':''}>${last&&synced?(contest?'Głosowanie':'Zakończ pokaz'):'Dalej'} ${icon('right')}</button>`:''}
          </div>
        </article>
        <aside>
          <article class="card">
            <h2 id="finalTitle"></h2>
            <p id="finalText"></p>
            ${voting&&!voted?'<button class="primary wide" id="vote">Oddaj głos</button>':''}
            ${results&&contest?'<ul id="scores"></ul>':''}
            ${results&&host()?'<button class="primary wide" id="again">Wróć do pokoju</button>':''}
          </article>
          ${results?'':quit()}
        </aside>
      </section>`
    put('author',item.author)
    put('slideTitle',item.title)
    put('quote',item.text)
    if(!item.loading && visual) viewport({model:item.model,parts:item.parts})
    let compare = false
    click('compare',()=>{
      compare=!compare
      dispose?.()
      viewport(compare?{memory}:{model:item.model})
      put('compare',compare?'Wróć do pracy':'Pokaż wzór')
    })
    if(synced) {
      put('finalTitle','Pokaz na żywo')
      put('finalText',host()?'Wszyscy widzą wybraną pracę. Przełączaj slajdy dla całej grupy.':'Gospodarz przełącza prace. Modele 3D możesz obracać samodzielnie.')
    } else if(voting) {
      const eligible = item.playerId!==me && item.model
      put('finalTitle',voted?'Głos zapisany':'Wybierz pracę')
      put('finalText',voted?'Przeglądaj prace w oczekiwaniu na wyniki.':item.playerId===me?'To Twoja praca. Wybierz inną.':!eligible?'Wybierz pracę z modelem.':'Przejrzyj prace i zagłosuj na tę, którą widzisz. Masz jeden głos.')
      if(!voted) {
        $('vote').disabled=!eligible
        click('vote',()=>api.act({type:'vote',target:item.playerId}))
      }
    } else {
      put('finalTitle',contest?(winners.length>1?'Remis!':winners.length?'Wygrywa '+winners[0].name:'Brak głosów'):'Wszystkie prace')
      put('finalText','Przeglądaj pokaz we własnym tempie.'+(!host()?' Gospodarz może rozpocząć kolejną grę.':''))
      if(contest) for(const p of players.filter(p=>p.submitted).sort((a,b)=>b.votes-a.votes)) {
        const li = document.createElement('li')
        li.innerHTML='<span></span><b></b>'
        li.firstChild.textContent=p.name
        li.lastChild.textContent=p.votes
        li.classList.toggle('submitted',p.winner)
        $('scores').append(li)
      }
      click('again',()=>api.act({type:'reset'}))
    }
    function step(delta) {
      if(synced) return api.act({type:delta===1?'next':'previous'})
      choice = i+delta
      render(state)
    }
    click('back',()=>step(-1))
    click('next',()=>step(1))
    interrupt()
  }

  // Redraw only on scene changes. Roster and time updates must not reset
  // typed text, file selection, ongoing camera interaction or the WebGL context.
  function render(next) {
    const phase = next?.phase
    const previousPhase = state?.phase
    const inRound = ['play','grace','collect'].includes(phase)
    const final = ['gallery','vote','results'].includes(phase)
    if(next && next!==state) clockOffset = next.now - Date.now()
    state = next
    if(phase!==previousPhase) {
      if(!state || !previousPhase || phase==='lobby' || final) modal.close()
      if(!state || !previousPhase || phase==='lobby' || phase==='preview' || final) window.scrollTo(0,0)
      if(!state) {joining=!!api.invite;selected='speed'}
      choice = phase==='vote' ? Math.max(0,state.gallery.findIndex(e=>e.playerId!==state.me && e.model)) : 0
    }
    const i = phase==='gallery'?state.index:choice
    const scene = !state?'home':inRound?'round'+state.roundId:final?[phase,i,!!state.gallery[i]?.loading,state.voted].join('-'):phase
    const addonKey = !state?'download':state.paired?'paired':'pair'
    if($('addon').dataset.mode!==addonKey) {
      $('addon').dataset.mode=addonKey
      $('addon').innerHTML = icon(state?.paired?'check':'plug')+(!state?'Dodatek do Blendera':state.paired?'Połączono':'Połącz Blender')
      $('addon').title=state?.paired?'Rozłącz dodatek':$('addon').textContent
    }
    $('exit').hidden=!state
    $('connection').hidden=!state?.connection
    put('connection',state?.connection||'')
    if(key!==scene) {
      key=scene
      dispose?.()
      dispose=null
      root.className=state?'room':'home'
      if(!state) home()
      else if(phase==='lobby') lobby()
      else if(final) finale(i)
      else round()
    }
    if(phase==='lobby') lobbyUpdate()
    else if(inRound || phase==='preview') roundUpdate()
    if(state) { roster(); updateTime() }
  }
  render(null)
  return {render,error:text=>message(text)}
}

