import { BAND, KINDS, kindStyle, kindsIn, plan, pose, route, walking } from './model.mjs'

const es = (orca.locale ?? navigator.language ?? 'en').toLowerCase().startsWith('es')
const T = es
  ? { title: 'Pueblo de agentes', empty: 'No hay agentes en marcha. Arranca uno en un worktree y aparecerá aquí.',
      places: { working: 'Trabajando', needs: 'Te necesitan', done: 'Terminados' },
      working: 'Trabajando', needs: 'Te necesita', done: 'Terminado', napping: 'Terminado, descansando', walking: 'De camino',
      error: 'No pude leer los agentes de Orca:', needsYou: 'levanta la mano: te necesita',
      crews: { people: 'Personas', robots: 'Robots', blobs: 'Gominolas', penguins: 'Pingüinos', astronauts: 'Astronautas' } }
  : { title: 'Agent Town', empty: 'No agents running. Start one in a worktree and it shows up here.',
      places: { working: 'Working', needs: 'Need you', done: 'Done' },
      working: 'Working', needs: 'Needs you', done: 'Done', napping: 'Done, napping', walking: 'On the way',
      error: 'Could not read the agents from Orca:', needsYou: 'hand up: needs you',
      crews: { people: 'People', robots: 'Robots', blobs: 'Gumdrops', penguins: 'Penguins', astronauts: 'Astronauts' } }

const POSES = ['idle', 'typing', 'handRaised', 'celebrating', 'resting']
const canvas = document.getElementById('town'), ctx = canvas.getContext('2d')
const select = document.getElementById('crew'), tip = document.getElementById('tip')
document.getElementById('title').textContent = T.title

let crew = localStorage.getItem('crew')
if (!(crew in T.crews)) crew = 'people'   // only a crew we ship: it names the pictures' files
let town = { agents: [] }, scene = plan(town)
let colours = new Map()   // a project's colour: its houses' roofs and its sign
const walks = new Map()   // id → { path, start }: on the road from its old place to its new one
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
function sprite(p, color) {
  const key = `${crew}-${p}-${color}`
  if (painted.has(key)) return painted.get(key)
  const body = picture(`${crew}-${p}`), tint = picture(`${crew}-${p}-tint`)
  if (!body || !tint) return null
  const mask = new OffscreenCanvas(body.width, body.height), m = mask.getContext('2d')
  m.drawImage(tint, 0, 0); m.globalCompositeOperation = 'source-in'; m.fillStyle = color; m.fillRect(0, 0, body.width, body.height)
  const out = new OffscreenCanvas(body.width, body.height), o = out.getContext('2d')
  o.drawImage(body, 0, 0); o.globalCompositeOperation = 'color'; o.drawImage(mask, 0, 0)
  painted.set(key, out)
  return out
}

// --- colours, like the AgentPilot town's ---
function palette(dark) {
  return dark
    ? { pavement: '#303030', road: '#161616', lane: '#5c5c5c', lot: '#282828', curb: '#404040', grass: '#29402e', water: '#2b5280',
        lit: '#ffcc6b', unlit: '#242424', smoke: '#cccccc', ink: '#e6e6e6', label: 'rgb(15 15 15 / .85)', edge: '#5c5c5c', wall: '#cccccc', side: '#a8a8a8', stone: '#8c847a' }
    : { pavement: '#d6d6d6', road: '#858585', lane: '#f5f5f5', lot: '#f6f6f6', curb: '#c2c2c2', grass: '#a8d19e', water: '#80b3e0',
        lit: '#fce08f', unlit: '#99b8d1', smoke: '#949494', ink: '#262626', label: 'rgb(255 255 255 / .94)', edge: '#bdbdbd', wall: '#eeeeee', side: '#cccccc', stone: '#cbbfa9' }
}
const BRICK = '#994d42', WOOD = '#7a6147', LEAF = '#458052'
const HUES = ['#5c9eeb', '#e68c4d', '#80bf73', '#bf80d9', '#ebbf4d', '#66bfbf']
function shade(hex, by) {
  const n = parseInt(hex.slice(1), 16), f = (c) => Math.round(by < 0 ? c * (1 + by) : c + (255 - c) * by)
  return `rgb(${f(n >> 16)} ${f((n >> 8) & 255)} ${f(n & 255)})`
}
function isDark() {
  const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) ?? [30, 30, 30]
  return 0.299 * r + 0.587 * g + 0.114 * b < 128
}

