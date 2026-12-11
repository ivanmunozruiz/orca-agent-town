import { KINDS, kindStyle, kindsIn, places, pose, walk } from './model.mjs'

const es = (orca.locale ?? navigator.language ?? 'en').toLowerCase().startsWith('es')
const T = es
  ? { title: 'Pueblo de agentes', empty: 'No hay agentes en marcha. Arranca uno en un worktree y aparecerá aquí.',
      places: { working: 'Trabajando', needs: 'Te necesitan', done: 'Terminados' }, nobody: 'nadie por aquí',
      working: 'Trabajando', needs: 'Te necesita', done: 'Terminado', napping: 'Terminado, descansando', walking: 'De camino',
      agents: (n) => `${n} ${n === 1 ? 'agente' : 'agentes'}`, worktrees: (n) => `${n} worktrees`,
      more: (n) => `+${n}`, error: 'No pude leer los agentes de Orca:', needsYou: 'levanta la mano: te necesita',
      crews: { people: 'Personas', robots: 'Robots', blobs: 'Gominolas', penguins: 'Pingüinos', astronauts: 'Astronautas' } }
  : { title: 'Agent Town', empty: 'No agents running. Start one in a worktree and it shows up here.',
      places: { working: 'Working', needs: 'Need you', done: 'Done' }, nobody: 'nobody here',
      working: 'Working', needs: 'Needs you', done: 'Done', napping: 'Done, napping', walking: 'On the way',
      agents: (n) => `${n} ${n === 1 ? 'agent' : 'agents'}`, worktrees: (n) => `${n} worktrees`,
      more: (n) => `+${n}`, error: 'Could not read the agents from Orca:', needsYou: 'hand up: needs you',
      crews: { people: 'People', robots: 'Robots', blobs: 'Gumdrops', penguins: 'Penguins', astronauts: 'Astronauts' } }

const POSES = ['idle', 'typing', 'handRaised', 'celebrating', 'resting']
const TILE_W = 176, TILE_H = 172, SIGN_H = 30, MAX_FIGURES = 4
const canvas = document.getElementById('town'), ctx = canvas.getContext('2d')
const select = document.getElementById('crew'), tip = document.getElementById('tip')
document.getElementById('title').textContent = T.title

let crew = localStorage.getItem('crew') ?? 'people'
let town = { agents: [] }
let roofs = new Map()   // a project's colour, the same at the factory, the square and home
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

// --- layout: the three places side by side while they fit, else on the next row; a lot per project in each ---
function layout(width) {
  const cols = Math.max(1, Math.floor((width - 8) / TILE_W)), left = (width - cols * TILE_W) / 2
  const signs = [], tiles = []
  let x = 0, y = 8, rowH = 0
  for (const p of places(town)) {
    const lots = p.lots.length ? p.lots : [{ project: null, agents: [] }]
    const across = Math.min(lots.length, cols), h = SIGN_H + Math.ceil(lots.length / across) * TILE_H + 8
    if (x + across > cols) { x = 0; y += rowH; rowH = 0 }
    const ox = left + x * TILE_W
    signs.push({ place: p, x: ox + 6, y })
    lots.forEach((lot, i) => tiles.push({ place: p.name, lot, x: ox + (i % across) * TILE_W, y: y + SIGN_H + Math.floor(i / across) * TILE_H }))
    x += across; rowH = Math.max(rowH, h)
  }
  return { signs, tiles, height: y + rowH }
}

// --- drawing ---
function quad(points, fill) {
  ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath()
  ctx.fillStyle = fill; ctx.fill()
}
function oval(x, y, rx, ry, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill() }
const hue = (i) => ['#c0614f', '#4f86c0', '#5fa86a', '#b57ac9', '#d0a443', '#4fb0ad'][i % 6]
const roofOf = (project) => roofs.get(project) ?? '#8a8f98'

/** A block: its two front faces in shade, its top in `color` (hex). */
function box(P, a, b, c, d, z, h, color) {
  quad([P(a, d, z), P(b, d, z), P(b, d, z + h), P(a, d, z + h)], shade(color, -0.25))
  quad([P(b, c, z), P(b, d, z), P(b, d, z + h), P(b, c, z + h)], shade(color, -0.42))
  quad([P(a, c, z + h), P(b, c, z + h), P(b, d, z + h), P(a, d, z + h)], color)
}

