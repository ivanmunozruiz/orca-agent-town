import { KINDS, kindStyle, kindsIn, pose } from './model.mjs'

const es = (orca.locale ?? navigator.language ?? 'en').toLowerCase().startsWith('es')
const T = es
  ? { title: 'Pueblo de agentes', empty: 'No hay agentes en marcha. Arranca uno en un worktree y aparecerá aquí, en su casa.',
      working: 'Trabajando', needs: 'Te necesita', done: 'Terminado', napping: 'Terminado, descansando', agents: (n) => `${n} ${n === 1 ? 'agente' : 'agentes'}`,
      more: (n) => `+${n} más`, error: 'No pude leer los agentes de Orca:', needsYou: 'levanta la mano: te necesita',
      crews: { people: 'Personas', robots: 'Robots', blobs: 'Gominolas', penguins: 'Pingüinos', astronauts: 'Astronautas' } }
  : { title: 'Agent Town', empty: 'No agents running. Start one in a worktree and it shows up here, at its house.',
      working: 'Working', needs: 'Needs you', done: 'Done', napping: 'Done, napping', agents: (n) => `${n} ${n === 1 ? 'agent' : 'agents'}`,
      more: (n) => `+${n} more`, error: 'Could not read the agents from Orca:', needsYou: 'hand up: needs you',
      crews: { people: 'People', robots: 'Robots', blobs: 'Gumdrops', penguins: 'Penguins', astronauts: 'Astronauts' } }

const POSES = ['typing', 'handRaised', 'celebrating', 'resting']
const TILE_W = 176, TILE_H = 172, MAX_FIGURES = 4
const canvas = document.getElementById('town'), ctx = canvas.getContext('2d')
const select = document.getElementById('crew'), tip = document.getElementById('tip')
document.getElementById('title').textContent = T.title

let crew = localStorage.getItem('crew') ?? 'people'
let town = { districts: [] }
let hits = []
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

for (const [id, name] of Object.entries(T.crews)) select.add(new Option(name, id, false, id === crew))
select.onchange = () => { crew = select.value; localStorage.setItem('crew', crew) }

// The crews' pictures, and each one painted in an agent's colour once: its accent mask, colour-blended.
const pictures = new Map(), painted = new Map()
function picture(name) {
  if (!pictures.has(name)) { const img = new Image(); img.src = `crews/${name}.png`; pictures.set(name, img) }
  const img = pictures.get(name)
  return img.complete && img.naturalWidth ? img : null
}
function sprite(pose, color) {
  const key = `${crew}-${pose}-${color}`
  if (painted.has(key)) return painted.get(key)
  const body = picture(`${crew}-${pose}`), tint = picture(`${crew}-${pose}-tint`)
  if (!body || !tint) return null
  const mask = new OffscreenCanvas(body.width, body.height), m = mask.getContext('2d')
  m.drawImage(tint, 0, 0); m.globalCompositeOperation = 'source-in'; m.fillStyle = color; m.fillRect(0, 0, body.width, body.height)
  const out = new OffscreenCanvas(body.width, body.height), o = out.getContext('2d')
  o.drawImage(body, 0, 0); o.globalCompositeOperation = 'color'; o.drawImage(mask, 0, 0)
  painted.set(key, out)
  return out
}

function dark() {
  const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) ?? [30, 30, 30]
  return 0.299 * r + 0.587 * g + 0.114 * b < 128
}

// --- layout: every house in one grid as wide as the sidebar; the roof's colour tells the project ---
function layout(width) {
  const cols = Math.max(1, Math.floor((width - 8) / TILE_W))
  const left = (width - cols * TILE_W) / 2
  const tiles = town.districts.flatMap((district, d) => district.houses.map((house) => ({ house, district, d })))
  tiles.forEach((tl, i) => Object.assign(tl, { x: left + (i % cols) * TILE_W, y: 6 + Math.floor(i / cols) * TILE_H }))
  return { tiles, height: 12 + Math.ceil(tiles.length / cols) * TILE_H }
}

// --- drawing ---
function quad(points, fill) {
  ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath()
  ctx.fillStyle = fill; ctx.fill()
}
const hue = (i) => ['#c0614f', '#4f86c0', '#5fa86a', '#b57ac9', '#d0a443', '#4fb0ad'][i % 6]