// --- the camera: the whole town as wide as the sidebar; heights are AgentPilot's points at 18 a grid step ---
let u = 18, ox = 0, oy = 0, W = 0, dark = true, C = palette(true), t = 0
const P = (gx, gy, z = 0) => [ox + (gx - gy) * u, oy + ((gx + gy) * u) / 2 - (z * u) / 18]
function frameTown(width) {
  const xs = [], ys = []
  for (const b of scene.blocks) {
    const { x0, y0, x1, y1 } = b.area
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { xs.push(x - y); ys.push((x + y) / 2) }
  }
  for (const p of scene.road) { xs.push(p.x - p.y); ys.push((p.x + p.y) / 2) }
  const minX = Math.min(...xs) - 0.8, maxX = Math.max(...xs) + 0.8, top = Math.min(...ys) - 8.4, bottom = Math.max(...ys) + 1.6
  W = width
  u = Math.max(10, Math.min(26, width / (maxX - minX)))
  ox = width / 2 - ((minX + maxX) / 2) * u
  oy = -top * u
  return (bottom - top) * u
}

// --- drawing helpers ---
function poly(points, fill) {
  ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath()
  ctx.fillStyle = fill; ctx.fill()
}
function oval(x, y, rx, ry, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill() }
const tile = (x0, y0, x1, y1, z = 0) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)]
/** A block: two front faces in shade and its top in `color` (hex). */
function box(x0, y0, x1, y1, z, h, color) {
  poly([P(x0, y1, z), P(x1, y1, z), P(x1, y1, z + h), P(x0, y1, z + h)], shade(color, -0.25))
  poly([P(x1, y0, z), P(x1, y1, z), P(x1, y1, z + h), P(x1, y0, z + h)], shade(color, -0.42))
  poly(tile(x0, y0, x1, y1, z + h), color)
}
const front = (y, x0, x1, z0, z1) => [P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)]
const side = (x, y0, y1, z0, z1) => [P(x, y0, z0), P(x, y1, z0), P(x, y1, z1), P(x, y0, z1)]
const px = (n) => (n * u) / 18   // AgentPilot points to pixels at this zoom

// --- the ground: the road with its pavements and lane, and the blocks ---
function ground() {
  const line = scene.road
  for (const [w, colour] of [[0.95, C.pavement], [0.6, C.road]]) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i]
      poly(tile(Math.min(a.x, b.x) - w, Math.min(a.y, b.y) - w, Math.max(a.x, b.x) + w, Math.max(a.y, b.y) + w), colour)
    }
  }
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d
    for (let k = 0.9; k < d - 0.9; k += 1.1) {
      const p = { x: a.x + ux * k, y: a.y + uy * k }, q = { x: a.x + ux * (k + 0.5), y: a.y + uy * (k + 0.5) }
      poly(tile(Math.min(p.x, q.x) - 0.05, Math.min(p.y, q.y) - 0.05, Math.max(p.x, q.x) + 0.05, Math.max(p.y, q.y) + 0.05), C.lane)
    }
  }
  for (const b of scene.blocks) {
    const { x0, y0, x1, y1 } = b.area, green = b.kind === 'district' || b.kind === 'park'
    poly(tile(x0, y0, x1, y1), green ? C.grass : C.lot)
    if (b.kind === 'district') poly(tile(x0 + 0.3, y0 + 0.2, x1 - 0.3, y1 - 0.25), C.lot)
    if (b.kind === 'plaza') for (let k = 1; k < 7; k++) poly(tile(x0 + k, y0 + 0.2, x0 + k + 0.04, y1 - 0.2), C.curb)
    if (b.kind === 'park') { poly(tile(x0 + 1.2, y0 + 1, x0 + 4.6, y0 + 2.8), C.water) }
    ctx.strokeStyle = C.curb; ctx.lineWidth = 1.2; ctx.beginPath(); tile(x0, y0, x1, y1).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke()
  }
}

