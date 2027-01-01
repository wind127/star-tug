// Deterministic, renderer-independent simulation. World axes are X (right) and Z (down).
export const TAU = Math.PI * 2,
  LIMIT = 44,
  GOAL = 30,
  DURATION = 90,
  DOCK = 3.45,
  BOOST = 3.2,
  RING_RADIUS = 2.55,
  RACE_TIME = 8,
  RACE_REWARD = 8,
  MAGNET_TIME = 6,
  MAGNET_RADIUS = 7,
  EDDY_REWARD = 5
// Keep the original supply close to home, even when the outer sea is full.
const INSHORE = 22.5,
  INSHORE_STARS = 47
// Repeated fractional frames can leave a few picoseconds on the clock.
const TIME_EPSILON = 1e-9
export const STAR_COUNT = INSHORE_STARS + 76,
  MAX_STARS = STAR_COUNT + 33
export const targets = [GOAL, 60, 100, 150]
export const ranks = ['见习水手', '铜星水手', '银星舵手', '金星船长', '传奇船长']
export const islands = [
  [0, -6.7, 3],
  [-12, 5, 2.7],
  [12, 7, 2.35],
  [13, -10, 2.9],
  [-14, -10, 2.25],
  [-5.6, 18, 2.35],
  [4, -19, 2.2],
  [12, 22, 2.85],
  [-14, 25, 3.1],
  [-36, 11, 2.6],
  [28, 16, 2.4],
  [36, -14, 2.6],
  [-27, -14, 3.15],
  [16, -27, 3.25],
  [-18, -34, 2.45],
]
export const commands = ['', '星雨', '鲨鱼', '护盾', '漩涡']
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const origin = { x: 0, z: 0 }
const point = (x, z) => ({ x, z })
const unit = (a) => point(Math.sin(a), Math.cos(a))
export const routes = [
  [point(0, 15), point(0, 26), point(9, 35)],
  [point(18, 0), point(27, -9), point(37, 1)],
  [point(-18, 0), point(-27, 9), point(-27, 26)],
  [point(-6, -16), point(-15, -25), point(-3, -37)],
]
const rings = routes.flat()
function slide(p, margin, edge = LIMIT) {
  const r = Math.hypot(p.x, p.z)
  if (r > edge) {
    p.x *= edge / r
    p.z *= edge / r
  }
  for (const [x, z, r] of islands) {
    const dx = p.x - x,
      dz = p.z - z,
      d = Math.hypot(dx, dz)
    if (d < r + margin) {
      p.x = x + (d > 0 ? dx / d : 0) * (r + margin)
      p.z = z + (d > 0 ? dz / d : 1) * (r + margin)
    }
  }
}
export class Voyage {
  constructor(seed = Date.now(), notify = () => {}) {
    this.seed = seed >>> 0
    this.notify = notify
    this.id = 0
    this.time = 0
    this.score = 0
    this.trips = 0
    this.bestTow = 0
    this.saves = 0
    this.lost = 0
    this.boat = { x: 0, z: 3.1, vx: 0, vz: 0, a: 0, bank: 0 }
    this.dash = 0
    this.cool = 0
    this.shield = 0
    this.safe = 0
    this.magnet = 0
    this.race = null
    this.cleared = new Set()
    this.insideStart = false
    this.tow = []
    this.stars = []
    this.sharks = []
    this.eddies = []
    this.done = false
    this.spawn = 1
    this.nextShark = 10
    this.nextRain = 21
    this.nextEddy = 34
    for (const [x, z] of [
      [0, 7],
      [0.45, 9.7],
      [2.4, 11.6],
      [5, 12.1],
      [7.3, 10.7],
      [7.1, 7.5],
      [-5, 3],
      [-7, 1],
      [-7, -2],
      [5.3, 1],
      [6.8, -1],
    ])
      this.addStar(x, z)
    while (this.stars.length < INSHORE_STARS) this.scatter(false)
    // Stars around each finish make the magnet useful immediately.
    for (const [, , end] of routes) {
      for (let i = 0; i < 5; i++) {
        const v = unit((i * TAU) / 5)
        this.addStar(end.x + v.x * 4.2, end.z + v.z * 4.2)
      }
    }
    while (this.stars.length < STAR_COUNT) this.scatter(true)
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  get left() {
    return Math.max(0, DURATION - this.time)
  }
  get rank() {
    return targets.filter((t) => this.score >= t).length
  }
  get target() {
    return targets[this.rank] || targets.at(-1)
  }
  get bonus() {
    return this.left <= 15 + TIME_EPSILON ? 2 : 1
  }
  get value() {
    return (this.tow.length + Math.floor(this.tow.length / 4)) * this.bonus
  }
  emit(type, at = this.boat, n = 0, extra = '') {
    this.notify({ type, x: at.x, z: at.z, n, extra })
  }
  addStar(x, z, fall = 0, wait = 0) {
    const s = { x, z, id: this.id++, fall, wait }
    slide(s, 0.95, LIMIT - 1.1)
    this.stars.push(s)
    return s
  }
  scatter(offshore) {
    const min2 = offshore ? INSHORE ** 2 : 30
    const max2 = offshore ? (LIMIT - 1.2) ** 2 : INSHORE ** 2
    for (let i = 0; i < 70; i++) {
      const a = this.random() * TAU,
        d = Math.sqrt(min2 + this.random() * (max2 - min2))
      const s = point(Math.sin(a) * d, Math.cos(a) * d)
      if (dist(s, this.boat) < 4 || islands.some(([x, z, r]) => dist(s, { x, z }) < r + 1.35)) continue
      if (rings.some((ring) => dist(s, ring) < RING_RADIUS + 0.7)) continue
      if (this.stars.some((other) => dist(other, s) < 2.2) && i < 58) continue
      this.addStar(s.x, s.z, this.time > 0 ? 0.62 : 0)
      return
    }
    this.addStar(4 + this.random() * 4, offshore ? 29 : 7)
  }
  cast(cmd, name = '') {
    if (this.done || ![1, 2, 3, 4].includes(cmd)) return false
    const p = this.boat
    if (cmd === 1) {
      const bias = this.random() * TAU
      for (let i = 0; i < 7; i++) {
        const v = unit(bias + (i * TAU) / 7),
          r = 3.4 + this.random() * 3.2
        let x = p.x + v.x * r,
          z = p.z + v.z * r
        if (Math.hypot(x, z) < 4.3) {
          x = v.x * 5
          z = v.z * 5
        }
        this.addStar(x, z, 0.7 + i * 0.065)
      }
      while (this.stars.length > MAX_STARS) this.stars.shift()
    }
    if (cmd === 2 || cmd === 4) {
      const theta = p.a + (this.random() - 0.5) * (cmd === 2 ? 3 : 1.4)
      const v = unit(theta),
        d = cmd === 2 ? 11 : 5.5
      let spot = point(p.x + v.x * d, p.z + v.z * d)
      for (let i = 0; i < 12; i++) {
        slide(spot, 1.5, LIMIT - 1)
        if (dist(p, spot) > d * 0.7 && dist(spot, origin) > 5.4) break
        const u = unit(theta + (i + 1) * 2.4)
        spot = point(p.x + u.x * d, p.z + u.z * d)
      }
      slide(spot, 1.5, LIMIT - 1)
      if (cmd === 2) {
        if (this.sharks.length >= 5) this.sharks.shift()
        this.sharks.push({
          ...spot,
          id: this.id++,
          life: 17,
          stun: 0,
          warn: 1.3,
          a: Math.atan2(p.x - spot.x, p.z - spot.z),
        })
      } else {
        if (this.eddies.length >= 3) this.eddies.shift()
        this.eddies.push({ ...spot, id: this.id++, life: 7, age: 0 })
      }
    }
    if (cmd === 3) this.shield = Math.min(12, this.shield + 6)
    this.emit('cast', p, cmd, name)
    return true
  }
  boost() {
    if (this.done || this.cool > 0) return false
    this.dash = 0.46
    this.cool = BOOST
    this.emit('dash')
    return true
  }
  spill(p, count, radius) {
    for (let i = 0; i < count; i++) {
      const v = unit((i * TAU) / count)
      this.addStar(p.x + v.x * radius, p.z + v.z * radius, 0.38)
    }
  }
  move(dt, input) {
    const p = this.boat
    const magnitude = Math.hypot(input.x, input.z)
    if (magnitude > 0.03 && this.dash <= 0) {
      const turn = Math.atan2(input.x, input.z) - p.a
      const delta = Math.atan2(Math.sin(turn), Math.cos(turn))
      p.a += delta * (1 - Math.exp(-14 * dt))
      p.bank += (clamp(delta, -0.8, 0.8) * 0.32 - p.bank) * dt * 9
    } else p.bank *= Math.exp(-8 * dt)
    // Point the motor at the desired heading while the visible hull banks into the turn.
    const heading = this.dash > 0 || magnitude < 0.03 ? p.a : Math.atan2(input.x, input.z)
    const speed = this.dash > 0 ? 23 : (10.8 * Math.min(1, magnitude)) / (1 + 0.021 * this.tow.length)
    const ease = 1 - Math.exp(-(this.dash > 0 ? 30 : 10) * dt)
    p.vx += (Math.sin(heading) * speed - p.vx) * ease
    p.vz += (Math.cos(heading) * speed - p.vz) * ease
    let dx = p.vx,
      dz = p.vz
    for (const v of this.eddies) {
      v.age += dt
      v.life -= dt
      if (this.dash > 0 || this.shield > 0) continue
      const d = dist(v, p),
        w = clamp((7.7 - d) / 5, 0, 1) * clamp(v.age * 2, 0, 1) * Math.min(1, v.life)
      if (d < 0.01 || w <= 0) continue
      const x = (v.x - p.x) / d,
        z = (v.z - p.z) / d
      dx += (x * 4.2 + z * 7.5) * w
      dz += (z * 4.2 - x * 7.5) * w
    }
    p.x += dx * dt
    p.z += dz * dt
    slide(p, 1.15)
    this.eddies = this.eddies.filter((v) => {
      if (v.life <= 0) return false
      if (this.dash <= 0 || dist(p, v) > 2.5) return true
      this.spill(v, EDDY_REWARD, 2.7)
      this.emit('breakEddy', v, EDDY_REWARD)
      return false
    })
  }
  attach(s) {
    const end = this.tow.at(-1) || this.boat
    s.x = end.x
    s.z = end.z
    this.tow.push(s)
    this.bestTow = Math.max(this.bestTow, this.tow.length)
  }
  passRings(dt) {
    const p = this.boat
    // Turning back is always an option, including during the final double bonus.
    if (dist(p, origin) < DOCK) {
      this.race = null
      this.insideStart = false
      return
    }
    const start = routes.findIndex(([ring], i) => !this.cleared.has(i) && dist(p, ring) <= RING_RADIUS)
    const entering = start !== -1 && !this.insideStart
    this.insideStart = start !== -1
    const race = this.race
    if (!race) {
      if (entering) {
        this.race = { route: start, next: 1, left: RACE_TIME }
        this.cool = 0
        this.emit('ring', p, 1)
      }
      return
    }
    race.left -= dt
    if (race.left <= TIME_EPSILON) {
      this.race = null
      this.emit('timeout')
      return
    }
    const path = routes[race.route]
    if (dist(p, path[race.next]) > RING_RADIUS) return
    this.cool = 0
    if (++race.next < path.length) {
      this.emit('ring', p, race.next)
      return
    }
    this.cleared.add(race.route)
    this.race = null
    this.magnet = MAGNET_TIME
    for (let i = 0; i < RACE_REWARD; i++) this.attach({ id: this.id++ })
    this.emit('finish', p, RACE_REWARD)
  }
  collect(dt) {
    const p = this.boat
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i]
      s.wait -= dt
      s.fall -= dt
      if (s.wait > 0 || s.fall > 0) continue
      const d = dist(s, p)
      const r = this.magnet > 0 ? MAGNET_RADIUS : this.dash > 0 ? 5 : 2.85
      if (d < r) {
        const k = 1 - Math.exp(-dt * (this.dash > 0 ? 22 : 10))
        s.x += (p.x - s.x) * k
        s.z += (p.z - s.z) * k
      }
      if (d < 1.92 || (this.dash > 0 && d < 3.5)) {
        this.stars.splice(i, 1)
        this.emit('pickup', s, this.tow.length + 1)
        this.attach(s)
      }
    }
    let prev = p
    for (const [i, s] of this.tow.entries()) {
      const gap = i === 0 ? 2.27 : 1.38,
        d = dist(s, prev)
      if (d > gap) {
        s.x = prev.x + ((s.x - prev.x) * gap) / d
        s.z = prev.z + ((s.z - prev.z) * gap) / d
      }
      if (d < gap * 0.82) {
        const angle = d < 0.08 ? p.a : Math.atan2(prev.x - s.x, prev.z - s.z)
        s.x -= Math.sin(angle) * dt * 5
        s.z -= Math.cos(angle) * dt * 5
      }
      slide(s, 0.46, LIMIT + 0.5)
      prev = s
    }
    if (dist(p, origin) < DOCK && this.tow.length) {
      const payout = this.value,
        old = this.rank
      this.score += payout
      this.trips++
      this.emit('bank', origin, payout, this.tow.length)
      this.tow = []
      this.safe = 2.1
      if (old < this.rank) this.emit('goal', p, this.rank)
    }
  }
  hunt(dt) {
    const p = this.boat
    this.sharks = this.sharks.filter((s) => s.life > 0)
    for (const s of this.sharks) {
      s.life -= dt
      s.stun -= dt
      s.warn -= dt
      if (s.warn > 0) continue
      const target = this.tow.at(-1) || p
      const away = s.stun > 0 || dist(target, origin) < DOCK + 0.3
      const a = Math.atan2(target.x - s.x, target.z - s.z) + (away ? Math.PI : 0)
      s.a += Math.atan2(Math.sin(a - s.a), Math.cos(a - s.a)) * (1 - Math.exp(-dt * 6))
      const speed = away ? 5.8 : 5.2 + this.time * 0.028
      const before = point(s.x, s.z)
      s.x += Math.sin(s.a) * speed * dt
      s.z += Math.cos(s.a) * speed * dt
      slide(s, 0.8, LIMIT + 0.65)
      if (dist(before, s) < dt * speed * 0.45 && !away) {
        s.x += Math.cos(s.a) * speed * dt
        s.z -= Math.sin(s.a) * speed * dt
        slide(s, 0.8, LIMIT + 0.65)
      }
      if (s.stun > 0) continue
      const touches = dist(p, s) < (this.dash > 0 ? 3.9 : 2.05)
      if (this.dash > 0 && touches) {
        s.life = 0
        this.saves++
        this.emit('parry', s)
        this.spill(s, 3, 2)
        continue
      }
      if (!touches && !this.tow.some((star) => dist(star, s) < 1.36)) continue
      s.stun = 2.6
      if (this.shield > 0 || this.safe > 0 || dist(p, origin) < DOCK + 0.5) {
        this.emit('block', s)
        continue
      }
      this.safe = 2.25
      if (this.tow.length === 0) {
        p.vx *= 0.25
        p.vz *= 0.25
        this.emit('miss', s)
        continue
      }
      const take = Math.min(5, Math.ceil(this.tow.length / 2))
      for (const b of this.tow.splice(-take)) {
        const u = unit(this.random() * TAU)
        this.addStar(b.x + u.x * 2.35, b.z + u.z * 2.35, 0.35, 1.2)
      }
      this.lost += take
      this.emit('bite', s, take)
    }
  }
  tick(dt, input = origin) {
    if (this.done) return
    const old = this.bonus
    // Clip the simulation as well as the clock so a late arrival cannot score.
    dt = Math.min(dt, this.left)
    this.time += dt
    if (this.left <= TIME_EPSILON) this.time = DURATION
    if (old !== this.bonus) this.emit('double')
    for (const k of ['cool', 'dash', 'safe', 'shield', 'magnet']) this[k] = Math.max(0, this[k] - dt)
    this.move(dt, input)
    this.passRings(dt)
    this.collect(dt)
    this.hunt(dt)
    if (this.stars.length > MAX_STARS) this.stars.splice(0, this.stars.length - MAX_STARS)
    this.spawn -= dt
    if (this.spawn <= 0) {
      if (this.stars.length < STAR_COUNT) {
        const near = this.stars.filter((s) => dist(s, origin) < INSHORE).length
        this.scatter(near >= INSHORE_STARS)
      }
      this.spawn = this.stars.length < STAR_COUNT - 19 ? 0.27 : 0.68
    }
    if (this.time >= this.nextShark) {
      if (this.sharks.length < 3) this.cast(2)
      this.nextShark += 12
    }
    if (this.time >= this.nextRain) {
      if (this.left > 5) this.cast(1)
      this.nextRain += 26
    }
    if (this.time >= this.nextEddy) {
      this.cast(4)
      this.nextEddy += 26
    }
    if (this.left <= 0) {
      this.done = true
      this.emit('end', this.boat, this.score)
    }
  }
}
