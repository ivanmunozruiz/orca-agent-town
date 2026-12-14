import { BAND, KINDS, PLACES, kindStyle, kindsIn, directory, gesture, observe, place, plan, pose, route, walking } from './model.mjs'

const es = (orca.locale ?? navigator.language ?? 'en').toLowerCase().startsWith('es')
const T = es
  ? { title: 'Pueblo de agentes', empty: 'No hay agentes en marcha. Arranca uno en un worktree y aparecerá aquí.',
      places: { working: 'Trabajando', needs: 'Te necesitan', done: 'Terminados' },
      working: 'Trabajando', needs: 'Te necesita', done: 'Terminado', napping: 'Terminado, descansando', walking: 'De camino',
      needsYou: 'Te necesita',
      follow: 'Seguir a un agente…', back: 'Ver todo', crew: 'Personajes',
      search: 'Buscar agente, proyecto, rama o tarea…', none: 'No hay coincidencias.', retry: 'Reintentar',
      partial: 'Faltan espacios de trabajo en el mapa', stale: 'No se pudo actualizar. Los datos pueden estar desfasados.',
      motion: 'Movimiento', replay: 'Ver recorrido', live: 'En directo', play: 'Reproducir', pause: 'Pausar',
      step: 'Cambio de estado', start: 'Desde', history: 'Recorrido',
      crews: { people: 'Personas', robots: 'Robots', blobs: 'Gominolas', penguins: 'Pingüinos', astronauts: 'Astronautas' } }
  : { title: 'Agent Town', empty: 'No agents running. Start one in a worktree and it shows up here.',
      places: { working: 'Working', needs: 'Need you', done: 'Done' },
      working: 'Working', needs: 'Needs you', done: 'Done', napping: 'Done, napping', walking: 'On the way',
      needsYou: 'Needs you',
      follow: 'Follow an agent…', back: 'View all', crew: 'Crew',
      search: 'Find an agent, project, branch or task…', none: 'No matches.', retry: 'Retry',
      partial: 'Workspaces missing from the map', stale: 'Could not refresh. Data may be out of date.',
      motion: 'Motion', replay: 'Replay', live: 'Back to live', play: 'Play', pause: 'Pause',
      step: 'Status change', start: 'Since', history: 'Replay',
      crews: { people: 'People', robots: 'Robots', blobs: 'Gumdrops', penguins: 'Penguins', astronauts: 'Astronauts' } }

const el = id => document.getElementById(id)
document.documentElement.lang = es ? 'es' : 'en'
el('search').placeholder = T.search
el('search').setAttribute('aria-label', T.search)
el('none').textContent = T.none
el('retry').textContent = T.retry
el('crew').setAttribute('aria-label', T.crew)
el('agent').setAttribute('aria-label', T.follow)
el('seek').setAttribute('aria-label', T.step)
el('back').textContent = T.back
el('live').textContent = T.live
el('replay').textContent = T.replay
const canvas = document.getElementById('town'), ctx = canvas.getContext('2d')
const select = document.getElementById('crew'), tip = document.getElementById('tip')
document.getElementById('title').textContent = T.title

let crew = localStorage.getItem('crew')
if (!Object.hasOwn(T.crews, crew)) crew = 'people'   // only a crew we ship: it names the pictures' files
let town = { agents: [] }, scene = plan(town)
let colours = new Map()   // a project's colour: its houses' roofs and its sign
const walks = new Map()   // id → { path, start }: on the road from its old place to its new one
let hits = []
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let still = reduced.matches, focus = null, trails = new Map(), replay = null, playTimer = null
let dirty = true
function motion() {
  const button = el('motion')
  button.title = T.motion
  button.setAttribute('aria-label', T.motion)
  button.setAttribute('aria-pressed', String(!still))
  button.textContent = still ? '▶' : 'Ⅱ'
  if (still) walks.clear()
  dirty = true
}
el('motion').onclick = () => { still = !still; motion() }
reduced.onchange = () => { still = reduced.matches; motion() }
motion()