// --- buildings ---
/** Trabajando: a brick factory with a saw-tooth roof and lit windows, its chimneys smoking with the work inside. */
function factory(b) {
  const { x0, y0 } = b.area, f = { x0: x0 + 0.5, y0: y0 + 0.4, x1: x0 + 5.6, y1: y0 + 2.9 }, h = 40, n = b.agents.length
  const stacks = [[f.x0 + 0.6, 92], [f.x0 + 1.7, 104], [f.x0 + 2.8, 86]]
  for (const [x, top] of stacks) chimney(x, f.y0 + 0.5, h, top)
  box(f.x0, f.y0, f.x1, f.y1, 0, h, BRICK)
  for (let row = 0; row < 2; row++) {
    const z = 8 + row * 15
    for (let i = 0; i < 6; i++) { const x = f.x0 + 0.3 + i * 0.82; if (row === 0 && (i === 2 || i === 3)) continue; poly(front(f.y1, x, x + 0.48, z, z + 9), n && (i + row) % 4 ? C.lit : C.unlit) }
    for (let i = 0; i < 2; i++) { const y = f.y0 + 0.4 + i * 1.05; poly(side(f.x1, y, y + 0.5, z, z + 9), n && (i + row) % 3 ? C.lit : C.unlit) }
  }
  poly(front(f.y1, f.x0 + 1.95, f.x0 + 3.05, 0, 17), '#333')
  gear(...P(f.x0 + 2.5, f.y1, 29), n ? t * 0.8 : 0)
  const teeth = 3, w = (f.x1 - f.x0) / teeth
  for (let i = 0; i < teeth; i++) {
    const a0 = f.x0 + i * w, a1 = a0 + w
    poly([P(a0, f.y0, h), P(a1, f.y0, h + 12), P(a1, f.y1, h + 12), P(a0, f.y1, h)], dark ? '#5c5c5c' : '#9e9e9e')
    poly(side(a1, f.y0, f.y1, h, h + 12), n ? C.lit : C.unlit)
    poly([P(a0, f.y1, h), P(a1, f.y1, h + 12), P(a1, f.y1, h)], shade(BRICK, -0.35))
  }
  // More work, more smoke.
  if (!n || still) return
  const lit = Math.min(3, 1 + Math.floor(n / 4)), puffs = Math.min(9, 2 + Math.floor(n / 2))
  stacks.slice(0, lit).forEach(([x, top], k) => {
    const [bx, by] = P(x, f.y0 + 0.5, top + 2)
    for (let i = 0; i < puffs; i++) {
      const life = (t * 0.32 + i / puffs + k * 0.37) % 1, r = px(4 + life * 12)
      ctx.globalAlpha = 0.5 * (1 - life) * Math.min(1, life * 8)
      oval(bx + px(life * 30 + Math.sin(t * 0.9 + i) * 3), by - px(life * 64), r, r, C.smoke)
    }
    ctx.globalAlpha = 1
  })
}
function chimney(gx, gy, z0, z1) {
  const [x, bottom] = P(gx, gy, z0), [, top] = P(gx, gy, z1), r = px(6.5), g = ctx.createLinearGradient(x - r, 0, x + r, 0)
  g.addColorStop(0, shade(BRICK, -0.15)); g.addColorStop(1, shade(BRICK, -0.45))
  ctx.fillStyle = g; ctx.fillRect(x - r, top, 2 * r, bottom - top)
  ctx.fillStyle = '#d9d9d9'; ctx.fillRect(x - r, top + px(5), 2 * r, px(4))
  oval(x, top, r, r / 2, '#1f1f1f')
}
function gear(x, y, a) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#c7c7c7'
  for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-px(1.8), -px(8.5), px(3.6), px(4)) }
  ctx.beginPath(); ctx.arc(0, 0, px(6), 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = shade(BRICK, -0.3); ctx.beginPath(); ctx.arc(0, 0, px(2.4), 0, Math.PI * 2); ctx.fill(); ctx.restore()
}