/** A lot: its ground, its building at the back, its name and worktree underneath. Its agents come later. */
function tile({ place, lot, x, y }, t, isDark) {
  const cx = x + TILE_W / 2, oy = y + 78, u = 6.4
  const P = (gx, gy, z = 0) => [cx + (gx - gy) * u, oy + (gx + gy) * u / 2 - z]
  const busy = lot.agents.length > 0, roof = lot.project ? roofOf(lot.project) : '#8a8f98'
  ctx.globalAlpha = busy ? 1 : 0.45
  if (place === 'working') {
    quad([P(-6.5, -6.5), P(6.5, -6.5), P(6.5, 6.5), P(-6.5, 6.5)], isDark ? '#353537' : '#dcd9d2')
    quad([P(-6.5, -6.5), P(6.5, -6.5), P(6.5, -4), P(-6.5, -4)], isDark ? '#2b3a2e' : '#cfe3c8')
    factory(P, busy, t, isDark, roof)
  } else if (place === 'needs') {
    quad([P(-6.5, -6.5), P(6.5, -6.5), P(6.5, 6.5), P(-6.5, 6.5)], isDark ? '#4a443d' : '#e9e1d1')
    for (let i = -4; i <= 4; i += 2.6) quad([P(i, -6.5), P(i + 0.08, -6.5), P(i + 0.08, 6.5), P(i, 6.5)], isDark ? '#3e3933' : '#ddd3c0')
    plaza(P, t, isDark, roof)
  } else {
    quad([P(-6.5, -6.5), P(6.5, -6.5), P(6.5, 6.5), P(-6.5, 6.5)], isDark ? '#2b3a2e' : '#cfe3c8')
    quad([P(-6.5, 1.5), P(6.5, 1.5), P(6.5, 6.5), P(-6.5, 6.5)], isDark ? '#3a3a3c' : '#e4e1da')
    house(P, roof, isDark)
  }
  ctx.globalAlpha = 1
  // Its project, in its colour, and which worktree (or how many).
  const bold = '700 11.5px system-ui, sans-serif', mono = '500 10.5px ui-monospace, monospace'
  if (!lot.project) return label(T.nobody, cx, y + TILE_H - 22, 0, 0.45, '500 11px system-ui, sans-serif')
  const tags = [...new Set(lot.agents.map((a) => a.tag))]
  if (lot.agents.length > MAX_FIGURES) pill(T.more(lot.agents.length - MAX_FIGURES), cx + 80, y + 92)
  label(fit(lot.project, TILE_W - 10, bold), cx, y + TILE_H - 30, 0, 1, bold, shade(roof, isDark ? 0.25 : -0.15))
  const under = tags.length > 1 ? T.worktrees(tags.length) : tags[0] !== lot.project ? tags[0] : T.agents(lot.agents.length)
  label(fit(under, TILE_W - 10, mono), cx, y + TILE_H - 15, 0, 0.75, mono)
}

