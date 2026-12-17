export const MODES = Object.freeze({
  speed: 'Speed Modeling',
  telephone: 'Telephone',
  evolution: 'Evolution',
  frankenstein: 'Frankenstein',
  memory: 'Memory',
  sabotage: 'Sabotaż',
  pipeline: 'Production Pipeline'
})

const TOPICS = [
  'Toster z napędem rakietowym', 'Latarnia w kształcie grzyba', 'Konewka dla kaktusów',
  'Kubek, który próbuje uciec', 'Podwodny automat z przekąskami', 'Zamek na grzbiecie żółwia',
  'Radio na korbkę', 'Pączek z mechanizmem zegarowym', 'Plecak listonosza z Marsa',
  'Przenośna stacja pogodowa', 'Lody na gąsienicach', 'Wózek na zakupy przyszłości',
  'Łódź podwodna z czajnika', 'Skuter dla ducha', 'Przytulny domek na bucie',
  'Ślimak z silnikiem odrzutowym', 'Pianino dla kota', 'Budzik na pajęczych nogach',
  'Walizka podróżnika w czasie', 'Kawiarnia na Księżycu', 'Skrzynia pirata botanika',
  'Telefon w kształcie banana', 'Wiatrak z parasoli', 'Karmnik dla smoków',
  'Słuchawki dla kosmity', 'Lampa w kształcie meduzy', 'Fotel na biegunach dla rycerza',
  'Kanapka na kółkach', 'Zabytkowa maszyna do robienia chmur', 'Wulkan w filiżance'
]
const CHARACTERS = [
  'Rycerz z porcelany', 'Robot ogrodnik', 'Górnik z lodowej planety', 'Pirat z cukru',
  'Żabi król', 'Kaktus na wakacjach', 'Opancerzony bałwan', 'Kucharz z głębin'
]
const FLOOR = {
  1: ['Cała postać'],
  2: ['Nogi i biodra', 'Tułów i głowa'],
  3: ['Nogi', 'Tułów', 'Głowa'],
  4: ['Buty', 'Nogi', 'Tułów', 'Głowa'],
  5: ['Buty', 'Nogi', 'Tułów', 'Głowa', 'Nakrycie głowy'],
  6: ['Buty', 'Nogi', 'Biodra', 'Tułów', 'Głowa', 'Nakrycie głowy'],
  7: ['Buty', 'Nogi', 'Biodra', 'Brzuch', 'Klatka piersiowa', 'Głowa', 'Nakrycie głowy'],
  8: ['Buty', 'Łydki', 'Uda', 'Biodra', 'Brzuch', 'Klatka piersiowa', 'Głowa', 'Nakrycie głowy']
}
const STAGES = [
  'Modelowanie. Zbuduj główne bryły i sylwetkę.',
  'Materiały. Dodaj kolory i zróżnicuj powierzchnie.',
  'Oświetlenie. Ustaw światło główne i podkreśl kontury.',
  'Prezentacja. Dodaj podstawkę lub scenografię i dopracuj kompozycję.'
]
const MIB = 1024 ** 2
const GRACE = 20_000
const COLLECT = 25_000
const COMPETITIONS = ['speed', 'memory', 'sabotage']
const TOOLS = ['duplicate', 'scale', 'extrude', 'undo']
const ACTIVE = ['play', 'grace', 'collect']

function check(ok, message) {
  if (!ok) throw new Error(message)
}

function clean(value, max, label, optional = false) {
  check(typeof value === 'string', 'Nieprawidłowe dane.')
  const text = value.normalize().replace(/[\p{Cc}\p{Bidi_Control}]/gu, ' ').trim()
  check((optional || text) && text.length <= max, label + ' musi mieć od ' + (optional ? 0 : 1) + ' do ' + max + ' znaków.')
  return text
}

function shuffle(items) {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; --i) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function roundCount(mode, count) {
  // Start and end a telephone story with words, with at least one model between them.
  if (mode === 'telephone') return Math.max(3, count + (count % 2 === 0 ? 1 : 0))
  if (mode === 'evolution') return Math.max(2, count)
  if (mode === 'pipeline') return STAGES.length
  return 1
}