/** Te necesitan: a square with a fountain and a bell tower whose bell swings while someone is waiting for you. */
function plaza(b) {
  const { x0, y0 } = b.area
  // The fountain.
  const [fx, fy] = P(x0 + 4.4, y0 + 1.9), rx = 1.35 * u * Math.SQRT2
  oval(fx, fy + px(4), rx, rx / 2, shade(C.stone, -0.25))
  oval(fx, fy, rx, rx / 2, C.stone)
  oval(fx, fy, rx * 0.84, rx * 0.42, C.water)
  ctx.fillStyle = C.stone; ctx.fillRect(fx - px(3), fy - px(20), px(6), px(20)); oval(fx, fy - px(20), px(9), px(4), C.stone)
  for (let k = 0; k < 10; k++) {
    const life = still ? k / 10 : (t * 0.9 + k / 10) % 1, dir = k % 2 ? 1 : -1
    oval(fx + dir * px(life * 18), fy - px(24 + Math.sin(life * Math.PI) * 12 - life * 14), px(1.6), px(1.6), '#9cc9f0')
  }
}
function bellTower(b) {
  const { x0, y0 } = b.area, n = b.agents.length, x = x0 + 0.5, y = y0 + 0.5, s = 1.5
  box(x, y, x + s, y + s, 0, 70, C.stone)
  box(x - 0.1, y - 0.1, x + s + 0.1, y + s + 0.1, 70, 4, '#6f6a62')
  // The belfry: dark arches and the bell, swinging while someone waits.
  poly(front(y + s, x + 0.2, x + s - 0.2, 76, 96), '#2a2522'); poly(side(x + s, y + 0.2, y + s - 0.2, 76, 96), '#211d1a')
  const [bx, by] = P(x + s / 2, y + s, 92), swing = n && !still ? Math.sin(t * 6) * 0.45 : 0
  ctx.save(); ctx.translate(bx, by); ctx.rotate(swing); ctx.fillStyle = '#e0b13c'
  ctx.beginPath(); ctx.moveTo(-px(5), px(10)); ctx.quadraticCurveTo(-px(5), -px(2), 0, -px(2)); ctx.quadraticCurveTo(px(5), -px(2), px(5), px(10)); ctx.closePath(); ctx.fill()
  ctx.restore()
  box(x - 0.1, y - 0.1, x + s + 0.1, y + s + 0.1, 96, 4, '#6f6a62')
  const [tx, ty] = P(x + s / 2, y + s / 2, 128), corners = [P(x - 0.1, y - 0.1, 100), P(x + s + 0.1, y - 0.1, 100), P(x + s + 0.1, y + s + 0.1, 100), P(x - 0.1, y + s + 0.1, 100)]
  poly([corners[1], corners[2], [tx, ty]], shade('#b5493b', -0.35)); poly([corners[2], corners[3], [tx, ty]], '#b5493b')
  // Rings in the air while it swings.
  if (n && !still) for (let k = 0; k < 2; k++) {
    const life = (t * 0.8 + k / 2) % 1
    ctx.strokeStyle = `rgb(229 72 77 / ${0.8 * (1 - life)})`; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(bx, by + px(4), px(10 + life * 22), -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke()
  }
}

/** A finished agent's little house in its project's colours, with a lit round window and the door it stands at. */
function pod(r, roof) {
  const h = 15, mid = (r.y0 + r.y1) / 2
  box(r.x0, r.y0, r.x1, r.y1, 0, h, C.wall)
  poly([P(r.x0, r.y0, h), P(r.x1, r.y0, h), P(r.x1, mid, h + 10), P(r.x0, mid, h + 10)], roof)
  poly([P(r.x0, r.y1, h), P(r.x1, r.y1, h), P(r.x1, mid, h + 10), P(r.x0, mid, h + 10)], shade(roof, -0.22))
  poly([P(r.x1, r.y0, h), P(r.x1, r.y1, h), P(r.x1, mid, h + 10)], C.side)
  poly(front(r.y1, (r.x0 + r.x1) / 2 - 0.22, (r.x0 + r.x1) / 2 + 0.22, 0, 9), shade(roof, -0.45))
  const [wx, wy] = P(r.x1, mid, 8.5); oval(wx, wy, px(2.6), px(3), C.lit)
}
function tree(gx, gy, r) {
  box(gx - 0.1, gy - 0.1, gx + 0.1, gy + 0.1, 0, r + 8, '#553f2e')
  const [x, y] = P(gx, gy, r + 20)
  oval(x, y, px(r), px(r), LEAF); oval(x - px(r * 0.1), y - px(r * 0.35), px(r * 0.5), px(r * 0.4), 'rgb(255 255 255 / .12)')
}
function bench(gx, gy) {
  box(gx, gy, gx + 1.6, gy + 0.35, 0, 6, WOOD); box(gx, gy - 0.2, gx + 1.6, gy - 0.05, 0, 12, '#5f4b37')
}
function lamp(gx, gy) {
  box(gx, gy, gx + 0.12, gy + 0.12, 0, 44, '#737373')
  const [x, y] = P(gx + 0.06, gy + 0.06, 46), g = ctx.createRadialGradient(x, y, 0, x, y, px(12))
  g.addColorStop(0, 'rgb(255 204 107 / .45)'); g.addColorStop(1, 'rgb(255 204 107 / 0)')
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, px(12), 0, Math.PI * 2); ctx.fill(); oval(x, y, px(3.5), px(3.5), C.lit)
}

