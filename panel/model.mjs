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
  if (Object.hasOwn(KINDS, kind)) return KINDS[kind]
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

// --- the town's plan, on an isometric grid: x runs right-down on screen, y left-down ---
// One road zigzags down the sidebar; its blocks sit in its elbows, left and right by turns: the factory, the
// square, then a neighbourhood per project with someone done (a park while nobody is).

export const SIZE = 7, PITCH = 8, MAX_DISTRICTS = 8

/** Block i down the road: even ones on its left, odd ones on its right, each with its gate onto the road. */
export function block(i) {
  const m = Math.floor(i / 2), o = PITCH * m
  return i % 2 === 0
    ? { area: { x0: o, y0: o + 1, x1: o + SIZE, y1: o + 1 + SIZE }, gate: { x: o + PITCH, y: o + 4.5 } }
    : { area: { x0: o + 9, y0: o, x1: o + 9 + SIZE, y1: o + SIZE }, gate: { x: o + 12.5, y: o + PITCH } }
}

/** The road's elbows, from just before the first block to a little past block `n - 1`. */
export function road(n) {
  const elbow = (k) => { const o = PITCH * Math.floor(k / 2); return k % 2 ? { x: o + PITCH, y: o } : { x: o, y: o } }
  const line = [{ x: -3, y: 0 }]
  for (let k = 0; k <= n + 1; k++) line.push(elbow(k))
  const a = elbow(n + 1), b = elbow(n + 2)
  line.push({ x: a.x + (b.x - a.x) * 0.35, y: a.y + (b.y - a.y) * 0.35 })
  return line
}

export const BAND = 3.4, ACROSS = 3

/**
 * Where each agent stands. Rows in front of the factory and the square. At home, each project is a street of
 * little houses, one per agent, three to a row and two rows at most; a block takes two rows of houses.
 */
function stand(b) {
  const { x0, y0, x1 } = b.area, out = []
  if (b.kind === 'district') {
    let hidden = 0
    for (const band of b.bands) {
      const room = band.rows * ACROSS
      band.agents.slice(0, room).forEach((agent, k) => {
        // From the block's outer side, where the street's sign is: the left of a left block, the right of a right one.
        const row = Math.floor(k / ACROSS), col = b.index % 2 ? ACROSS - 1 - (k % ACROSS) : k % ACROSS
        const cx = x0 + 0.05 + col * 2.3, cy = y0 + 0.15 + (band.slot + row) * BAND
        out.push({ agent, project: band.project, x: cx + 1.85, y: cy + 2.5, pod: { x0: cx + 0.2, y0: cy + 0.4, x1: cx + 1.65, y1: cy + 1.85 } })
      })
      hidden += Math.max(0, band.agents.length - room)
    }
    return { spots: out, hidden }
  }
  if (b.kind === 'park') return { spots: [], hidden: 0 }
  const rows = (b.kind === 'factory' ? [4.3, 5.5, 6.7] : [4.0, 5.3, 6.6]).map((dy) => y0 + dy), gap = 1.95
  let left = b.agents
  for (const y of rows) {
    const line = left.slice(0, ACROSS); left = left.slice(ACROSS)
    const start = (x0 + x1) / 2 - ((line.length - 1) * gap) / 2
    line.forEach((agent, i) => out.push({ agent, x: start + i * gap, y }))
  }
  return { spots: out, hidden: left.length }
}

/** The projects with someone done, into blocks of two rows of houses: each where it first fits, in Orca's order. */
function homes(lots) {
  const blocks = []
  for (const lot of lots) {
    const rows = Math.min(2, Math.ceil(lot.agents.length / ACROSS))
    let home = blocks.find((h) => h.used + rows <= 2)
    if (!home) blocks.push((home = { kind: 'district', place: 'done', bands: [], used: 0, agents: [] }))
    home.bands.push({ project: lot.project, agents: lot.agents, rows, slot: home.used })
    home.used += rows
    home.agents.push(...lot.agents)
  }
  return blocks
}

/** The whole plan: its blocks with who stands where, and the road through them. */
export function plan(town, focus = null) {
  // A selected agent may be in the overflow, even in a project beyond the last visible district.
  const agents = focus ? [focus, ...town.agents.filter(a => a !== focus)] : town.agents
  const [working, needs, done] = places({ agents })
  const all = (p) => p.lots.flatMap((lot) => lot.agents)
  const kinds = [{ kind: 'factory', place: 'working', agents: all(working) }, { kind: 'plaza', place: 'needs', agents: all(needs) }]
  const districts = homes(done.lots)
  kinds.push(...districts.slice(0, MAX_DISTRICTS))
  if (!districts.length) kinds.push({ kind: 'park', place: 'done', agents: [] })
  const blocks = kinds.map((b, i) => { const at = { ...b, ...block(i), index: i }; return { ...at, ...stand(at) } })
  const away = districts.slice(MAX_DISTRICTS).reduce((n, h) => n + h.agents.length, 0)
  if (away) blocks[blocks.length - 1].hidden += away
  return { blocks, road: road(blocks.length), counts: { working: working.count, needs: needs.count, done: done.count } }
}