for (const [id, name] of Object.entries(T.crews)) select.add(new Option(name, id, false, id === crew))
select.onchange = () => { crew = select.value; dirty = true; localStorage.setItem('crew', crew) }

// The crews' pictures, and each one painted in an agent's colour once: its accent mask, colour-blended.
const pictures = new Map(), painted = new Map()
function picture(name) {
  if (!pictures.has(name)) { const img = new Image(); img.onload = () => { dirty = true }; img.src = `crews/${name}.png`; pictures.set(name, img) }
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
    ? { sky: '#112043', sea: '#165678', lot: '#758e7c', grass: '#459e75', water: '#2c94bf',
        lit: '#ffcf77', unlit: '#4f6472', smoke: '#dae6ff', ink: '#f5f9ff', label: '#0e1a31', edge: '#425677', wall: '#e5ddd5', side: '#a8a195', stone: '#c19e7f' }
    : { sky: '#85dfd6', sea: '#3094bd', lot: '#f5dfa4', grass: '#9ad667', water: '#3eb7d5',
        lit: '#fff3b7', unlit: '#95cbe4', smoke: '#fff', ink: '#163044', label: '#fffdf5', edge: '#c6e4da', wall: '#fff5e3', side: '#dfcfbd', stone: '#ffda99' }
}
const BRICK = '#fa865a', WOOD = '#e5a060', LEAF = '#2caa69'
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
  W = width
  if (focus) {
    u = Math.min(37, width / 11)
    const height = Math.round(Math.min(width * 0.91, Math.max(150, innerHeight * 0.47)))
    const spot = scene.blocks.flatMap(b => b.spots).find(s => s.agent === focus || replay)
    const p = position(spot, performance.now())
    ox = width / 2 - (p.x - p.y) * u
    oy = height * 0.66 - (p.x + p.y) * u / 2
    return height
  }
  const xs = [], ys = []
  for (const b of scene.blocks) {
    const { x0, y0, x1, y1 } = b.area
    for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { xs.push(x - y); ys.push((x + y) / 2) }
  }
  for (const p of scene.road) { xs.push(p.x - p.y); ys.push((p.x + p.y) / 2) }
  const minX = Math.min(...xs) - 0.8, maxX = Math.max(...xs) + 0.8, top = Math.min(...ys) - 5.2, bottom = Math.max(...ys) + 1.6
  u = Math.min(26, width / (maxX - minX))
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

