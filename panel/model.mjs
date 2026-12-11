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

/**
 * The town: one district per project, a house per workspace, its agents in front. `agentsById` maps a
 * workspace id to what `agents.list` answered for it. Districts and houses keep Orca's order.
 */
export function toTown(workspaces, agentsById) {
  const districts = new Map()
  for (const w of lived(workspaces)) {
    const name = w.project ?? w.name
    if (!districts.has(name)) districts.set(name, [])
    districts.get(name).push({
      id: w.id,
      name: w.name,
      branch: w.branch ?? w.name,
      agents: (agentsById[w.id] ?? []).map((a) => ({
        kind: a.agent ?? null,
        state: a.state,
        since: a.stateStartedAt,
        title: a.title ?? null,
        task: a.task?.title ?? null,
      })),
    })
  }
  return { districts: [...districts].map(([name, houses]) => ({ name, houses })) }
}

/** How many of each kind, for the legend: the kinds in town first, in the order they appear. */
export function kindsIn(town) {
  const seen = []
  for (const d of town.districts) for (const h of d.houses) for (const a of h.agents) if (!seen.includes(a.kind)) seen.push(a.kind)
  return seen
}
