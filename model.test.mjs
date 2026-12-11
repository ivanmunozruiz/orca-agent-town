import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHEER_MS, kindStyle, kindsIn, lived, places, pose, toTown, walk } from './panel/model.mjs'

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

test('a walk heads straight to its place and arrives exactly; a long one still ends within 3 s', () => {
  assert.deepEqual(walk({ x: 0, y: 0 }, { x: 30, y: 40 }, 0.1), { x: 13.2, y: 17.6, moving: true })
  assert.deepEqual(walk({ x: 0, y: 0 }, { x: 3, y: 4 }, 0.1), { x: 3, y: 4, moving: false })
  let at = { x: 0, y: 0 }, steps = 0
  while ((at = walk(at, { x: 0, y: 2000 }, 1 / 15)).moving) steps++
  assert.ok(steps < 3 * 15, `${steps} steps`)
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
