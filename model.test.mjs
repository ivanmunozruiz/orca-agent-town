import { test } from 'node:test'
import assert from 'node:assert/strict'
import activate from './main.mjs'
import { CHEER_MS, directory, along, block, gateAt, gesture, kindStyle, observe, kindsIn, lived, places, plan, pose, road, route, toTown, walking } from './panel/model.mjs'

const ws = (id, project, terminals, state = 'active', branch = `b-${id}`) => ({ id, name: id, project, branch, status: { state, terminalCount: terminals } })

test('every agent of a workspace with something going on, with an id to walk by and a short tag', () => {
  const town = toTown([ws('a', 'api', 1, 'active', 'main'), ws('b', 'web', 0, 'inactive'), ws('c', 'api', 0, 'done')], {
    a: [{ terminalId: 't1', agent: 'claude', state: 'working', stateStartedAt: 1, title: 't', task: { title: 'Fix login' } }],
    b: [{ terminalId: 't2', agent: 'codex', state: 'working' }],
    c: [{ terminalId: null, sessionId: 's1', agent: 'codex', state: 'done' }, { agent: 'cursor', state: 'blocked' }],
  })
  assert.deepEqual(town.agents[0], { id: 'a:t1', kind: 'claude', state: 'working', since: 1, title: 't', task: 'Fix login', project: 'api', tag: 'a' })
  assert.deepEqual(town.agents.map((a) => [a.id, a.tag]), [['a:t1', 'a'], ['c:s1', 'b-c'], [null, 'b-c']])
  assert.deepEqual(lived([ws('x', null, 0, 'inactive')]), [])
})

test('three places: working at the factory, blocked or waiting at the square, done at home, a lot per project', () => {
  const agent = (project, state) => ({ project, state })
  const [working, needs, done] = places({ agents: [agent('api', 'working'), agent('web', 'done'), agent('api', 'waiting'),
    agent('api', 'working'), agent('web', 'blocked'), agent('api', 'done')] })
  assert.deepEqual([working.name, working.count, working.lots.map((l) => [l.project, l.agents.length])], ['working', 2, [['api', 2]]])
  assert.deepEqual(needs.lots.map((l) => l.project), ['api', 'web'])
  assert.deepEqual(done.lots.map((l) => l.project), ['web', 'api'])
  assert.deepEqual(places({ agents: [] }).map((p) => p.count), [0, 0, 0])
})

test('the plan: the factory, the square, then a block per project with someone done, all off the road', () => {
  const agent = (id, project, state) => ({ id, project, state, tag: 'main' })
  const many = (n, project, state) => Array.from({ length: n }, (_, i) => agent(`${project}${state}${i}`, project, state))
  const { blocks, road: line, counts } = plan({ agents: [agent('a', 'api', 'working'), agent('b', 'web', 'done'), agent('c', 'api', 'blocked'),
    ...many(8, 'api', 'done'), ...many(11, 'web', 'working'), ...many(2, 'cli', 'done')] })
  const projects = (b) => (b.bands ?? []).map((band) => `${band.project}:${band.slot}+${band.rows}`)
  // web (1 row) and then cli (1 row) share a block; api needs two rows, so it takes the next one.
  assert.deepEqual(blocks.map((b) => [b.kind, projects(b), b.spots.length, b.hidden]),
    [['factory', [], 9, 3], ['plaza', [], 1, 0], ['district', ['web:0+1', 'cli:1+1'], 3, 0], ['district', ['api:0+2'], 6, 2]])
  assert.deepEqual(counts, { working: 12, needs: 1, done: 11 })
  for (const b of blocks) {
    // Every gate is on the road, every spot inside its block, and no two blocks share ground.
    const onRoad = along(line, gateAt(line, b.gate))
    assert.ok(Math.hypot(onRoad.x - b.gate.x, onRoad.y - b.gate.y) < 1e-9, `${b.kind} gate off the road`)
    for (const s of b.spots) assert.ok(s.x > b.area.x0 && s.x < b.area.x1 && s.y > b.area.y0 && s.y < b.area.y1, `${b.kind} spot outside`)
    for (const o of blocks) if (o !== b) assert.ok(o.area.x0 >= b.area.x1 || o.area.x1 <= b.area.x0 || o.area.y0 >= b.area.y1 || o.area.y1 <= b.area.y0)
  }
  assert.deepEqual(plan({ agents: [] }).blocks.map((b) => b.kind), ['factory', 'plaza', 'park'])
})

test('a walk goes out of its gate, along the road round every elbow between, and in at the other gate', () => {
  const line = road(4), a = block(0), d = block(3)
  const path = route(line, { x: 3, y: 6 }, a.gate, { x: 20, y: 5 }, d.gate)
  assert.deepEqual(path, [{ x: 3, y: 6 }, { x: 8, y: 4.5 }, { x: 8, y: 8 }, { x: 16, y: 8 }, { x: 16, y: 16 }, { x: 20.5, y: 16 }, { x: 20, y: 5 }])
  assert.deepEqual(route(line, { x: 20, y: 5 }, d.gate, { x: 3, y: 6 }, a.gate).slice(1, -1), path.slice(1, -1).reverse())
  assert.deepEqual(walking(path, 0), { x: 3, y: 6 })
  assert.equal(walking(path, 7), null)
  assert.equal(walking([{ x: 0, y: 0 }, { x: 1, y: 0 }], 1.4).y, 0)
})