function factory(P, busy, t, isDark, roof) {
  const brick = '#a4513b', [a, b, c, d, h] = [-5, 2.5, -5.5, -1.8, 24]
  const stacks = [[-4.2, 42], [-2.3, 48]]
  for (const [gx, top] of stacks) chimney(P(gx, c + 0.8, h), P(gx, c + 0.8, top), brick)
  box(P, a, b, c, d, 0, h, brick)
  const lit = busy ? '#ffd36b' : isDark ? '#2a2f38' : '#9aa6b5'
  for (let i = 0; i < 4; i++) { const gx = a + 0.45 + i * 1.85; quad([P(gx, d, 9), P(gx + 1.05, d, 9), P(gx + 1.05, d, 17), P(gx, d, 17)], lit) }
  for (let i = 0; i < 2; i++) { const gy = c + 0.5 + i * 1.75; quad([P(b, gy, 9), P(b, gy + 1, 9), P(b, gy + 1, 17), P(b, gy, 17)], lit) }
  // A saw-tooth roof, its glass lit while someone works, and a stripe of the project's colour.
  const teeth = 3, w = (b - a) / teeth
  for (let i = 0; i < teeth; i++) {
    const a0 = a + i * w, a1 = a0 + w
    quad([P(a0, c, h), P(a1, c, h + 8), P(a1, d, h + 8), P(a0, d, h)], isDark ? '#5a5a5c' : '#a3a3a3')
    quad([P(a1, c, h), P(a1, d, h), P(a1, d, h + 8), P(a1, c, h + 8)], busy ? '#f2c25f' : isDark ? '#30343c' : '#8c97a5')
    quad([P(a0, d, h), P(a1, d, h + 8), P(a1, d, h)], shade(brick, -0.35))
  }
  quad([P(a, d, h - 3), P(b, d, h - 3), P(b, d, h), P(a, d, h)], roof)
  // More work, more smoke.
  if (!busy) return
  for (const [n, [gx, top]] of stacks.entries()) {
    const [bx, by] = P(gx, c + 0.8, top + 2)
    for (let k = 0; k < 4; k++) {
      const life = (t * 0.3 + k / 4 + n * 0.37) % 1, r = 3 + life * 8
      ctx.globalAlpha = 0.45 * (1 - life) * Math.min(1, life * 8)
      oval(bx + life * 22 + Math.sin(t + k) * 2, by - life * 30, r, r, isDark ? '#cfcfcf' : '#9a9a9a')
    }
    ctx.globalAlpha = 1
  }
}
function chimney([x, bottom], [, top], brick) {
  const r = 4.5, g = ctx.createLinearGradient(x - r, 0, x + r, 0)
  g.addColorStop(0, shade(brick, -0.1)); g.addColorStop(1, shade(brick, -0.45))
  ctx.fillStyle = g; ctx.fillRect(x - r, top, 2 * r, bottom - top)
  ctx.fillStyle = '#ddd'; ctx.fillRect(x - r, top + 4, 2 * r, 3)
  oval(x, top, r, r / 2, '#1d1d1d')
}

function plaza(P, t, isDark, roof) {
  // A fountain in the middle, its jet playing; a lamp post and a tree at the sides.
  const [fx, fy] = P(-2.6, -2.6)
  oval(fx, fy + 3, 31, 15, isDark ? '#6b645b' : '#b9ad99')
  oval(fx, fy, 31, 15, isDark ? '#8c847a' : '#d6ccb9')
  oval(fx, fy, 26, 12, isDark ? '#2f5d86' : '#7fb3dd')
  oval(fx - 6, fy - 2, 9, 3, isDark ? 'rgb(255 255 255 / .12)' : 'rgb(255 255 255 / .35)')
  ctx.fillStyle = isDark ? '#8c847a' : '#cbbfa9'; ctx.fillRect(fx - 2.5, fy - 20, 5, 20)
  oval(fx, fy - 20, 9, 4, isDark ? '#8c847a' : '#d6ccb9')
  for (let k = 0; k < 8; k++) {
    const life = still ? k / 8 : (t * 0.9 + k / 8) % 1, side = k % 2 ? 1 : -1
    oval(fx + side * life * 15, fy - 24 - Math.sin(life * Math.PI) * 10 + life * 10, 1.4, 1.4, isDark ? '#9cc9f0' : '#4f93cf')
  }
  const [lx, ly] = P(3.6, -5)
  ctx.fillStyle = isDark ? '#55595f' : '#6b7078'; ctx.fillRect(lx - 1, ly - 40, 2, 40)
  oval(lx, ly - 42, 4.5, 4.5, '#ffd36b')
  const [tx, ty] = P(-5.4, 0.6)
  ctx.fillStyle = '#6b4a30'; ctx.fillRect(tx - 2, ty - 18, 4, 18)
  oval(tx, ty - 28, 13, 13, isDark ? '#3f7a4c' : '#67a673')
  oval(tx - 4, ty - 32, 6, 6, isDark ? '#4b8c58' : '#7dbb88')
  // A notice board in the project's colour: "come and see".
  box(P, 1.8, 3.4, -6, -5.6, 0, 22, roof)
  ctx.fillStyle = '#fff'; ctx.font = '900 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const [nx, ny] = P(2.6, -5.6, 13); ctx.fillText('!', nx, ny)
}