// --- islands and wooden bridges ---
function sea(height) {
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, C.sky); g.addColorStop(1, C.sea)
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, height)
  ctx.fillStyle = 'rgb(255 255 255 / .26)'
  for (let i = 1; i < height / 2; i++) {
    const x = W * ((i * 433) % 997) / 997 + Math.sin(t + i) * 2, y = height * (i * i % 983) / 983
    ctx.fillRect(x, y, 3 + i % 7, 1)
    if (i % 9 === 0) ctx.fillRect(x + 2, y - 2, 1, 5)
  }
  if (focus) return
  const x = W * 0.84, y = 3.1 * u + Math.sin(t * 2) * 1.6
  oval(x, y + 5, 16, 2.5, 'rgb(0 0 0 / .2)')
  poly([[x - 13, y], [x + 13, y], [x + 8, y + 4], [x - 9, y + 4]], WOOD)
  poly([[x - 1, y - 25], [x - 1, y - 1], [x - 12, y - 1]], '#fff8db')
  poly([[x + 1, y - 21], [x + 1, y - 1], [x + 12, y - 1]], BRICK)
}
function ground() {
  const line = [scene.blocks[0].gate, ...scene.road.slice(3, -2), scene.blocks.at(-1).gate]
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], w = 0.54
    box(a.x - w, a.y - w, b.x + w, b.y + w, -6, 6, WOOD)
    for (let k = 0; k < Math.hypot(b.x - a.x, b.y - a.y); k += 0.5) {
      poly(a.x === b.x
        ? tile(a.x - w, a.y + k, a.x + w, a.y + k + .05)
        : tile(a.x + k, a.y - w, a.x + k + .05, a.y + w), '#a96d44')
    }
  }
  for (const b of scene.blocks) {
    const { x0, y0, x1, y1 } = b.area
    const { x, y } = b.gate
    box(Math.min(x, x1) - 0.55, Math.min(y, y1) - 0.55, x + 0.55, y + 0.55, -5, 5, WOOD)
    poly(tile(x0 - .2, y0 - .2, x1 + .2, y1 + .2, -18), 'rgb(0 0 0 / .15)')
    poly(tile(x0 - .1, y0 - .1, x1 + .1, y1 + .1, -13), 'rgb(187 255 248 / .5)')
    box(x0, y0, x1, y1, -13, 9, '#d58a57')
    box(x0, y0, x1, y1, -4, 4, C.grass)
    if (b.kind === 'park') poly(tile(x0 + 1.2, y0 + 1, x0 + 4.6, y0 + 2.8), C.water)
    else poly(tile(x0 + .5, y0 + .5, x1 - .5, y1 - .5), C.lot)
    for (const offset of [1.4, 5.5]) {
      const [cx, cy] = P(x0 + offset, y1 - .27)
      oval(cx, cy, px(7), px(4), LEAF)
      for (const dx of [-3, 0, 3]) oval(cx + px(dx), cy - px(dx ? 3 : 6), px(1.9), px(1.9), offset < 2 ? '#fff' : '#ff827a')
    }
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
    poly([P(a0, f.y0, h), P(a1, f.y0, h + 12), P(a1, f.y1, h + 12), P(a0, f.y1, h)], '#ffbf57')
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
  const [x, y] = P(gx + 0.06, gy + 0.06, 46), g = ctx.createRadialGradient(x, y, 0, x, y, px(27))
  g.addColorStop(0, 'rgb(255 204 107 / .9)'); g.addColorStop(1, 'rgb(255 204 107 / 0)')
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, px(27), 0, Math.PI * 2); ctx.fill(); oval(x, y, px(3.5), px(3.5), C.lit)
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
function fit(text, width, font) {
  ctx.font = font
  if (ctx.measureText(text).width <= width) return text
  let s = text.slice(0, Math.ceil(width / 4))
  while (s.length > 1 && ctx.measureText(s + '…').width > width) s = s.slice(0, -1)
  return s + '…'
}