// --- labels ---
function pill(text, x, y, { font = '600 9.5px ui-monospace, monospace', fill = C.label, ink = C.ink, edge = true, radius, align = 'center' } = {}) {
  ctx.font = font
  const w = ctx.measureText(text).width + 10, h = 15
  const left = Math.max(3, Math.min(W - w - 3, align === 'center' ? x - w / 2 : align === 'right' ? x - w : x))   // never off the sidebar
  ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(left, y - h / 2, w, h, radius ?? h / 2); ctx.fill()
  if (edge) { ctx.strokeStyle = C.edge; ctx.lineWidth = 0.6; ctx.stroke() }
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, left + w / 2, y + 0.5)
  return w
}
/** A billboard over a place: a dot of its colour, its name and how many are there. */
function billboard(place, [x, y]) {
  const text = `${T.places[place].toUpperCase()}  ${scene.counts[place]}`, font = '700 10px ui-monospace, monospace'
  ctx.font = font
  const w = ctx.measureText(text).width + 30
  ctx.fillStyle = C.label; ctx.strokeStyle = C.edge; ctx.lineWidth = 0.8
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 10, w, 20, 6); ctx.fill(); ctx.stroke()
  oval(x - w / 2 + 11, y, 4, 4, { working: '#f0a73a', needs: '#e5484d', done: '#46a758' }[place])
  ctx.fillStyle = C.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x - w / 2 + 20, y + 0.5)
}
function fit(text, width, font) {
  ctx.font = font
  if (ctx.measureText(text).width <= width) return text
  let s = text
  while (s.length > 1 && ctx.measureText(s + '…').width > width) s = s.slice(0, -1)
  return s + '…'
}