// --- walking: out of the gate, along the road, in at the other gate ---

export const WALK_SPEED = 5   // grid steps a second
export function length(line) {
  let d = 0
  for (let i = 1; i < line.length; i++) d += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y)
  return d
}
/** The point `s` along a line. */
export function along(line, s) {
  let left = Math.max(0, s)
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], d = Math.hypot(b.x - a.x, b.y - a.y)
    if (left <= d || i === line.length - 1) { const k = d ? Math.min(1, left / d) : 0; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k } }
    left -= d
  }
  return line[line.length - 1]
}
/** How far along the road a point is: where it meets the road nearest to it. */
export function gateAt(line, p) {
  let best = { s: 0, d: Infinity }, s0 = 0
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], d = Math.hypot(b.x - a.x, b.y - a.y)
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (d * d)))
    const dist = Math.hypot(p.x - (a.x + (b.x - a.x) * k), p.y - (a.y + (b.y - a.y) * k))
    if (dist < best.d) best = { s: s0 + k * d, d: dist }
    s0 += d
  }
  return best.s
}
/** From one spot to another, through both gates and every elbow of the road between them. */
export function route(line, from, fromGate, to, toGate) {
  const s0 = gateAt(line, fromGate), s1 = gateAt(line, toGate), corners = []
  let s = 0
  for (let i = 1; i < line.length; i++) {
    s += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y)
    if (s > Math.min(s0, s1) && s < Math.max(s0, s1)) corners.push(line[i])
  }
  if (s1 < s0) corners.reverse()
  return [from, along(line, s0), ...corners, along(line, s1), to]
}
/** Where a walker is `elapsed` seconds in, or null once it has arrived; never shorter than 1.5 s nor longer than 7 s. */
export function walking(path, elapsed) {
  const total = Math.min(7, Math.max(1.5, length(path) / WALK_SPEED))
  return elapsed >= total ? null : along(path, (length(path) * Math.max(0, elapsed)) / total)
}

/** The kinds in town, in the order they appear, for the legend. */
export function kindsIn(town) {
  return [...new Set(town.agents.map((a) => a.kind))]
}

/** Only transitions observed in this panel. Drop departed sessions and never retain task text. */
export function observe(previous, agents, now) {
  const trails = new Map()
  for (const { id, state, since } of agents) {
    if (!id) continue
    const steps = previous.get(id) ?? []
    const last = steps.at(-1)
    trails.set(id, last?.state === state && last.since === since ? steps
      : [...steps.slice(-59), { state, since, at: since ?? now }])
  }
  return trails
}

/** Motion in design points, independent of sidebar width and screen density. */
export function gesture(pose, time, still) {
  if (still) return { rise: 0, tilt: 0 }
  const wave = Math.sin
  switch (pose) {
    case 'walking': return { rise: 4 * Math.abs(wave(time * 9)), tilt: 0.06 + 0.12 * wave(time * 9) }
    case 'typing': return { rise: 0.6 * wave(time * 13), tilt: 0.04 + 0.07 * wave(time * 3) }
    case 'handRaised': return { rise: 2 * Math.max(0, wave(time * 3)), tilt: 0.14 * wave(time * 7) * Math.max(0, wave(time * 2)) }
    case 'celebrating': {
      const f = Math.min(1, (time % 2.4) / 0.62)
      return { rise: 44 * f * (1 - f), tilt: -0.15 * Math.sin(Math.PI * f) }
    }
    default: return { rise: 0.6 * wave(time * 1.8), tilt: 0.045 * wave(time * 1.6) }
  }
}

/** The directory is a shortcut to the map. A search never removes anyone from the map or its counts. */
export function directory(agents, query) {
  const clean = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const words = clean(query).trim().split(/\s+/)
  const groups = { needs: [], working: [], done: [] }
  for (const a of agents) {
    const text = clean([kindStyle(a.kind).name, a.project, a.tag, a.task, a.title].join(' '))
    if (words.every(w => text.includes(w))) groups[place(a.state)].push(a)
  }
  return [...groups.needs, ...groups.working, ...groups.done]
}