function tile({ house, district, d: districtIndex, x, y }, now, t, isDark) {
  const cx = x + TILE_W / 2, oy = y + 78, u = 6.4
  const P = (gx, gy, z = 0) => [cx + (gx - gy) * u, oy + (gx + gy) * u / 2 - z]
  // The lot, its front a pavement where the agents stand.
  quad([P(-6.5, -6.5), P(6.5, -6.5), P(6.5, 6.5), P(-6.5, 6.5)], isDark ? '#2b3a2e' : '#cfe3c8')
  quad([P(-6.5, 1.5), P(6.5, 1.5), P(6.5, 6.5), P(-6.5, 6.5)], isDark ? '#3a3a3c' : '#e4e1da')
  // The house at the back, its windows lit while someone works.
  const [a, b, c, d, h, r] = [-4.5, 1.5, -5.5, -1.5, 30, 14], mid = (c + d) / 2
  const busy = house.agents.some((ag) => ag.state === 'working')
  const wall = isDark ? '#bdb6aa' : '#efe9dd', side = isDark ? '#948d82' : '#d2cabb', roof = hue(districtIndex)
  quad([P(a, c, h), P(b, c, h), P(b, mid, h + r), P(a, mid, h + r)], shade(roof, -0.35))
  quad([P(a, d, 0), P(b, d, 0), P(b, d, h), P(a, d, h)], wall)
  quad([P(b, c, 0), P(b, d, 0), P(b, d, h), P(b, c, h)], side)
  quad([P(b, c, h), P(b, d, h), P(b, mid, h + r)], side)
  quad([P(a, d, h), P(b, d, h), P(b, mid, h + r), P(a, mid, h + r)], roof)
  const lit = busy ? '#ffd36b' : isDark ? '#2a2f38' : '#9aa6b5'
  for (const gx of [-3.8, 0]) quad([P(gx, d, 12), P(gx + 1.3, d, 12), P(gx + 1.3, d, 21), P(gx, d, 21)], lit)
  quad([P(b, c + 1.2, 12), P(b, c + 2.6, 12), P(b, c + 2.6, 21), P(b, c + 1.2, 21)], lit)
  quad([P(-2, d, 0), P(-0.7, d, 0), P(-0.7, d, 16), P(-2, d, 16)], shade(roof, -0.5))
  // Its agents in front.
  const shown = house.agents.slice(0, MAX_FIGURES)
  shown.forEach((agent, i) => figure(agent, cx + (i - (shown.length - 1) / 2) * 38, y + 120, now, t, house))
  if (house.agents.length > MAX_FIGURES) label(T.more(house.agents.length - MAX_FIGURES), cx + 66, y + 100, 10, 0.7)
  // Its project, in its roof's colour, and its branch.
  const bold = '700 11.5px system-ui, sans-serif', mono = '500 10.5px ui-monospace, monospace'
  label(fit(district.name, TILE_W - 10, bold), cx, y + TILE_H - 30, 0, 1, bold, shade(roof, isDark ? 0.25 : -0.15))
  label(fit(house.branch, TILE_W - 10, mono), cx, y + TILE_H - 15, 0, 0.75, mono)
}