// --- people ---
function figure(p, now) {
  const { agent } = p, style = kindStyle(agent.kind), seed = (agent.id ?? agent.tag).length % 6
  const shown = p.walking ? 'idle' : pose(agent, now), art = sprite(shown, style.color)
  const k = ((crew === 'blobs' ? 0.17 : 0.215) * u) / 18
  const [x, feet] = P(p.x, p.y)
  const bob = still ? 0 : p.walking ? -Math.abs(Math.sin(t * 10)) * 2 : shown === 'celebrating' ? -Math.abs(Math.sin(t * 5 + seed)) * 3 : Math.sin(t * 1.8 + seed) * 0.7
  oval(x, feet, px(13), px(4), 'rgb(0 0 0 / .25)')
  let top = feet - px(48)
  if (art) {
    const w = art.width * k, h = art.height * k
    ctx.save(); ctx.translate(x, feet)
    if (p.walking && !still) ctx.rotate(Math.sin(t * 10) * 0.09)   // a waddle on the way
    if (p.left) ctx.scale(-1, 1)
    ctx.drawImage(art, -w / 2, 6 * k - h + bob, w, h); ctx.restore()
    top = feet - h + bob
  }
  const r = Math.max(5, px(6.5)), [cx, cy] = [x + px(12), feet - px(6)]
  oval(cx, cy, r, r, '#fff'); oval(cx, cy, r * 0.82, r * 0.82, style.color)
  ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(5.5, r * 0.95)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(style.letters, cx, cy + 0.4)
  if (!p.walking) bubble(shown, x, top, t + seed)
  hits.push({ x: x - px(18), y: top, w: px(36), h: feet - top + 4, agent, pose: p.walking ? 'walking' : shown })
  return { x, top, shown }
}
function bubble(p, x, top, tt) {
  if (p === 'handRaised') {
    const y = top - 7 + (still ? 0 : Math.sin(tt * 3) * 1.2)
    oval(x + px(11), y, 7, 7, '#e5484d')
    ctx.fillStyle = '#fff'; ctx.font = '900 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x + px(11), y + 0.5)
  } else if (p === 'resting') {
    for (let i = 0; i < 2; i++) {
      const k = still ? 0.3 + i * 0.3 : (tt * 0.6 + i * 0.5) % 1
      ctx.globalAlpha = 1 - k; ctx.fillStyle = '#9aa0a6'; ctx.font = `700 ${8 + i * 2}px system-ui, sans-serif`
      ctx.fillText('z', x + px(10) + k * 6, top + 4 - k * 12); ctx.globalAlpha = 1
    }
  } else if (p === 'celebrating' && !still) {
    const confetti = ['#ffd43b', '#ff8fab', '#63e6be', '#ffa94d', '#74c0fc']
    for (let i = 0; i < 7; i++) {
      const fall = (tt * 18 + i * 9) % 34
      ctx.globalAlpha = 1 - fall / 34; ctx.fillStyle = confetti[i % confetti.length]
      ctx.fillRect(x + Math.cos(i * 2.3) * px(18), top - 14 + fall, 3, 2); ctx.globalAlpha = 1
    }
  }
}

/** Each agent's label over its head: its project, or its worktree where the project has more than one in town. */
function labelOf(agent) {
  const worktrees = new Set(town.agents.filter((a) => a.project === agent.project).map((a) => a.tag))
  return worktrees.size > 1 ? agent.tag : agent.project
}