export function createGame() {
  const players = new Map()
  let mode = 'speed', seconds = 300, topic = ''
  let phase = 'lobby', round = 1, serial = 0, deadline = 0, memory = null
  let chains = [], assignments = new Map(), gallery = [], index = 0
  let tools = [], restrictions = []

  const rounds = () => roundCount(mode, players.size)
  const describing = () => mode === 'telephone' && round % 2 === 1
  const list = () => Array.from(players.values())
  const allOnline = predicate => list().every(p => !p.online || predicate(p))
  const maxBytes = () => {
    const models = mode === 'telephone' ? Math.floor(rounds() / 2) : rounds()
    return Math.min(6 * MIB, Math.floor(96 * MIB / (Math.max(1, players.size) * models)))
  }

  function join(id, name) {
    check(typeof id === 'string' && id, 'Brak identyfikatora gracza.')
    if (players.has(id)) {
      players.get(id).online = true
      return
    }
    check(phase === 'lobby', 'Rozgrywka już trwa. Poczekaj na powrót do pokoju.')
    check(players.size < 8, 'Pokój jest pełny.')
    name = clean(name, 22, 'Pseudonim')
    check(!list().some(p => p.name.toLowerCase() === name.toLowerCase()), 'Ten pseudonim jest już zajęty.')
    players.set(id, {id, name, online: true, submission: null, vote: null})
  }

  function leave(id) {
    if (phase === 'lobby') players.delete(id)
    else if (players.has(id)) players.get(id).online = false
  }

  function configure(action) {
    const {mode: choice = mode, seconds: duration = seconds, topic: custom = topic} = action
    check(typeof choice === 'string' && Object.hasOwn(MODES, choice), 'Nieznany tryb gry.')
    check(Number.isInteger(duration) && duration >= 30 && duration <= 1800, 'Wybierz czas od 30 do 1800 sekund.')
    topic = clean(custom, 100, 'Temat', true)
    mode = choice
    seconds = duration
  }

  function start(now) {
    const deck = shuffle(mode === 'frankenstein' ? CHARACTERS : TOPICS)
    const parallel = ['evolution', 'pipeline'].includes(mode)
    chains = list().map((p, i) => ({
      owner: p.name, theme: topic || deck[parallel ? i : 0], entries: []
    }))
    tools = shuffle(TOOLS)
    if (mode === 'memory') {
      phase = 'preview'
      memory = 1 + Math.floor(Math.random() * 0x7ffffffe)
      deadline = now + 12_000
    } else beginRound(now)
  }

  function beginRound(now) {
    phase = 'play'
    serial++
    restrictions = []
    deadline = now + 1000 * (describing() ? Math.min(seconds, 60) : seconds)
    // Keep seats stable even when someone temporarily leaves. Each story moves one seat.
    list().forEach((p, seat) => {
      p.submission = null
      const shift = (round - 1) % players.size
      const chain = chains[(seat + players.size - shift) % players.size]
      let prompt = chain.theme, previous = null
      if (mode === 'telephone') {
        const last = chain.entries.at(-1)
        if (!last) prompt = 'Wymyśl krótki opis obiektu dla kolejnej osoby.' + (topic ? ' Inspiracja: ' + topic : '')
        else if (describing()) {
          previous = last.model
          prompt = previous ? 'Opisz otrzymany model jednym zdaniem.' : 'Brakuje modelu. Wymyśl nowy opis dla tej historii.'
        } else prompt = last.text || 'Brakuje opisu. Zbuduj coś z głowy!'
      }
      if (mode === 'evolution' || mode === 'pipeline') {
        previous = chain.entries.findLast(e => e.model)?.model ?? null
        const instruction = mode === 'pipeline' ? STAGES[round - 1]
          : round === 1 ? 'Zbuduj pierwszą wersję.' : 'Rozwiń otrzymany model. Dodaj swój pomysł.'
        prompt += ' — ' + (round > 1 && !previous ? 'Brakuje modelu. Zacznij od podstaw. ' : '') + instruction
      }
      if (mode === 'memory') prompt = 'Odtwórz z pamięci obiekt z pokazu.'
      if (mode === 'frankenstein') {
        prompt += ' — ' + FLOOR[players.size][seat] + ' (piętro ' + (seat + 1) + '/' + players.size +
          ' od dołu). Z od 0 do 2, przód w stronę −Y. Łączenia na osi Z, promień 0,5.'
      }
      assignments.set(p.id, {chain, prompt, previous})
    })
  }

  function finishRound(now) {
    restrictions = []
    for (const [seat, p] of list().entries()) {
      const {chain} = assignments.get(p.id)
      let title = chain.theme
      if (mode === 'telephone') title = 'Historia ' + chain.owner + ' · ' + round + '/' + rounds()
      if (mode === 'evolution') title += ' · ' + chain.owner + ' · Wersja ' + round
      if (mode === 'pipeline') title += ' · ' + chain.owner + ' · ' + STAGES[round - 1].split('.')[0]
      if (mode === 'memory') title = 'Z pamięci'
      if (mode === 'frankenstein') title = FLOOR[players.size][seat]
      chain.entries.push({
        title, playerId: p.id, author: p.name,
        text: p.submission?.text ?? '', model: p.submission?.model ?? null
      })
    }
    assignments.clear()
    if (round < rounds()) {
      round++
      beginRound(now)
      return
    }
    phase = 'gallery'
    deadline = 0
    gallery = chains.flatMap(chain => chain.entries).map(entry => ({
      ...entry, text: entry.text || (entry.model ? '' : 'Brak pracy')
    }))
    if (mode === 'frankenstein') {
      gallery.push({
        title: chains[0].theme, playerId: null, author: 'Cała grupa',
        text: gallery.every(e => !e.model) ? 'Brak pracy' : '',
        model: null, parts: gallery.map(e => e.model)
      })
    }
  }

  function results() {
    phase = 'results'
    deadline = 0
  }

  function tick(now) {
    if (phase === 'preview' && now >= deadline) {
      beginRound(now)
      return true
    }
    if (phase === 'vote' && (now >= deadline || allOnline(p => p.vote !== null))) {
      results()
      return true
    }
    if (!ACTIVE.includes(phase)) return false
    if (describing()) {
      if (now < deadline && !allOnline(p => p.submission)) return false
      finishRound(now)
      return true
    }
    if (now >= deadline + GRACE && (now >= deadline + GRACE + COLLECT || allOnline(p => p.submission))) {
      finishRound(now)
      return true
    }
    const nextPhase = now >= deadline + GRACE ? 'collect' : now >= deadline ? 'grace' : 'play'
    const changed = phase !== nextPhase
    phase = nextPhase
    if (mode === 'sabotage') {
      const elapsed = 1 - (deadline - now) / (seconds * 1000)
      const next = phase === 'collect' || elapsed < .25 ? []
        : elapsed < .5 ? [tools[0]] : elapsed < .75 ? [tools[1]] : tools.slice(2)
      if (next.join() !== restrictions.join()) {
        restrictions = next
        return true
      }
    }
    return changed
  }

  function submit(player, action, now) {
    check(ACTIVE.includes(phase), 'Ta runda jest już zamknięta.')
    check(action.roundId === undefined || action.roundId === String(serial), 'To zgłoszenie dotyczy innej rundy.')
    check(!player.submission, 'Praca została już przyjęta.')
    if (describing()) {
      check(now < deadline, 'Czas na opis minął.')
      player.submission = {text: clean(action.text, 180, 'Opis')}
      if (allOnline(p => p.submission)) finishRound(now)
    } else {
      check(now < deadline + GRACE + COLLECT, 'Minął czas na przekazanie modelu.')
      const {model} = action
      check(typeof model === 'string' && model, 'Wybierz plik GLB.')
      const bytes = Math.floor(model.length * 3 / 4) - (model.endsWith('==') ? 2 : model.endsWith('=') ? 1 : 0)
      check(bytes <= maxBytes(), 'Plik przekracza limit ' + maxBytes() + ' bajtów.')
      player.submission = {model}
      if (phase === 'collect' && allOnline(p => p.submission)) finishRound(now)
    }
  }

  function reset() {
    phase = 'lobby'
    round = 1
    deadline = index = 0
    memory = null
    chains = []
    assignments.clear()
    gallery = []
    restrictions = []
    for (const p of list()) {
      if (!p.online) players.delete(p.id)
      p.submission = p.vote = null
    }
  }

  function act(id, action, now) {
    const player = players.get(id)
    check(player?.online, 'Nie należysz do pokoju.')
    if (action?.type === 'submit') return submit(player, action, now)
    if (action?.type === 'vote') {
      check(phase === 'vote' && now < deadline, 'Głosowanie jest zamknięte.')
      check(!player.vote, 'Twój głos jest już zapisany.')
      check(action.target !== id && players.get(action.target)?.submission?.model, 'Wybierz pracę innej osoby.')
      player.vote = action.target
      if (allOnline(p => p.vote)) results()
      return
    }
    check(id === 'host', 'Tylko gospodarz może to zrobić.')
    if (action?.type === 'reset') return reset()
    if (phase === 'lobby' && action?.type === 'configure') return configure(action)
    if (phase === 'lobby' && action?.type === 'start') return start(now)
    if (phase === 'gallery' && action?.type === 'previous' && index > 0) {
      index--
      return
    }
    if (phase === 'gallery' && action?.type === 'next') {
      if (index + 1 < gallery.length) index++
      else if (COMPETITIONS.includes(mode) && gallery.filter(e => e.model).length > 1) {
        phase = 'vote'
        deadline = now + 45_000
      } else results()
      return
    }
    throw new Error('Ta akcja jest teraz niedostępna.')
  }

  function view(id, now) {
    check(players.has(id), 'Nie należysz do pokoju.')
    const active = ACTIVE.includes(phase)
    const end = ['gallery', 'vote', 'results'].includes(phase)
    const assignment = assignments.get(id)
    const roster = list()
    const seats = roster.map(p => ({
      id: p.id, name: p.name, online: p.online, submitted: !!p.submission,
      votes: phase === 'results' ? roster.filter(v => v.vote === p.id).length : 0
    }))
    const high = Math.max(...seats.map(p => p.votes))
    return {
      now, phase, mode, seconds, topic: phase === 'lobby' || end ? topic
        : ['telephone', 'memory'].includes(mode) ? '' : assignment?.chain.theme ?? '',
      maxBytes: maxBytes(), me: id,
      players: seats.map(p => ({...p, winner: high > 0 && high === p.votes})),
      round, rounds: rounds(), roundId: active || end ? String(serial) : '',
      task: !active ? 'look' : describing() ? 'text' : 'model',
      prompt: assignment?.prompt ?? (phase === 'preview' ? 'Zapamiętaj kształt i kolory.' : ''),
      restrictions: players.get(id).submission ? [] : restrictions.slice(),
      deadline, previous: assignment?.previous ?? null,
      memory: phase === 'preview' || end ? memory : null,
      gallery: end ? gallery : [], index, voted: !!players.get(id).vote
    }
  }

  return {join, leave, act, tick, view}
}
