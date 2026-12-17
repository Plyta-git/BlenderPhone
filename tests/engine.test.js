import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame, MODES} from '../src/engine.js'

// GLB validation is done at the transport boundary. Labels stand in for validated payloads.
const start = 1_700_000_000_000
function room(count = 3) {
  const g = createGame()
  const ids = ['host', 'owl', 'rat', 'cat', 'bat', 'fox', 'elk', 'cow'].slice(0, count)
  ids.forEach(id => g.join(id, id.toUpperCase()))
  let now = start
  const view = (id = 'host') => g.view(id, now)
  const act = (type, fields = {}, id = 'host') => g.act(id, {type, ...fields}, now)
  const tick = time => g.tick(now = time)
  const play = (mode, topic = '') => {
    act('configure', {mode, seconds: 30, topic})
    act('start')
  }
  const submit = (id, model) => act('submit', {model, roundId: view(id).roundId}, id)
  const finish = () => tick(view().deadline + 20_000)
  const galleryEnd = () => {
    const {gallery, index} = view()
    for (let i = index; i < gallery.length; i++) act('next')
  }
  return {g, ids, view, act, tick, play, submit, finish, galleryEnd}
}

test('Room membership, host controls and atomic lobby validation', () => {
  const {g, act, view} = room(2)
  assert.equal(view().phase, 'lobby')
  assert.equal(view().mode, 'speed')
  assert.equal(view().seconds, 300)
  for (const name of ['', ' \t ', 'OWl', 'A'.repeat(23), {}, '\u202E']) {
    assert.throws(() => g.join('bad', name))
  }
  for (const invalid of [{mode:'__proto__'}, {mode:'toString'}, {seconds:29}, {seconds:1801}, {seconds:60.5}, {topic:'t'.repeat(101)}]) {
    const before = view()
    assert.throws(() => act('configure', {mode:'memory', ...invalid}))
    assert.deepEqual(view(), before)
  }
  for (const command of ['reset', 'start', 'configure', 'next', 'previous']) {
    assert.throws(() => act(command, {}, 'owl'))
  }
  assert.throws(() => act('submit', {model:'too early'}))
  g.leave('owl')
  assert.equal(view().players.length, 1)
  for (let i = 1; i < 8; i++) g.join('id' + i, 'Player ' + i)
  assert.throws(() => g.join('extra', 'Extra'))
  act('start')
  assert.throws(() => act('configure', {seconds: 120}))
  assert.throws(() => act('start'))
})

test('Model cutoff at +20 s, no duplicate, export receipt up to +45 s', () => {
  const {play, view, tick, submit, act, galleryEnd} = room()
  play('speed', 'Złoty kubek')
  const {deadline, roundId} = view()
  assert.equal(deadline, start + 30_000)
  assert.equal(view('owl').prompt, 'Złoty kubek')
  submit('host', 'manual')
  assert.throws(() => submit('host', 'duplicate'))
  assert.equal(tick(deadline - 1), false)
  assert.equal(view().phase, 'play')
  assert.equal(tick(deadline), true)
  assert.equal(view().phase, 'grace')
  assert.equal(view().deadline, deadline)
  assert.equal(tick(deadline + 19_999), false)
  assert.equal(tick(deadline + 20_000), true)
  assert.equal(view().phase, 'collect')
  tick(deadline + 44_999)
  submit('owl', 'automatic')
  assert.equal(view().phase, 'collect')
  assert.deepEqual(view('rat').gallery, [])
  assert.equal(tick(deadline + 45_000), true)
  assert.throws(() => submit('rat', 'too late'))
  assert.deepEqual(view().gallery.map(item => item.model), ['manual', 'automatic', null])
  act('next')
  assert.equal(view('rat').index, 1)
  act('previous')
  assert.equal(view('rat').index, 0)
  assert.throws(() => act('previous'))
  galleryEnd()
  assert.equal(view().phase, 'vote')
  assert.throws(() => act('vote', {target:'rat'}))
  act('reset')
  assert.equal(view().phase, 'lobby')
  assert.deepEqual(view().gallery, [])
  act('start')
  assert.notEqual(view().roundId, roundId)
  assert.throws(() => act('submit', {model:'late', roundId}))
})