// --- a frame ---
let last = 0
function frame(ms) {
  requestAnimationFrame(frame)
  if (ms - last < 66) return   // about 15 frames a second: a sidebar, not a game
  last = ms
  const width = document.body.clientWidth, height = frameTown(width), dpr = devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); canvas.style.height = `${height}px`
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height)
  hits = []
  const now = Date.now()
  dark = isDark(); C = palette(dark); t = still ? 0.4 : ms / 1000
  ground()
  // Back to front, so nearer things cover farther ones.
  const things = []
  const depth = (x, y) => x + y
  for (const b of scene.blocks) {
    const { x0, y0, x1, y1 } = b.area
    if (b.kind === 'factory') things.push([depth(x0 + 3, y0 + 1.6), () => factory(b)], [depth(x1 - 0.8, y0 + 0.6), () => lamp(x1 - 0.8, y0 + 0.6)])
    if (b.kind === 'plaza') things.push([depth(x0 + 4.4, y0 + 1.9), () => plaza(b)], [depth(x0 + 1.2, y0 + 1.2), () => bellTower(b)],
      [depth(x1 - 0.9, y0 + 0.8), () => tree(x1 - 0.9, y0 + 0.8, 11)], [depth(x1 - 1.8, y0 + 3), () => bench(x1 - 1.8, y0 + 3)])
    if (b.kind === 'park') things.push([depth(x0 + 5.6, y0 + 1.2), () => tree(x0 + 5.6, y0 + 1.2, 15)], [depth(x0 + 1.2, y0 + 5.4), () => tree(x0 + 1.2, y0 + 5.4, 12)],
      [depth(x0 + 3, y0 + 4.4), () => bench(x0 + 3, y0 + 4.4)], [depth(x1 - 1, y1 - 1.6), () => lamp(x1 - 1, y1 - 1.6)])
    if (b.kind === 'district') {
      for (const s of b.spots) things.push([depth((s.pod.x0 + s.pod.x1) / 2, (s.pod.y0 + s.pod.y1) / 2), () => pod(s.pod, colours.get(s.project) ?? HUES[0])])
      if (b.used < 2) {
        const y = y0 + 0.15 + 1.5 * BAND
        things.push([depth(x0 + 1.3, y), () => tree(x0 + 1.3, y, 13)], [depth(x0 + 5.6, y - 0.6), () => tree(x0 + 5.6, y - 0.6, 11)], [depth(x0 + 2.8, y + 0.4), () => bench(x0 + 2.8, y + 0.4)])
      }
    }
  }
  const people = []
  for (const b of scene.blocks) for (const s of b.spots) {
    const w = s.agent.id && walks.get(s.agent.id), elapsed = w ? (ms - w.start) / 1000 : 0
    const on = w && !still ? walking(w.path, elapsed) : null
    if (w && !on) walks.delete(s.agent.id)
    const ahead = on && walking(w.path, elapsed + 0.1)
    people.push(on ? { ...s, x: on.x, y: on.y, walking: true, left: ahead && ahead.x - ahead.y < on.x - on.y } : s)
  }
  const drawn = []
  for (const p of people) things.push([depth(p.x, p.y), () => drawn.push({ p, ...figure(p, now) })])
  things.sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw())
  // Over everything: the places' billboards, the districts' names, everyone's label and the «+N».
  const [f, q] = scene.blocks
  billboard('working', P(f.area.x0 + 3, f.area.y0 + 1.6, 128))
  billboard('needs', P(q.area.x0 + 1.25, q.area.y0 + 1.25, 146))
  const homes = scene.blocks.filter((b) => b.place === 'done')
  billboard('done', P(homes[0].area.x0 + 3.5, homes[0].area.y0 - 1))   // on the road at the neighbourhoods' gate
  for (const b of homes) for (const band of b.bands ?? []) {
    const roof = colours.get(band.project) ?? HUES[0], mid = b.area.y0 + 0.15 + (band.slot + band.rows / 2) * BAND
    const right = b.index % 2 === 1, [x, y] = right ? P(b.area.x1 + 0.3, mid) : P(b.area.x0 - 0.3, mid)
    const room = Math.max(44, Math.min(150, (right ? W - x : x) - 16))   // a narrow sidebar shortens the name, never covers the houses
    pill(fit(band.project, room, '700 9px ui-monospace, monospace'), x, y, { font: '700 9px ui-monospace, monospace', fill: shade(roof, -0.25), ink: '#fff', edge: false, radius: 4, align: right ? 'left' : 'right' })
  }
  // One label per group: only the first of several in a row from the same project (or worktree) gets one.
  const named = new Set()
  for (const b of scene.blocks) {
    let previous = null
    for (const s of b.spots) {
      const name = labelOf(s.agent)
      if (name !== previous && (b.kind !== 'district' || mixed(s.agent))) named.add(s.agent.id ?? s)
      previous = name
    }
  }
  for (const { p, x, top, shown } of drawn) {
    if (p.walking || !named.has(p.agent.id ?? p)) continue
    pill(fit(labelOf(p.agent), Math.max(40, 2.6 * 1.95 * u), '600 9px ui-monospace, monospace'), x, top - (shown === 'handRaised' ? 20 : 9), { font: '600 9px ui-monospace, monospace' })
  }
  for (const b of scene.blocks) if (b.hidden) {
    const [x, y] = P(b.area.x1 - 0.5, b.area.y1 - 0.5, 14)
    pill(`+${b.hidden}`, x, y, { font: '800 10.5px system-ui, sans-serif', fill: '#595959', ink: '#fff', edge: false })
  }
}
const mixed = (agent) => new Set(town.agents.filter((a) => a.project === agent.project && a.state === agent.state).map((a) => a.tag)).size > 1

