import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHEER_MS, kindStyle, kindsIn, lived, pose, toTown } from './panel/model.mjs'

const ws = (id, project, terminals, state = 'active') => ({ id, name: id, project, branch: `b-${id}`, status: { state, terminalCount: terminals } })

test('a house for each workspace with something going on, grouped by project in order', () => {
  const town = toTown([ws('a', 'api', 1), ws('b', 'web', 0, 'inactive'), ws('c', 'api', 0, 'done'), ws('d', 'web', 2)], {
    a: [{ agent: 'claude', state: 'working', stateStartedAt: 1, title: 't', task: { title: 'Fix login' } }],
  })
  assert.deepEqual(town.districts.map((d) => [d.name, d.houses.map((h) => h.id)]), [['api', ['a', 'c']], ['web', ['d']]])
  assert.deepEqual(town.districts[0].houses[0].agents[0], { kind: 'claude', state: 'working', since: 1, title: 't', task: 'Fix login' })
  assert.deepEqual(town.districts[0].houses[1].agents, [])
  assert.deepEqual(lived([ws('x', null, 0, 'inactive')]), [])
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
  const town = toTown([ws('a', 'p', 1)], { a: [{ agent: 'codex', state: 'done' }, { agent: 'claude', state: 'working' }, { agent: 'codex', state: 'working' }] })
  assert.deepEqual(kindsIn(town), ['codex', 'claude'])
})