// --- people ---
function figure(p, now) {
  const { agent } = p, style = kindStyle(agent.kind)
  const tt = t + [...(agent.id ?? agent.tag)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 101, 0) / 13
  const shown = p.walking ? 'idle' : pose(agent, now), art = sprite(shown, style.color)
  const k = ((crew === 'blobs' ? 0.17 : 0.215) * u) / 18
  const [x, feet] = P(p.x, p.y)
  const { rise, tilt } = gesture(p.walking ? 'walking' : shown, tt, still)
  const bob = -px(rise)
  if (agent === focus || replay) {
    oval(x, feet, px(22), px(9.5), '#fff')
    oval(x, feet, px(20), px(8), '#49e3bc')
  }
  if (shown === 'handRaised') {
    const radius = px(45 + 3 * Math.sin(t * 2)), glow = ctx.createRadialGradient(x, feet - px(19), 0, x, feet - px(19), radius)
    glow.addColorStop(0, '#ffb52ed9'); glow.addColorStop(1, '#ffc35c00')
    oval(x, feet - px(19), radius, radius, glow)
  }
  oval(x, feet, px(13 - rise * .32), px(4), 'rgb(0 0 0 / .25)')
  if (p.walking && !still) for (let i = 0; i < 3; i++) {
    const f = (tt * 2 + i / 3) % 1
    oval(x + (p.left ? 1 : -1) * px(8 + f * 15), feet - px(f * (6 + i * 3)), px(3), px(3), `rgb(255 255 255 / ${.8 * (1 - f)})`)
  }
  let top = feet - px(48)
  if (art) {
    const w = art.width * k, h = art.height * k
    ctx.save(); ctx.translate(x, feet)
    ctx.rotate(tilt)
    if (p.left) ctx.scale(-1, 1)
    ctx.drawImage(art, -w / 2, 6 * k - h + bob, w, h); ctx.restore()
    top = feet - h + bob
  }
  const r = Math.max(5, px(6.5)), [cx, cy] = [x + px(12), feet + bob - px(6)]
  oval(cx, cy, r, r, '#fff'); oval(cx, cy, r * 0.82, r * 0.82, style.color)
  ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(5.5, r * 0.95)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(style.letters, cx, cy + 0.4)
  if (!p.walking) bubble(shown, x, top, tt)
  if (shown === 'typing' && !still && (agent === focus || replay || (!focus && scene.counts.working === 1))) {
    const f = tt % 1
    ctx.globalAlpha = Math.sin(Math.PI * f)
    pill(['</>', '{ }', '( )'][Math.floor(tt) % 3], x + px(22), feet - px(18 + f * 18),
      { font: '700 9px monospace', fill: '#112a36', ink: '#83ffe3', edge: false })
    ctx.globalAlpha = 1
  }
  const y = top - (shown === 'handRaised' ? 16 : 0)
  hits.push({ x: x - px(18), y, w: px(36), h: feet - y + 4, agent, pose: p.walking ? 'walking' : shown })
  return { x, top, shown }
}
function bubble(p, x, top, tt) {
  if (p === 'handRaised') {
    const y = top - 7 + (still ? 0 : Math.sin(tt * 3) * 1.2)
    if (!still) {
      const f = tt % 1
      ctx.lineWidth = 1.5; ctx.strokeStyle = `rgb(255 255 255 / ${1 - f})`
      ctx.beginPath(); ctx.arc(x + px(11), y, 8 + f * 7, 0, Math.PI * 2); ctx.stroke()
    }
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

function position(s, ms) {
  const walk = walks.get(s.agent.id)
  if (!walk || still) return s
  const elapsed = (ms - walk.start) / 1000
  const p = walking(walk.path, elapsed)
  if (!p) { walks.delete(s.agent.id); return s }
  const ahead = walking(walk.path, elapsed + 0.1) ?? s
  return { ...s, ...p, walking: true, left: ahead.x - ahead.y < p.x - p.y }
}

// --- a frame ---
let last = 0
function frame(ms) {
  requestAnimationFrame(frame)
  if (document.hidden || (!dirty && (still || ms - last < 50))) return   // Cap animation at 20 fps and redraw a still town only on changes.
  last = ms; dirty = false
  const width = document.body.clientWidth, height = frameTown(width), dpr = devicePixelRatio || 1
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); canvas.style.height = `${height}px`
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height)
  hits = []
  const now = replay?.steps[replay.index].at ?? Date.now()
  dark = isDark(); C = palette(dark); t = still ? 0.4 : ms / 1000
  sea(height)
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
  const people = scene.blocks.flatMap(b => b.spots.map(s => position(s, ms)))
  const drawn = []
  for (const p of people) things.push([p.agent === focus || replay ? Infinity : depth(p.x, p.y), () => drawn.push({ p, ...figure(p, now) })])
  things.sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw())
  if (focus) return
  const homes = scene.blocks.filter((b) => b.place === 'done')
  for (const b of homes) for (const band of b.bands ?? []) {
    const roof = colours.get(band.project) ?? HUES[0], mid = b.area.y0 + 0.15 + (band.slot + band.rows / 2) * BAND
    const right = b.index % 2 === 1, [x, y] = right ? P(b.area.x1 + 0.3, mid) : P(b.area.x0 - 0.3, mid)
    const room = Math.max(44, Math.min(150, (right ? W - x : x) - 16))   // a narrow sidebar shortens the name, never covers the houses
    pill(fit(band.project, room, '700 9px ui-monospace, monospace'), x, y, { font: '700 9px ui-monospace, monospace', fill: shade(roof, -0.25), ink: '#fff', edge: false, radius: 4, align: right ? 'left' : 'right' })
  }
  // Put labels only in clear space. Every agent remains available by hover and in the selector.
  const occupied = [...hits]
  const named = new Set()
  for (const { p, x, top, shown } of drawn) {
    if (p.walking || (p.pod && !mixed(p.agent))) continue
    const name = labelOf(p.agent), group = [place(p.agent.state), p.agent.project, name].join('\n')
    if (named.has(group)) continue
    const font = '600 9px ui-monospace, monospace'
    const text = fit(name, Math.min(87, 4 * u), font)
    const w = ctx.measureText(text).width + 10, left = Math.max(3, Math.min(W - w - 3, x - w / 2))
    const y = top - (shown === 'handRaised' ? 26 : 11)
    if (occupied.some(r => left < r.x + r.w && left + w > r.x && y - 8 < r.y + r.h && y + 8 > r.y)) continue
    named.add(group)
    occupied.push({ x: left, y: y - 8, w, h: 16 })
    pill(text, x, y, { font })
  }
  for (const b of scene.blocks) if (b.hidden) {
    const [x, y] = P(b.area.x1 - 0.5, b.area.y1 - 0.5, 14)
    const w = pill(`+${b.hidden}`, x, y, { font: '800 10.5px system-ui, sans-serif', fill: '#23354a', ink: '#fff', edge: false })
    const visible = new Set(scene.blocks.flatMap(block => block.spots.map(s => s.agent)))
    const agent = b.agents.find(a => !visible.has(a)) ?? town.agents.find(a => place(a.state) === b.place && !visible.has(a))
    if (agent) hits.push({ x: x - w / 2, y: y - 9, w, h: 18, agent, pose: pose(agent, now) })
  }
}
const mixed = (agent) => new Set(town.agents.filter((a) => a.project === agent.project && a.state === agent.state).map((a) => a.tag)).size > 1