test('Early submissions keep full play and grace. Ballots hidden until results, tie shared', () => {
  const {play, ids, submit, view, act, tick, galleryEnd} = room()
  play('speed')
  const {deadline} = view()
  ids.forEach(id => submit(id, id))
  assert.equal(tick(deadline - 1), false)
  tick(deadline + 19_999)
  assert.equal(view().phase, 'grace')
  tick(deadline + 20_000)
  assert.equal(view().phase, 'gallery')
  galleryEnd()
  assert.equal(view().phase, 'vote')
  assert.throws(() => act('vote', {target:'host'}))
  assert.throws(() => act('vote', {target:'outside'}))
  act('vote', {target:'owl'})
  assert.equal(view().voted, true)
  assert.equal(view('owl').voted, false)
  assert.throws(() => act('vote', {target:'rat'}))
  assert.ok(view('owl').players.every(p => p.votes === 0 && !p.winner))
  act('vote', {target:'rat'}, 'owl')
  act('vote', {target:'host'}, 'rat')
  assert.equal(view().phase, 'results')
  assert.ok(view().players.every(p => p.votes === 1 && p.winner))
})

test('Disconnected seats survive until lobby, do not block voting and can rejoin', () => {
  const {play, g, act, submit, tick, finish, view, galleryEnd} = room()
  play('speed')
  submit('owl', 'owl model')
  g.leave('owl')
  assert.equal(view().players[1].online, false)
  assert.throws(() => g.join('late', 'Late'))
  assert.throws(() => act('submit', {model:'forged'}, 'owl'))
  g.join('owl', 'new name')
  assert.deepEqual(view().players[1], {id:'owl', name:'OWL', online:true, submitted:true, votes:0, winner:false})
  submit('host', 'host model')
  g.leave('rat')
  finish()
  galleryEnd()
  act('vote', {target:'owl'})
  g.leave('owl')
  assert.ok(tick(view().now + 1))
  assert.equal(view().phase, 'results')
  assert.equal(view().players[1].winner, true)
  act('reset')
  assert.equal(view().players.length, 1)
})

test('Abstentions give no winner after 45 seconds. One model skips voting', () => {
  const {play, act, submit, tick, finish, view, galleryEnd} = room(2)
  play('speed')
  submit('host', 'one')
  submit('owl', 'two')
  finish()
  galleryEnd()
  const {deadline, now} = view()
  assert.equal(deadline - now, 45_000)
  assert.equal(tick(deadline - 1), false)
  assert.equal(tick(deadline), true)
  assert.equal(view().phase, 'results')
  assert.ok(view().players.every(p => !p.winner))
  act('reset')
  act('start')
  submit('host', 'one')
  tick(view().deadline + 45_000)
  galleryEnd()
  assert.equal(view().phase, 'results')
})

test('Telephone rotates hidden histories, then reveals complete chains in order', () => {
  const {play, view, ids, submit, act, finish, galleryEnd} = room()
  play('telephone', 'secret topic')
  assert.equal(view().task, 'text')
  assert.throws(() => submit('host', 'wrong kind'))
  assert.throws(() => act('submit', {text:' '}))
  assert.throws(() => act('submit', {text:'a'.repeat(181)}))
  ids.forEach(id => act('submit', {text:'idea by ' + id}, id))
  assert.equal(view().task, 'model')
  assert.equal(view('owl').prompt, 'idea by host')
  assert.equal(view().prompt, 'idea by rat')
  assert.ok(!JSON.stringify(view('owl')).includes('secret topic'))
  assert.ok(!JSON.stringify(view('owl')).includes('idea by rat'))
  ids.forEach(id => submit(id, 'art by ' + id))
  finish()
  assert.equal(view().task, 'text')
  assert.equal(view('rat').previous, 'art by owl')
  assert.ok(!JSON.stringify(view('rat')).includes('idea by host'))
  assert.ok(!JSON.stringify(view('rat')).includes('art by host'))
  ids.forEach(id => act('submit', {text:'guess by ' + id}, id))
  assert.equal(view().phase, 'gallery')
  assert.deepEqual(view().gallery.map(item => item.model || item.text), [
    'idea by host','art by owl','guess by rat',
    'idea by owl','art by rat','guess by host',
    'idea by rat','art by host','guess by owl'
  ])
  galleryEnd()
  assert.equal(view().phase, 'results')
})

test('Telephone does not fall back to an older step for missing work', () => {
  const {play, view, tick, act, ids} = room(4)
  play('telephone')
  ids.forEach(id => act('submit', {text:'secret ' + id}, id))
  tick(view().deadline + 45_000)
  assert.equal(view().previous, null)
  tick(view().deadline)
  assert.ok(!JSON.stringify(view()).includes('secret'))
  assert.equal(view().round, 4)
})