// --- around the canvas: legend, words for screen readers, the hover card ---
function describe(p) {
  return p === 'walking' ? T.walking : p === 'typing' ? T.working : p === 'handRaised' ? T.needs : p === 'celebrating' ? T.done : T.napping
}
function chrome() {
  const legend = document.getElementById('legend'), kinds = kindsIn(town)
  legend.replaceChildren(...(kinds.length ? kinds : Object.keys(KINDS).slice(0, 3)).map((kind) => {
    const s = kindStyle(kind), span = document.createElement('span'), i = document.createElement('i')
    i.style.background = s.color; i.textContent = s.letters; span.append(i, s.name); return span
  }), Object.assign(document.createElement('span'), { textContent: `❗ ${T.needsYou}` }))
  const empty = document.getElementById('empty')
  if (!empty.dataset.error) { empty.hidden = town.agents.length > 0; empty.textContent = T.empty }
  const now = Date.now()
  document.getElementById('spoken').replaceChildren(...town.agents.map((a) => {
    const li = document.createElement('li'); li.textContent = `${kindStyle(a.kind).name}, ${a.project} · ${a.tag}: ${describe(pose(a, now))}${a.task ? ` · ${a.task}` : ''}`; return li
  }))
  canvas.setAttribute('aria-label', T.title)
}
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
  const hit = [...hits].reverse().find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)
  tip.hidden = !hit
  if (!hit) return
  const s = kindStyle(hit.agent.kind), what = hit.agent.task ?? hit.agent.title
  tip.replaceChildren(
    Object.assign(document.createElement('strong'), { textContent: `${s.name} · ${describe(hit.pose)}` }),
    document.createElement('br'),
    Object.assign(document.createElement('span'), { textContent: `${hit.agent.project} · ${hit.agent.tag}` }),
    ...(what ? [document.createElement('br'), Object.assign(document.createElement('span'), { textContent: what })] : []))
  tip.style.left = `${Math.min(e.clientX + 12, innerWidth - 230)}px`; tip.style.top = `${e.clientY + 14}px`
})
canvas.addEventListener('mouseleave', () => { tip.hidden = true })

// --- data: ask the worker, again whenever it says something changed; whoever changed place walks there ---
function spotsById(s) {
  const out = new Map()
  for (const b of s.blocks) for (const p of b.spots) if (p.agent.id) out.set(p.agent.id, { block: b, x: p.x, y: p.y })
  return out
}
async function refresh() {
  const empty = document.getElementById('empty')
  try {
    town = await orca.plugin.request('town.state', undefined, { timeoutMs: 20_000 })
    delete empty.dataset.error
  } catch (error) {
    town = { agents: [] }
    empty.dataset.error = '1'; empty.hidden = false; empty.textContent = `${T.error} ${error.code ?? error.message}`
  }
  const before = spotsById(scene)
  scene = plan(town)
  colours = new Map([...new Set(town.agents.filter((a) => a.state === 'done').map((a) => a.project))].map((p, i) => [p, HUES[i % HUES.length]]))
  for (const [id, now] of spotsById(scene)) {
    const was = before.get(id)
    if (!was || still || (was.block.kind === now.block.kind && was.block.project === now.block.project)) continue
    walks.set(id, { path: route(scene.road, was, was.block.gate, now, now.block.gate), start: performance.now() })
  }
  chrome()
  for (const p of POSES) for (const c of [...new Set(kindsIn(town).map((k) => kindStyle(k).color))]) sprite(p, c)
}
orca.plugin.on('town.changed', refresh)
setInterval(refresh, 30_000)   // cheering turns into napping by the clock; this keeps the words in step
void refresh()
requestAnimationFrame(frame)