// --- around the canvas: legend, words for screen readers, the hover card ---
function describe(p) {
  return p === 'walking' ? T.walking : p === 'typing' ? T.working : p === 'handRaised' ? T.needs : p === 'celebrating' ? T.done : T.napping
}
function roster() {
  const matches = directory(town.agents, el('search').value)
  const groups = new Map()
  for (const a of town.agents) {
    const key = `${a.project} · ${a.tag}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(a)
  }
  const active = document.activeElement?.dataset.agent
  el('none').hidden = matches.length > 0
  el('roster').replaceChildren(...matches.map(a => {
    const style = kindStyle(a.kind), row = document.createElement('li'), button = document.createElement('button')
    const pin = document.createElement('i'), label = document.createElement('strong'), state = document.createElement('small')
    pin.textContent = style.letters; pin.style.background = style.color
    label.textContent = `${a.project} · ${a.tag}`
    state.className = place(a.state); state.textContent = T[state.className]
    button.title = [style.name, label.textContent, state.textContent, a.task ?? a.title].filter(Boolean).join(' · ')
    const peers = groups.get(label.textContent)
    if (peers.length > 1) {
      const hint = document.createElement('span')
      const number = `#${peers.indexOf(a) + 1}`
      hint.textContent = `${number} · ${a.task || a.title || style.name}`
      label.append(hint)
      button.title = `${number} · ${button.title}`
    }
    button.setAttribute('aria-label', button.title)
    button.className = 'bar'
    if (a.id) button.dataset.agent = a.id
    button.onclick = () => { follow(a); el('back').focus() }
    button.append(pin, label, state); row.append(button)
    return row
  }))
  if (active) Array.from(el('roster').children).find(li => li.firstChild.dataset.agent === active)?.firstChild.focus({ preventScroll: true })
}
el('search').oninput = roster
el('search').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault() // Don't also activate the Back button that receives focus.
    el('roster').querySelector('button')?.click()
  }
}