function house(P, roof, isDark) {
  const [a, b, c, d, h, r] = [-4.5, 1.5, -5.5, -1.5, 30, 14], mid = (c + d) / 2
  const wall = isDark ? '#bdb6aa' : '#efe9dd', side = isDark ? '#948d82' : '#d2cabb'
  quad([P(a, c, h), P(b, c, h), P(b, mid, h + r), P(a, mid, h + r)], shade(roof, -0.35))
  quad([P(a, d, 0), P(b, d, 0), P(b, d, h), P(a, d, h)], wall)
  quad([P(b, c, 0), P(b, d, 0), P(b, d, h), P(b, c, h)], side)
  quad([P(b, c, h), P(b, d, h), P(b, mid, h + r)], side)
  quad([P(a, d, h), P(b, d, h), P(b, mid, h + r), P(a, mid, h + r)], roof)
  const lit = isDark ? '#5c5340' : '#f4e3b5'
  for (const gx of [-3.8, 0]) quad([P(gx, d, 12), P(gx + 1.3, d, 12), P(gx + 1.3, d, 21), P(gx, d, 21)], lit)
  quad([P(b, c + 1.2, 12), P(b, c + 2.6, 12), P(b, c + 2.6, 21), P(b, c + 1.2, 21)], lit)
  quad([P(-2, d, 0), P(-0.7, d, 0), P(-0.7, d, 16), P(-2, d, 16)], shade(roof, -0.5))
}

/** A place's sign, like a street sign: a dot of its colour, its name and how many are there. */
function sign({ place, x, y }, isDark) {
  const text = T.places[place.name].toUpperCase(), n = String(place.count), font = '700 10.5px ui-monospace, monospace'
  ctx.font = font
  const w = ctx.measureText(text).width + ctx.measureText(n).width + 40
  ctx.fillStyle = isDark ? 'rgb(15 15 15 / .85)' : 'rgb(255 255 255 / .94)'
  ctx.strokeStyle = isDark ? '#5c5c5c' : '#bdbdbd'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.roundRect(x, y + 3, w, 21, 6); ctx.fill(); ctx.stroke()
  oval(x + 11, y + 13.5, 4, 4, { working: '#f0a73a', needs: '#e5484d', done: '#46a758' }[place.name])
  ctx.fillStyle = getComputedStyle(document.body).color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  ctx.fillText(text, x + 21, y + 14); ctx.globalAlpha = 0.6; ctx.fillText(n, x + w - 8 - ctx.measureText(n).width, y + 14); ctx.globalAlpha = 1
}

/** Where each lot's agents stand, in front of its building; the walk starts from wherever they stood. */
function spots({ lot, x, y }) {
  const cx = x + TILE_W / 2, shown = lot.agents.slice(0, MAX_FIGURES), mixed = new Set(lot.agents.map((a) => a.tag)).size > 1
  return shown.map((agent, i) => ({ agent, x: cx + (i - (shown.length - 1) / 2) * 38, feet: y + 120, tag: mixed ? agent.tag : null, row: i % 2 }))
}

function figure({ agent, x, feet, moving, tag, row }, now, t) {
  const style = kindStyle(agent.kind), p = moving ? 'idle' : pose(agent, now), seed = (agent.id ?? agent.tag).length % 6
  const art = sprite(p, style.color)
  const k = crew === 'blobs' ? 0.17 : 0.215
  const bob = still ? 0 : moving ? -Math.abs(Math.sin(t * 10)) * 2 : p === 'celebrating' ? -Math.abs(Math.sin(t * 5 + seed)) * 3 : Math.sin(t * 1.8 + seed) * 0.7
  oval(x, feet, 13, 4, 'rgb(0 0 0 / .25)')
  let top = feet - 40
  if (art) {
    const w = art.width * k, h = art.height * k
    ctx.save(); ctx.translate(x, feet)
    if (moving && !still) ctx.rotate(Math.sin(t * 10) * 0.09)   // a waddle on the way
    ctx.drawImage(art, -w / 2, 6 * k - h + bob, w, h); ctx.restore()
    top = feet - h + bob
  }
  // The pin with the agent's letters, the same in every pose.
  oval(x + 12, feet - 6, 6.5, 6.5, '#fff'); oval(x + 12, feet - 6, 5.3, 5.3, style.color)
  ctx.fillStyle = '#fff'; ctx.font = '800 6px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(style.letters, x + 12, feet - 5.6)
  if (!moving) bubble(p, x, top, t + seed)
  if (tag) pill(fit(tag, 70, '600 9.5px ui-monospace, monospace'), x, top - (p === 'handRaised' ? 22 : 12) - row * 13)
  hits.push({ x: x - 16, y: top, w: 32, h: feet - top + 4, agent, pose: moving ? 'walking' : p })
}