test('poses: typing at work, a raised hand when blocked or waiting, a cheer that turns into a nap', () => {
  assert.equal(pose({ state: 'working' }, 0), 'typing')
  assert.equal(pose({ state: 'blocked' }, 0), 'handRaised')
  assert.equal(pose({ state: 'waiting' }, 0), 'handRaised')
  assert.equal(pose({ state: 'done', since: 1000 }, 1000 + CHEER_MS - 1), 'celebrating')
  assert.equal(pose({ state: 'done', since: 1000 }, 1000 + CHEER_MS), 'resting')
})

test('known kinds have their colour and letters; others are grey with their own', () => {
  assert.equal(kindStyle('codex').letters, 'CX')
  assert.deepEqual(kindStyle('aider'), { color: '#9aa0a6', letters: 'AI', name: 'aider' })
  assert.equal(kindStyle(null).letters, '?')
  assert.deepEqual(kindsIn({ agents: [{ kind: 'codex' }, { kind: 'claude' }, { kind: 'codex' }] }), ['codex', 'claude'])
})

test('following brings an overflow agent into view without changing counts or the source list', () => {
  for (const state of ['working', 'waiting', 'done']) {
    const agents = Array.from({ length: 60 }, (_, i) => ({ id: String(i), state, project: String(i) }))
    const focus = agents.at(-1), before = plan({ agents }), after = plan({ agents }, focus)
    const shown = s => s.blocks.some(b => b.spots.some(p => p.agent === focus))
    assert.equal(shown(before), false)
    assert.equal(shown(after), true)
    assert.deepEqual(after.counts, before.counts)
    assert.equal(agents.at(-1), focus)
  }
})

test('replay keeps only the last 60 observed states per present, identifiable agent', () => {
  const a = { id: 'a', state: 'working', task: 'private' }
  const first = observe(new Map(), [a, { ...a, id: null }], 100)
  assert.deepEqual([...first], [['a', [{ state: 'working', since: undefined, at: 100 }]]])
  let trails = observe(first, [{ ...a, task: 'other' }], 110)
  assert.equal(trails.get('a'), first.get('a'))
  for (let i = 1; i <= 63; i++) trails = observe(trails, [{ ...a, since: i, state: i % 2 ? 'waiting' : 'working' }], i + 1)
  assert.equal(trails.get('a').length, 60)
  assert.equal(trails.get('a')[0].at, 4)
  assert.equal(first.get('a').length, 1)
  assert.equal(observe(trails, [], 200).size, 0)
})

test('feet land after the jump and all gestures stop with reduced motion', () => {
  assert.equal(gesture('celebrating', 0.31).rise, 11)
  assert.equal(gesture('celebrating', 0.62).rise, 0)
  for (const p of ['walking', 'typing', 'handRaised', 'celebrating', 'resting']) {
    assert.deepEqual(gesture(p, 0.3, true), { rise: 0, tilt: 0 })
    assert.notEqual(gesture(p, 0.3, false).rise, 0)
  }
})

test('directory prioritizes requests, searches accents, and keeps map order intact', () => {
  const agents = [
    { kind: 'claude', project: 'móvil', state: 'done', tag: 'fix/inputs' },
    { kind: 'codex', project: 'api', state: 'working', task: 'Buscar números' },
    { kind: 'cursor', project: 'móvil', state: 'waiting', tag: 'fix/panel' },
  ]
  assert.deepEqual(directory(agents, ''), [agents[2], agents[1], agents[0]])
  assert.deepEqual(directory(agents, ' MOVIL  panel'), [agents[2]])
  assert.deepEqual(directory(agents, 'nUmeros codex'), [agents[1]])
  assert.equal(directory(agents, 'absent').length, 0)
})

test('worker reports partial results for omitted or unavailable workspaces, using read calls only', async () => {
  const workspaces = Array.from({ length: 61 }, (_, i) => ws(String(i), 'app', 1))
  let request
  const calls = []
  activate({
    events: { on() {} }, panels: { handle(name, handler) { assert.equal(name, 'town.state'); request = handler } },
    log() {},
    host: { async call(method, params) {
      calls.push(method)
      if (method === 'workspace.list') return { workspaces }
      if (params.workspaceId === '1') throw new Error('unavailable')
      return { agents: [{ terminalId: 't', agent: 'codex', state: 'working' }] }
    } },
  })
  const { agents, missing } = await request()
  assert.equal(agents.length, 59)
  assert.equal(missing, 2)
  assert.deepEqual(calls, ['workspace.list', ...Array(60).fill('agents.list')])
})
