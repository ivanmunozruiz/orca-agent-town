// What the town shows, worked out from Orca's lists. Pure: the worker and the panel both use it, and
// model.test.mjs checks it.

/** Each agent kind's colour and letters; anything else is grey with its first two letters. */
export const KINDS = {
  claude: { color: '#d97857', letters: 'CL', name: 'Claude Code' },
  codex: { color: '#38b087', letters: 'CX', name: 'Codex' },
  cursor: { color: '#7d8cf7', letters: 'CU', name: 'Cursor' },
  gemini: { color: '#e0b13c', letters: 'GE', name: 'Gemini' },
  opencode: { color: '#c07be0', letters: 'OC', name: 'OpenCode' },
}

export function kindStyle(kind) {
  if (kind && KINDS[kind]) return KINDS[kind]
  const letters = (kind ?? '?').replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '?'
  return { color: '#9aa0a6', letters, name: kind ?? 'Agent' }
}

/** A finished agent cheers this long, then naps until it gets work again. */
export const CHEER_MS = 90_000

/** The figure's pose: typing while it works, a raised hand when it needs a person, then cheer and nap. */
export function pose(agent, now) {
  if (agent.state === 'working') return 'typing'
  if (agent.state === 'blocked' || agent.state === 'waiting') return 'handRaised'
  return now - (agent.since ?? 0) < CHEER_MS ? 'celebrating' : 'resting'
}

/** The workspaces worth a house: the ones with terminals open or something going on. */
export function lived(workspaces) {
  return workspaces.filter((w) => (w.status?.terminalCount ?? 0) > 0 || ['working', 'permission', 'done'].includes(w.status?.state))
}

/** Where an agent stands: the factory while it works, the square when it needs you, home when it is done. */
export const PLACES = ['working', 'needs', 'done']
export function place(state) {
  return state === 'working' ? 'working' : state === 'done' ? 'done' : 'needs'
}

/** A worktree's short name: its branch, or its own name when the branch says nothing. */
export function tagOf(w) {
  return !w.branch || ['main', 'master'].includes(w.branch) ? w.name : w.branch
}

/**
 * Every agent in town, in Orca's order. `agentsById` maps a workspace id to what `agents.list` answered for
 * it. The id (workspace and terminal, else session) is what lets a figure walk from one place to the next;
 * an agent with neither has none and just appears.
 */
export function toTown(workspaces, agentsById) {
  const agents = []
  for (const w of lived(workspaces)) {
    for (const a of agentsById[w.id] ?? []) {
      const key = a.terminalId ?? a.sessionId
      agents.push({
        id: key ? `${w.id}:${key}` : null,
        kind: a.agent ?? null,
        state: a.state,
        since: a.stateStartedAt,
        title: a.title ?? null,
        task: a.task?.title ?? null,
        project: w.project ?? w.name,
        tag: tagOf(w),
      })
    }
  }
  return { agents }
}

/** The three places, each with a lot per project (in the order they first appear) and its agents. */
export function places(town) {
  return PLACES.map((name) => {
    const lots = new Map()
    for (const a of town.agents) {
      if (place(a.state) !== name) continue
      if (!lots.has(a.project)) lots.set(a.project, [])
      lots.get(a.project).push(a)
    }
    const all = [...lots].map(([project, agents]) => ({ project, agents }))
    return { name, count: all.reduce((n, lot) => n + lot.agents.length, 0), lots: all }
  })
}

/** One step of a walk toward `to`: brisk while far, `speed` px a second near the end, so even a long walk takes ~3 s. */
export function walk(from, to, dt, speed = 220) {
  const dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy), step = Math.max(speed, d * 1.2) * dt
  return d <= step ? { x: to.x, y: to.y, moving: false } : { x: from.x + (dx / d) * step, y: from.y + (dy / d) * step, moving: true }
}

/** The kinds in town, in the order they appear, for the legend. */
export function kindsIn(town) {
  return [...new Set(town.agents.map((a) => a.kind))]
}