function figure(agent, x, feet, now, t, house) {
  const style = kindStyle(agent.kind), p = pose(agent, now), seed = (x * 7.3) % 6
  const art = sprite(p, style.color)
  const k = crew === 'blobs' ? 0.17 : 0.215
  const bob = still ? 0 : p === 'celebrating' ? -Math.abs(Math.sin(t * 5 + seed)) * 3 : Math.sin(t * 1.8 + seed) * 0.7
  ctx.fillStyle = 'rgb(0 0 0 / .25)'; ctx.beginPath(); ctx.ellipse(x, feet, 13, 4, 0, 0, Math.PI * 2); ctx.fill()
  let top = feet - 40
  if (art) {
    const w = art.width * k, h = art.height * k
    ctx.drawImage(art, x - w / 2, feet + 6 * k - h + bob, w, h)
    top = feet - h + bob
  }
  // The pin with the agent's letters, the same in every pose.
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 12, feet - 6, 6.5, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = style.color; ctx.beginPath(); ctx.arc(x + 12, feet - 6, 5.3, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#fff'; ctx.font = '800 6px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(style.letters, x + 12, feet - 5.6)
  bubble(p, x, top, t + seed)
  hits.push({ x: x - 16, y: top, w: 32, h: feet - top + 4, agent, house, pose: p })
}

function bubble(p, x, top, t) {
  if (p === 'handRaised') {
    const y = top - 6 + (still ? 0 : Math.sin(t * 3) * 1.2)
    ctx.fillStyle = '#e5484d'; ctx.beginPath(); ctx.arc(x + 11, y, 7, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#fff'; ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x + 11, y + 0.5)
  } else if (p === 'resting') {
    for (let i = 0; i < 2; i++) {
      const k = still ? 0.3 + i * 0.3 : (t * 0.6 + i * 0.5) % 1
      ctx.globalAlpha = 1 - k; ctx.fillStyle = '#9aa0a6'; ctx.font = `700 ${8 + i * 2}px system-ui, sans-serif`
      ctx.fillText('z', x + 10 + k * 6, top + 4 - k * 12); ctx.globalAlpha = 1
    }
  } else if (p === 'celebrating' && !still) {
    const colors = ['#ffd43b', '#ff8fab', '#63e6be', '#ffa94d', '#74c0fc']
    for (let i = 0; i < 7; i++) {
      const fall = (t * 18 + i * 9) % 34
      ctx.globalAlpha = 1 - fall / 34; ctx.fillStyle = colors[i % colors.length]
      ctx.fillRect(x + Math.cos(i * 2.3) * 18, top - 14 + fall, 3, 2); ctx.globalAlpha = 1
    }
  }
}

function label(text, x, y, size, alpha, font, color) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color ?? getComputedStyle(document.body).color
  ctx.font = font ?? `600 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(text, x, y); ctx.globalAlpha = 1
}
function fit(text, width, font) {
  ctx.font = font
  if (ctx.measureText(text).width <= width) return text
  let s = text
  while (s.length > 1 && ctx.measureText(s + '…').width > width) s = s.slice(0, -1)
  return s + '…'
}
function shade(hex, by) {
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.round(by < 0 ? c * (1 + by) : c + (255 - c) * by)
  return `rgb(${f(n >> 16)} ${f((n >> 8) & 255)} ${f(n & 255)})`
}

let last = 0
function frame(ms) {
  requestAnimationFrame(frame)
  if (ms - last < 66) return   // about 15 frames a second: a sidebar, not a game
  last = ms
  const width = document.body.clientWidth, { tiles, height } = layout(width), dpr = devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); canvas.style.height = `${height}px`
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height)
  hits = []
  const now = Date.now(), t = still ? 0.4 : ms / 1000, isDark = dark()
  tiles.forEach((tl) => tile(tl, now, t, isDark))
}

// --- around the canvas: legend, words for screen readers, the hover card ---
function describe(agent, p) {
  return p === 'typing' ? T.working : p === 'handRaised' ? T.needs : p === 'celebrating' ? T.done : T.napping
}
function chrome() {
  const legend = document.getElementById('legend'), kinds = kindsIn(town)
  legend.replaceChildren(...(kinds.length ? kinds : Object.keys(KINDS).slice(0, 3)).map((kind) => {
    const s = kindStyle(kind), span = document.createElement('span'), i = document.createElement('i')
    i.style.background = s.color; i.textContent = s.letters; span.append(i, s.name); return span
  }), Object.assign(document.createElement('span'), { textContent: `❗ ${T.needsYou}` }))
  const empty = document.getElementById('empty')
  empty.hidden = town.districts.length > 0; empty.textContent = T.empty
  const now = Date.now()
  document.getElementById('spoken').replaceChildren(...town.districts.flatMap((d) => d.houses.flatMap((h) => h.agents.map((a) => {
    const li = document.createElement('li'); li.textContent = `${kindStyle(a.kind).name}, ${h.branch}: ${describe(a, pose(a, now))}${a.task ? ` · ${a.task}` : ''}`; return li
  }))))
  canvas.setAttribute('aria-label', T.title)
}
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
  const hit = hits.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)
  tip.hidden = !hit
  if (!hit) return
  const s = kindStyle(hit.agent.kind)
  tip.replaceChildren(
    Object.assign(document.createElement('strong'), { textContent: `${s.name} · ${describe(hit.agent, hit.pose)}` }),
    document.createElement('br'),
    Object.assign(document.createElement('span'), { textContent: hit.agent.task ?? hit.agent.title ?? hit.house.branch }))
  tip.style.left = `${Math.min(e.clientX + 12, innerWidth - 230)}px`; tip.style.top = `${e.clientY + 14}px`
})
canvas.addEventListener('mouseleave', () => { tip.hidden = true })

// --- data: ask the worker, again whenever it says something changed ---
async function refresh() {
  try {
    town = await orca.plugin.request('town.state', undefined, { timeoutMs: 20_000 })
  } catch (error) {
    town = { districts: [] }
    document.getElementById('empty').textContent = `${T.error} ${error.code ?? error.message}`
  }
  chrome()
  for (const p of POSES) for (const c of [...new Set(kindsIn(town).map((k) => kindStyle(k).color))]) sprite(p, c)
}
orca.plugin.on('town.changed', refresh)
setInterval(refresh, 30_000)   // cheering turns into napping by the clock; this keeps the words in step
void refresh()
requestAnimationFrame(frame)