test('Evolution hands off editable GLBs and recovers the last available model after a missed round', () => {
  const {play, ids, submit, finish, tick, view} = room()
  play('evolution')
  ids.forEach(id => submit(id, 'version by ' + id))
  finish()
  assert.equal(view().previous, 'version by rat')
  assert.equal(view('owl').previous, 'version by host')
  submit('host','second')
  tick(view().deadline + 45_000)
  assert.equal(view('owl').previous, 'second')
  assert.equal(view('rat').previous, 'version by host')
  ids.forEach(id => submit(id, 'third by ' + id))
  finish()
  assert.equal(view().gallery.length, 9)
  assert.deepEqual(view().gallery.slice(0,3).map(e => e.model), ['version by host', null, 'third by rat'])
})

test('Pipeline rotates every scene after each of four simultaneous stages', () => {
  const {play, ids, submit, finish, view} = room(4)
  play('pipeline')
  assert.equal(new Set(ids.map(id => view(id).topic)).size, 4)
  for (const [step, stage] of ['Modelowanie', 'Materiały', 'Oświetlenie', 'Prezentacja'].entries()) {
    ids.forEach((id, i) => {
      assert.ok(view(id).prompt.includes(stage))
      assert.equal(view(id).previous, step ? ids[(i+3)%4] + step : null)
      submit(id, id + (step + 1))
    })
    finish()
  }
  assert.deepEqual(view().gallery.slice(0,4).map(e => e.model), ['host1','owl2','rat3','cat4'])
})

test('Frankenstein keeps missing layers empty and orders actual parts by seat, not submission time', () => {
  const {play, submit, tick, view} = room()
  play('frankenstein')
  assert.match(view().prompt, /Nogi/)
  assert.match(view('owl').prompt, /Tułów/)
  assert.match(view('rat').prompt, /Głowa/)
  submit('rat', 'head')
  submit('host', 'legs')
  tick(view().deadline + 45_000)
  assert.deepEqual(view().gallery.at(-1).parts, ['legs', null, 'head'])
})

test('Memory shows shared object for 12 seconds and only again in finale', () => {
  const {play, view, tick, submit, ids, finish, galleryEnd} = room()
  play('memory')
  const {memory, deadline} = view()
  assert.ok(Number.isInteger(memory))
  assert.equal(view('rat').memory, memory)
  assert.equal(deadline, start + 12_000)
  assert.throws(() => submit('rat', 'early'))
  assert.equal(tick(deadline-1), false)
  assert.equal(tick(deadline), true)
  assert.equal(view().deadline, deadline + 30_000)
  assert.equal(view().memory, null)
  ids.forEach(id => submit(id, id))
  finish()
  assert.equal(view().memory, memory)
  galleryEnd()
  assert.equal(view().phase, 'vote')
})

test('Sabotage changes shared restrictions at 25%, 50%, 75% and clears after grace', () => {
  const {play, view, tick, act, submit} = room()
  play('sabotage')
  assert.deepEqual(view().restrictions, [])
  const applied = []
  for (const step of [1,2,3]) {
    assert.ok(tick(start + step * 7500))
    assert.deepEqual(view('owl').restrictions, view().restrictions)
    applied.push(...view().restrictions)
  }
  assert.deepEqual(applied.sort(), ['duplicate','extrude','scale','undo'])
  tick(view().deadline + 19_999)
  assert.equal(view().restrictions.length, 2)
  submit('owl', 'done')
  assert.deepEqual(view('owl').restrictions, [])
  assert.equal(view().restrictions.length, 2)
  tick(view().deadline + 20_000)
  assert.deepEqual(view().restrictions, [])
  act('reset')
  assert.deepEqual(view().restrictions, [])
})

test('Largest Evolution room enforces per-model cap from the 96 MiB room budget', () => {
  const {play, submit, view} = room(8)
  play('evolution')
  const cap = view().maxBytes
  assert.equal(cap * 8 * view().rounds, 96 * 1024 ** 2)
  assert.throws(() => submit('host', Buffer.alloc(cap + 1).toString('base64')))
  submit('host', Buffer.alloc(cap).toString('base64'))
  assert.equal(view().players[0].submitted, true)
})

test('All modes finish with 1–8 seats even if everyone misses every deadline', () => {
  for (let n = 1; n <= 8; n++) for (const mode of Object.keys(MODES)) {
    const {play, view, tick, galleryEnd} = room(n)
    play(mode)
    for (let i = 0; i < 12 && view().phase !== 'gallery'; i++) {
      const current = view()
      assert.equal(current.maxBytes <= 6 * 1024 ** 2, true)
      assert.ok(!current.prompt.includes('undefined'))
      assert.ok(tick(current.deadline + 45_000))
    }
    assert.equal(view().phase, 'gallery')
    galleryEnd()
    assert.equal(view().phase, 'results')
  }
})