function pill(text, x, y) {
  ctx.font = '600 9.5px ui-monospace, monospace'
  const w = ctx.measureText(text).width + 10
  ctx.fillStyle = 'rgb(15 15 15 / .82)'; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 7, w, 14, 7); ctx.fill()
  ctx.fillStyle = '#f2f2f2'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5)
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

const at = new Map()   // where each agent stands now: a change of place is a walk from here
let last = 0, lastWidth = 0
function frame(ms) {
  requestAnimationFrame(frame)
  if (ms - last < 66) return   // about 15 frames a second: a sidebar, not a game
  const dt = Math.min(0.2, (ms - last) / 1000)
  last = ms
  const width = document.body.clientWidth, { signs, tiles, height } = layout(width), dpr = devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); canvas.style.height = `${height}px`
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height)
  hits = []
  const now = Date.now(), t = still ? 0.4 : ms / 1000, isDark = dark(), snap = still || width !== lastWidth
  lastWidth = width
  const people = []
  for (const tl of tiles) { tile(tl, t, isDark); people.push(...spots(tl)) }
  for (const s of signs) sign(s, isDark)
  for (const p of people) {
    const from = p.agent.id && !snap ? at.get(p.agent.id) : null
    const step = from ? walk(from, { x: p.x, y: p.feet }, dt) : { x: p.x, y: p.feet, moving: false }
    if (p.agent.id) at.set(p.agent.id, step)
    Object.assign(p, { x: step.x, feet: step.y, moving: step.moving })
  }
  const here = new Set(people.map((p) => p.agent.id))
  for (const id of at.keys()) if (!here.has(id)) at.delete(id)
  people.sort((a, b) => a.feet - b.feet).forEach((p) => figure(p, now, t))
}

// --- around the canvas: legend, words for screen readers, the hover card ---
function describe(agent, p) {
  return p === 'walking' ? T.walking : p === 'typing' ? T.working : p === 'handRaised' ? T.needs : p === 'celebrating' ? T.done : T.napping
}
function chrome() {
  const legend = document.getElementById('legend'), kinds = kindsIn(town)
  legend.replaceChildren(...(kinds.length ? kinds : Object.keys(KINDS).slice(0, 3)).map((kind) => {
    const s = kindStyle(kind), span = document.createElement('span'), i = document.createElement('i')
    i.style.background = s.color; i.textContent = s.letters; span.append(i, s.name); return span
  }), Object.assign(document.createElement('span'), { textContent: `❗ ${T.needsYou}` }))
  const empty = document.getElementById('empty')
  empty.hidden = town.agents.length > 0; empty.textContent = T.empty
  const now = Date.now()
  document.getElementById('spoken').replaceChildren(...town.agents.map((a) => {
    const li = document.createElement('li'); li.textContent = `${kindStyle(a.kind).name}, ${a.project} · ${a.tag}: ${describe(a, pose(a, now))}${a.task ? ` · ${a.task}` : ''}`; return li
  }))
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
    Object.assign(document.createElement('span'), { textContent: `${hit.agent.project} · ${hit.agent.tag}` }),
    ...(hit.agent.task ?? hit.agent.title ? [document.createElement('br'), Object.assign(document.createElement('span'), { textContent: hit.agent.task ?? hit.agent.title })] : []))
  tip.style.left = `${Math.min(e.clientX + 12, innerWidth - 230)}px`; tip.style.top = `${e.clientY + 14}px`
})
canvas.addEventListener('mouseleave', () => { tip.hidden = true })

// --- data: ask the worker, again whenever it says something changed ---
async function refresh() {
  try {
    town = await orca.plugin.request('town.state', undefined, { timeoutMs: 20_000 })
  } catch (error) {
    town = { agents: [] }
    document.getElementById('empty').textContent = `${T.error} ${error.code ?? error.message}`
  }
  roofs = new Map([...new Set(town.agents.map((a) => a.project))].map((p, i) => [p, hue(i)]))
  chrome()
  for (const p of POSES) for (const c of [...new Set(kindsIn(town).map((k) => kindStyle(k).color))]) sprite(p, c)
}
orca.plugin.on('town.changed', refresh)
setInterval(refresh, 30_000)   // cheering turns into napping by the clock; this keeps the words in step
void refresh()
requestAnimationFrame(frame)