function chrome() {
  const legend = document.getElementById('legend'), kinds = kindsIn(town)
  legend.replaceChildren(...(kinds.length ? kinds : Object.keys(KINDS).slice(0, 3)).map((kind) => {
    const s = kindStyle(kind), span = document.createElement('span'), i = document.createElement('i')
    i.style.background = s.color; i.textContent = s.letters; span.append(i, s.name); return span
  }), Object.assign(document.createElement('span'), { textContent: `❗ ${T.needsYou}` }))
  el('legend').hidden = !!focus
  el('empty').hidden = town.agents.length > 0 || !!town.missing
  el('empty').textContent = T.empty
  el('controls').hidden = !focus
  el('directory').hidden = !!focus || !town.agents.length
  if (!focus) roster()
  else {
    const picker = el('agent')
    picker.replaceChildren(...town.agents.map((a, i) =>
      new Option(`${place(a.state) === 'needs' ? '! ' : ''}${kindStyle(a.kind).name} · ${a.project} / ${a.tag} · ${a.task ?? a.title ?? T.places[place(a.state)]}`, String(i))))
    picker.value = String(town.agents.indexOf(focus))
  }
  for (const key of PLACES) {
    const n = town.agents.filter(a => place(a.state) === key).length
    el(key).textContent = `${T.places[key]} ${n}`
    el(key).disabled = !n
  }
  el('detail').hidden = !focus
  el('history').hidden = !replay
  el('replay').hidden = !!replay || !(trails.get(focus?.id)?.length > 1)
  if (focus) {
    const step = replay?.steps[replay.index]
    const at = step?.at ?? focus.since
    const date = new Date(at)
    const time = at == null ? '' : date.toDateString() === new Date().toDateString()
      ? date.toLocaleTimeString(es ? 'es' : 'en') : date.toLocaleString(es ? 'es' : 'en', { dateStyle: 'short', timeStyle: 'short' })
    el('project').textContent = `${focus.project} · ${focus.tag}`
    el('state').textContent = T[place((step ?? focus).state)]
    el('task').textContent = replay ? '' : focus.task ?? focus.title ?? ''
    el('at').textContent = replay ? `${T.history} · ${time}` : time ? `${T.start} ${time}` : ''
    if (replay) {
      el('seek').max = replay.steps.length - 1
      el('seek').value = replay.index
      el('step').textContent = `${replay.index + 1} / ${replay.steps.length}`
      el('play').textContent = playTimer ? T.pause : T.play
    }
  }
  canvas.setAttribute('aria-label', focus ? `${el('project').textContent} · ${el('state').textContent}` : T.title)
}
function hitTest(e) {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
  return hits.findLast((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)
}
canvas.addEventListener('click', e => {
  const hit = hitTest(e)
  if (hit?.agent && !replay) follow(hit.agent)
})
canvas.addEventListener('mousemove', e => {
  const hit = hitTest(e)
  canvas.style.cursor = !replay && hit ? 'pointer' : ''
  tip.hidden = !hit?.agent || !!replay
  if (tip.hidden) return
  const s = kindStyle(hit.agent.kind), what = hit.agent.task ?? hit.agent.title
  tip.replaceChildren(
    Object.assign(document.createElement('strong'), { textContent: `${s.name} · ${describe(hit.pose)}` }),
    document.createElement('br'),
    Object.assign(document.createElement('span'), { textContent: `${hit.agent.project} · ${hit.agent.tag}` }),
    ...(what ? [document.createElement('br'), Object.assign(document.createElement('span'), { textContent: what })] : []))
  tip.style.left = `${Math.max(3, Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 4))}px`
  tip.style.top = `${Math.min(e.clientY + 14, innerHeight - tip.offsetHeight - 4)}px`
})
canvas.addEventListener('mouseleave', () => { tip.hidden = true })

// --- data: ask the worker, again whenever it says something changed; whoever changed place walks there ---
function spotsById(s) {
  const out = new Map()
  for (const b of s.blocks) for (const p of b.spots) if (p.agent.id) out.set(p.agent.id, { block: b, x: p.x, y: p.y })
  return out
}
function show(animate = false) {
  const old = scene
  if (replay) {
    const { state, since } = replay.steps[replay.index]
    scene = plan({ agents: [{ ...focus, state, since }] })
  } else {
    scene = plan(town)
    if (focus && !scene.blocks.some(b => b.spots.some(p => p.agent === focus))) scene = plan(town, focus)
  }
  if (animate && !still) {
    const before = spotsById(old), after = spotsById(scene)
    const road = old.road.length > scene.road.length ? old.road : scene.road
    for (const id of walks.keys()) if (!after.has(id)) walks.delete(id)
    for (const [id, now] of after) {
      const was = before.get(id)
      if (!was || was.block.place === now.block.place) continue
      walks.set(id, { path: route(road, was, was.block.gate, now, now.block.gate), start: performance.now() })
    }
  } else walks.clear()
  hits = []
  tip.hidden = true
  dirty = true
  chrome()
}

function pause() {
  clearInterval(playTimer)
  playTimer = null
}
function follow(agent) {
  pause()
  replay = null
  focus = agent
  show()
  window.scrollTo(0, 0)
}
for (const key of PLACES) el(key).onclick = () => {
  const group = town.agents.filter(a => place(a.state) === key)
  if (group.length) follow(group[(group.indexOf(focus) + 1) % group.length])
}
el('agent').onchange = e => follow(town.agents[e.target.value] ?? null)
el('back').onclick = () => follow(null)
el('live').onclick = () => follow(focus)
el('replay').onclick = () => {
  replay = { steps: trails.get(focus.id), index: 0 }
  show()
  el('play').focus()
}
el('seek').oninput = e => {
  pause()
  replay.index = e.target.valueAsNumber
  show()
}
el('play').onclick = () => {
  if (playTimer) { pause(); chrome(); return }
  if (replay.index === replay.steps.length - 1) { replay.index = 0; show() }
  playTimer = setInterval(() => {
    replay.index++
    if (replay.index === replay.steps.length - 1) pause()
    show(true)
  }, 3500)
  chrome()
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && focus) follow(replay ? focus : null)
})

// Keep responses in order if Orca reports another change during a slow refresh.
let refreshing = false, pending = false
async function refresh() {
  if (refreshing) { pending = true; return }
  refreshing = true
  el('retry').disabled = true
  try {
    town = await orca.plugin.request('town.state', undefined, { timeoutMs: 20_000 })
    el('notice').hidden = !town.missing
    el('warning').textContent = town.missing ? `${T.partial} (${town.missing})` : ''
    trails = observe(trails, town.agents, Date.now())
    colours = new Map([...new Set(town.agents.filter(a => a.state === 'done').map(a => a.project))].map((p, i) => [p, HUES[i % HUES.length]]))
    if (focus) {
      focus = focus.id ? town.agents.find(a => a.id === focus.id) : null
      if (!focus) { follow(null); return }
    }
    if (replay) chrome()
    else show(true)
  } catch (error) {
    el('notice').hidden = false
    el('warning').textContent = T.stale
    console.warn('town.state', error.code ?? error.message)
  } finally {
    el('retry').disabled = false
    refreshing = false
    if (pending) { pending = false; void refresh() }
  }
}
el('retry').onclick = refresh
new ResizeObserver(() => { dirty = true }).observe(document.body)
matchMedia('(prefers-color-scheme: dark)').onchange = () => { dirty = true }
function refreshVisible() {
  if (!document.hidden) void refresh()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
  else { dirty = true; refreshVisible() }
})
orca.plugin.on('town.changed', refreshVisible)
setInterval(refreshVisible, 30_000)
void refresh()
requestAnimationFrame(frame)
