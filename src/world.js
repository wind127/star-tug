import * as T from 'three'
import { makeBoat, makeStar, makeShark, animateBoat, animateShark } from './crew.js'
import { makeHarbor, makeIsland, makeBuoy } from './islands.js'
import { islands, routes, DOCK, LIMIT, TAU, RING_RADIUS, MAGNET_RADIUS, clamp } from './game.js'
import { BUOYS, makeWater, radial, makeSpiral } from './sea.js'

const PI = Math.PI
const vec = new T.Vector3()
const flat = new T.PlaneGeometry(1, 1)
const rgb = (color, opacity = 1) =>
  new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide })
function circle(r, w, color, segments = 80, span = TAU) {
  const m = new T.Mesh(new T.RingGeometry(r - w, r, segments, 1, 0, span), rgb(color))
  m.rotation.x = -PI / 2
  return m
}
function track(n, fn) {
  const g = new T.Group()
  for (let i = 0; i < n; i++) g.add(fn(i))
  return g
}
function place(g, x, y, z, scale = 1, a = 0) {
  g.position.set(x, y, z)
  g.scale.setScalar(scale)
  g.rotation.y = a
  return g
}
function shadow(map, x, z, o = 0.38, color = 0x054376) {
  const m = new T.Mesh(
    flat,
    new T.MeshBasicMaterial({ color, map, transparent: true, opacity: o, depthWrite: false }),
  )
  m.rotation.x = -PI / 2
  m.scale.set(x, z, 1)
  m.position.set(0.12, -0.028, 0.06)
  m.renderOrder = 1
  return m
}
function group(...children) {
  const g = new T.Group()
  g.add(...children)
  return g
}
function makeDock(map) {
  const gate = group(
    shadow(map, 8, 8, 0.66, 0x60ffbc),
    circle(DOCK, 0.135, 0xfffcaa),
    circle(DOCK + 0.24, 0.04, 0xffffff),
  )
  gate.children[0].position.set(0, -0.018, 0)
  const dots = track(12, (i) => {
    const m = circle(DOCK - 0.18, 0.14, 0xffffff, 8, 0.31)
    m.rotation.z = (i * TAU) / 12
    return m
  })
  dots.rotation.order = 'YXZ'
  gate.add(dots)
  const cone = new T.Mesh(
    new T.CylinderGeometry(DOCK, DOCK, 1, 72, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader:
        'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying float h;void main(){gl_FragColor=vec4(.88,1.,.41,.55*(1.-h)*(1.-h));}',
    }),
  )
  cone.position.y = 0.5
  gate.add(cone)
  return gate
}

// A striped life ring floats at the edge of the actual checkpoint. All four
// routes share the meshes, including the arrows that point along the water.
function makeRelay(map) {
  const tube = new T.TorusGeometry(RING_RADIUS - 0.15, 0.2, 12, 128)
  const colors = []
  for (let i = 0; i < tube.attributes.position.count; i++) {
    const stripe = Math.round(tube.attributes.uv.getX(i) * 128) % 16
    const color = stripe < 4 ? 0xfff7df : 0xff3268
    colors.push(...new T.Color(color).toArray())
  }
  tube.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const band = new T.Mesh(tube, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.49 }))
  band.rotation.x = -PI / 2
  const shape = new T.Shape()
  shape.moveTo(-0.9, 0.16)
  shape.lineTo(-0.21, -0.42)
  shape.quadraticCurveTo(0, -0.61, 0.21, -0.42)
  shape.lineTo(0.9, 0.16)
  shape.quadraticCurveTo(1.03, 0.78, 0.64, 0.56)
  shape.lineTo(0, 0.12)
  shape.lineTo(-0.64, 0.56)
  shape.quadraticCurveTo(-1.03, 0.78, -0.9, 0.16)
  const arrow = new T.ShapeGeometry(shape).rotateX(-PI / 2)
  const chevron = group(
    new T.Mesh(arrow, new T.MeshBasicMaterial({ color: 0xd82a62 })),
    place(new T.Mesh(arrow, new T.MeshBasicMaterial({ color: 0xfff8ae })), 0, 0.06, 0, 0.78),
  )
  const halo = shadow(map, 6.3, 6.3, 0.6, 0xff5a8b)
  halo.position.set(0, 0, 0)
  const gates = routes.map(() => {
    const arrows = group(place(chevron.clone(), 0, 0, -0.54), place(chevron.clone(), 0, 0, 0.54))
    const ring = band.clone()
    const pulse = circle(RING_RADIUS + 0.15, 0.066, 0xfff8f2)
    return { mesh: group(halo.clone(), ring, pulse, arrows), ring, pulse, arrows }
  })
  const treasure = group(
    place(makeStar(), -1.33, 0, 0, 0.72),
    place(makeStar(), 1.33, 0, 0, 0.72),
    place(makeStar(), 0, 0.16, 0, 1.53),
  )
  const path = track(12, () => chevron.clone())
  const magnet = track(3, () => circle(MAGNET_RADIUS, 0.082, 0xfff18a, 96))
  return {
    mesh: group(...gates.map((gate) => gate.mesh), treasure, path, magnet),
    animate(g, t) {
      const { race, cleared, boat } = g
      treasure.visible = false
      gates.forEach(({ mesh, ring, pulse, arrows }, i) => {
        mesh.visible = race ? race.route === i : !cleared.has(i)
        if (!mesh.visible) return
        const n = race ? race.next : 0
        const target = routes[i][n],
          next = routes[i][n + 1]
        mesh.position.set(target.x, 0, target.z)
        ring.position.y = 0.18 + 0.072 * Math.sin(t * 4)
        ring.rotation.z = t * 0.48
        const phase = (t * 0.9) % 1
        pulse.scale.setScalar(1 + phase * 0.22)
        pulse.material.opacity = 1 - phase
        arrows.visible = !!next
        if (next) {
          arrows.rotation.y = Math.atan2(next.x - target.x, next.z - target.z)
          arrows.position.y = 0.29 + 0.14 * Math.sin(t * 5)
        } else {
          treasure.visible = true
          place(treasure, target.x, 0.44 + 0.22 * Math.sin(t * 5), target.z + 0.55)
          treasure.rotation.z = 0.1 * Math.sin(t * 4)
        }
      })
      path.visible = !!race
      if (race) {
        const goal = routes[race.route][race.next]
        const x = goal.x - boat.x,
          z = goal.z - boat.z,
          end = Math.hypot(x, z) - RING_RADIUS - 0.54
        place(path, boat.x, 0.08, boat.z, 1, Math.atan2(x, z))
        path.children.forEach((m, i) => {
          const d = 2.4 + i * 2.3 + ((t * 3.8) % 2.3)
          m.visible = d < end
          if (m.visible) place(m, 0, 0, d, Math.min(0.77, end - d, d - 2.4))
        })
      }
      magnet.visible = g.magnet > 0
      if (magnet.visible) {
        magnet.position.set(boat.x, 0.02, boat.z)
        magnet.children.forEach((m, i) => {
          const u = i ? (t * 0.78 + i / 2) % 1 : 0
          m.scale.setScalar(1 - 0.8 * u)
          m.material.opacity = (i ? 0.65 * Math.sin(u * PI) : 0.88) * Math.min(1, g.magnet * 2)
        })
      }
    },
  }
}

export class Ocean {
  constructor(canvas) {
    const r = (this.r = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    }))
    r.setClearColor(0x20c8d4)
    this.scene = new T.Scene()
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 220)
    this.sun = new T.DirectionalLight(0xfff2db, 2.03)
    this.sun.position.set(-12, 22, 9)
    this.scene.add(this.sun, new T.HemisphereLight(0xfffaff, 0xb3d5fa, 2.01))
    const map = (this.map = radial())
    this.water = makeWater()
    this.scene.add(this.water)
    this.land = islands.map(([x, z, r], i) => {
      const m = group(i ? makeIsland(i) : makeHarbor(), shadow(map, 7.3, 7.3, 0.42))
      m.children[1].position.x = 0.42
      this.scene.add(m)
      return place(m, x, 0, z, r / 3)
    })
    this.dock = makeDock(map)
    this.scene.add(this.dock)
    this.relay = makeRelay(map)
    this.scene.add(this.relay.mesh)
    this.buoys = track(BUOYS, (i) => {
      const a = (i * TAU) / BUOYS
      return place(
        group(makeBuoy(), shadow(map, 1.65, 1.6)),
        Math.sin(a) * (LIMIT + 1),
        0,
        Math.cos(a) * (LIMIT + 1),
        0.86,
        a,
      )
    })
    this.scene.add(this.buoys)
    this.boat = makeBoat()
    this.hull = group(this.boat, shadow(map, 3.35, 4.55, 0.54))
    this.scene.add(this.hull)
    this.ring = circle(2.2, 0.08, 0xefffff)
    this.shield = group(
      new T.Mesh(
        new T.SphereGeometry(2.22, 36, 24),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          vertexShader:
            'varying vec3 norm;void main(){norm=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'varying vec3 norm;void main(){float n=pow(1.-abs(normalize(norm).z),2.0);gl_FragColor=vec4(.28+n*.7,1.,1.,.06+n*.96);}',
        }),
      ),
      this.ring,
    )
    this.ring.position.y = -0.86
    this.scene.add(this.shield)
    this.pools = { stars: [], sharks: [], eddies: [] }
    this.visibleStars = []
    this.factories = {
      stars: () => group(makeStar(), shadow(map, 1.92, 1.63, 0.4), circle(0.77, 0.034, 0xfffee9, 36, 4.15)),
      sharks: () => group(makeShark(), shadow(map, 3.12, 4.01, 0.51), circle(1.94, 0.09, 0xff453e, 48)),
      eddies: () => makeSpiral(),
    }
    this.rope = new T.Line(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xfff8bb }))
    this.rope.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(3072), 3))
    this.rope.frustumCulled = false
    this.scene.add(this.rope)
    // Bubbles, the engine wake, and collection bursts share a single instanced mesh.
    this.fx = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial(), 520)
    this.fx.frustumCulled = false
    this.parts = []
    this.scene.add(this.fx)
    this.tmp = new T.Object3D()
    this.color = new T.Color()
    this.center = { x: 0, z: 0 }
    this.shake = 0
    this.wake = 0
    this.menu = null
    this.screen()
  }
  screen() {
    this.w = innerWidth
    this.h = innerHeight
    this.ar = this.w / this.h
    this.quality = Math.min(devicePixelRatio || 1, 1.8, Math.sqrt(2480000 / (this.w * this.h)))
    this.r.setPixelRatio(this.quality)
    this.r.setSize(this.w, this.h, false)
    this.arrange()
  }
  arrange() {
    const menu = this.menu,
      port = this.ar < 0.91
    const height = menu
      ? port
        ? Math.max(16, 10.6 / this.ar)
        : Math.max(12.1, 17 / this.ar)
      : Math.max(25.5, 18 / this.ar)
    const width = height * this.ar
    Object.assign(this.cam, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
    this.cam.updateProjectionMatrix()
    this.angle = menu ? 0.662 : 0.968
    const shift = port ? -1.8 : Math.min(width * 0.066, 1.49)
    const menuPos = port
      ? [
          [shift, -height * 0.22, Math.min(1.65, height * 0.069)],
          [width * 0.53, 5.8, 1.82],
          [-width * 0.58, 6.8, 1.85],
        ]
      : [
          [shift, -height * 0.414, 1.43],
          [width * 0.5 + 0.1, 6.9, 2.22],
          [-width * 0.5 + 0.65, -10.9, 3],
        ]
    this.land.forEach((isle, i) => {
      const [x, z, r] = menu && i < 3 ? menuPos[i] : islands[i]
      isle.visible = !menu || i < 3
      place(isle, x, 0, z, r / 3)
    })
    this.water.material.uniforms.menu.value = menu ? 1 : 0
    this.buoys.visible = this.dock.visible = this.relay.mesh.visible = !menu
  }
  project(x, z, y = 0) {
    vec.set(x, y, z).project(this.cam)
    return { x: (vec.x * 0.5 + 0.5) * this.w, y: (0.5 - vec.y * 0.5) * this.h }
  }
  pool(name, n, apply) {
    const arr = this.pools[name]
    for (let i = 0; i < n; i++) {
      if (!arr[i]) {
        const mesh = this.factories[name]()
        arr.push(mesh)
        this.scene.add(mesh)
      }
      arr[i].visible = true
      apply(arr[i], i)
    }
    for (let i = n; i < arr.length; i++) arr[i].visible = false
  }
  burst(x, z, n, color, force = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        v = (2 + Math.random() * 5) * force
      this.parts.push({
        x,
        y: 0.4,
        z,
        vx: Math.sin(a) * v,
        vz: Math.cos(a) * v,
        vy: Math.random() * 9 * force + 3,
        size: 0.08 + Math.random() * 0.15,
        age: 0,
        life: 0.45 + Math.random() * 0.38,
        col: i % 3 === 0 ? 0xffffff : color,
      })
    }
  }
  particles(dt, p, scale, speed, t) {
    this.wake += dt
    const sn = Math.sin(p.a),
      cs = Math.cos(p.a)
    const max = this.menu ? 7 : 4
    if (speed > 0.05 && this.wake > 0.015) {
      this.wake = 0
      for (let i = 0; i < max; i++) {
        const k = i % 2 ? 1 : -1
        const u = (0.47 + Math.random() * 0.56) * k,
          v = Math.random() * 1.8 - 1.3
        const f = (2 + Math.random() * 2) * k,
          bwd = (this.menu ? 8 : 3) * (0.6 + Math.random() * 0.8)
        this.parts.push({
          x: p.x + (cs * u + sn * v) * scale,
          y: 0.06,
          z: p.z + (-sn * u + cs * v) * scale,
          vx: cs * f - sn * bwd,
          vy: Math.random() * 3.2 * speed,
          vz: -sn * f - cs * bwd,
          col: i % 3 === 0 ? 0x9af5f8 : 0xf4feff,
          size: (0.05 + Math.random() * 0.16) * scale,
          life: 0.25 + Math.random() * 0.58,
          age: 0,
          wake: true,
        })
      }
    }
    const tmp = this.tmp
    if (this.parts.length > 455) this.parts.splice(0, this.parts.length - 455)
    let j = 0
    for (const b of this.parts) {
      b.x += b.vx * dt
      b.z += b.vz * dt
      b.y += b.vy * dt
      b.vy -= 22 * dt
      b.age += dt
      if (b.wake) b.y = Math.max(0.014, b.y)
      if (b.age > b.life || b.y < -0.3) continue
      tmp.position.set(b.x, b.y, b.z)
      const size = b.size * (1 - b.age / b.life)
      tmp.scale.set(size, b.wake && b.y < 0.1 ? size * 0.28 : size, size)
      tmp.updateMatrix()
      this.fx.setMatrixAt(j, tmp.matrix)
      this.fx.setColorAt(j, this.color.set(b.col))
      this.parts[j++] = b
    }
    this.parts.length = j
    this.fx.count = j
    this.fx.instanceMatrix.needsUpdate = true
    if (this.fx.instanceColor) this.fx.instanceColor.needsUpdate = true
  }
  draw(g, menu, t, dt) {
    if (this.menu !== menu) {
      this.menu = menu
      this.arrange()
      this.center.x = 0
      this.center.z = menu ? 0 : 2.6
      this.parts.length = 0
    }
    const port = this.ar < 0.91,
      w = this.cam.right * 2
    const p = menu
      ? {
          x: port ? -0.57 : Math.min(6.5, w * 0.178),
          z: port ? 3.7 : 3.13,
          a: -0.69 + 0.078 * Math.sin(t * 0.82),
          bank: 0.098 * Math.cos(t * 1.05),
        }
      : g.boat
    let scale = menu ? (port ? Math.min(1.36, this.cam.top * 0.158) : 1.79) : 1
    const speed = menu ? 0.88 : clamp(Math.hypot(p.vx, p.vz) / 10, 0, 1)
    if (!menu) {
      // Bound camera lag even when dashing at the edge of a narrow screen.
      const ease = 1 - Math.exp(-dt * 6)
      const aim = g.race ? routes[g.race.route][g.race.next] : p
      const follow = (pos, v, target, center) =>
        pos + clamp((center - pos) * (1 - ease) + (v * 0.2 + (target - pos) * 0.11) * ease, -3, 3)
      this.center.x = follow(p.x, p.vx, aim.x, this.center.x)
      this.center.z = follow(p.z, p.vz, aim.z, this.center.z)
      this.relay.animate(g, t)
    }
    this.shake = Math.max(0, this.shake - dt * 1.1)
    const cx = this.center.x + (Math.random() - 0.5) * this.shake,
      cz = this.center.z + (Math.random() - 0.5) * this.shake
    this.cam.position.set(cx, 65 * Math.sin(this.angle), cz + 65 * Math.cos(this.angle))
    this.cam.lookAt(cx, 0, cz)
    this.cam.updateMatrixWorld()
    // Only nearby shores can affect the fragment shader. Include the shallow
    // water shelf beyond the beach, even when the island itself is offscreen.
    const halfZ = this.cam.top / Math.sin(this.angle)
    const inView = (x, z, pad) => Math.abs(x - cx) < this.cam.right + pad && Math.abs(z - cz) < halfZ + pad
    const water = this.water.material.uniforms
    water.time.value = t
    let count = 0
    for (const land of this.land) {
      const { x, z } = land.position
      const r = land.scale.x * 3
      if (land.visible && inView(x, z, r + 5)) water.shore.value[count++].set(x, z, r)
    }
    water.shoreCount.value = count
    place(this.hull, p.x, 0, p.z, scale, p.a)
    this.boat.position.y = 0.044 + 0.075 * Math.sin(t * 3.1)
    this.boat.rotation.set(
      -speed * 0.058 + 0.04 * Math.sin(t * 2.97),
      0,
      p.bank + 0.028 * Math.cos(t * 3.26),
    )
    animateBoat(this.boat, t, speed)
    this.shield.visible = !menu && (g.shield > 0 || g.dash > 0 || g.safe > 0)
    this.shield.position.set(p.x, 1, p.z)
    this.shield.scale.setScalar(1 + Math.sin(t * 7) * 0.027)
    this.dock.children[3].rotation.y = t * 0.57
    this.dock.children[4].scale.y = 0.85 + 0.2 * Math.sin(t * 4)
    this.dock.children[4].position.y = this.dock.children[4].scale.y * 0.5
    this.buoys.children.forEach((b, i) => {
      b.visible = inView(b.position.x, b.position.z, 2)
      if (b.visible) b.children[0].position.y = Math.sin(t * 2 + i) * 0.1
    })
    const trail = menu
      ? (port
          ? [
              [1.53, 1.4],
              [2.83, 0.1],
              [3.55, -1.7],
            ]
          : [
              [p.x + 2.93, 1.21],
              [p.x + 4.28, -0.68],
              [p.x + 5.1, -2.9],
              [p.x + 4.91, -5.31],
            ]
        ).map(([x, z], id) => ({ x, z, id }))
      : g.tow
    const loose = menu
      ? (port
          ? [
              [-3.76, 5.1],
              [-3.67, 0.18],
            ]
          : [
              [0.46, 7.92],
              [p.x - 3.99, 3.5],
              [-w * 0.41, 6.65],
            ]
        ).map(([x, z], id) => ({ x, z, id }))
      : g.stars
    const attr = this.rope.geometry.attributes.position
    attr.setXYZ(0, p.x, 0.27, p.z)
    // Keep the whole rope continuous, but size the mesh pool to visible stars.
    const nearby = this.visibleStars
    nearby.length = 0
    trail.forEach((s, i) => {
      attr.setXYZ(i + 1, s.x, 0.29, s.z)
      if (inView(s.x, s.z, 2)) nearby.push(s)
    })
    const towed = nearby.length
    for (const s of loose) if (inView(s.x, s.z, s.fall > 0 ? 10 : 2)) nearby.push(s)
    this.pool('stars', nearby.length, (m, i) => {
      const on = i < towed,
        s = nearby[i]
      const size = menu ? (port ? 0.95 : 1.21) : on ? 0.87 : 1.04
      const bob = Math.sin(t * 2.9 + s.id * 8)
      const fall = Math.max(0, s.fall || 0)
      place(m, s.x, 0, s.z, size)
      const [star, , wave] = m.children
      star.position.y = 0.126 + bob * 0.119 + fall * fall * 7
      star.rotation.z = Math.sin(t * 2.8 + s.id * 8) * 0.14
      star.rotation.y = 0.15 * Math.sin(t * 3 + s.id * 0.8)
      star.rotation.x = menu ? -0.3 : 0
      wave.rotation.z = t + s.id
      wave.scale.setScalar(1 + bob * 0.1)
      wave.material.opacity = 0.54 + bob * 0.27
    })
    this.rope.geometry.setDrawRange(0, trail.length + 1)
    attr.needsUpdate = true
    const sharks = menu
      ? [{ x: port ? 2.63 : p.x + 1.47, z: port ? -4.34 : -5.72, a: port ? -0.55 : -0.65 }]
      : g.sharks
    this.pool('sharks', sharks.length, (m, i) => {
      const s = sharks[i]
      place(m, s.x, 0, s.z, menu ? (port ? 0.93 : 1.02) : 1, s.a + Math.cos(t * 5) * 0.065)
      const [shark, , ring] = m.children
      shark.position.y = 0.07 * Math.sin(t * 3.6) - (s.warn > 0 ? 0.6 : 0)
      shark.rotation.z = s.stun > 0 ? Math.cos(t * 6) * 0.85 : 0
      animateShark(shark, t, 0.91)
      ring.visible = s.warn > 0
      ring.scale.setScalar(1 + Math.sin(t * 9) * 0.22)
    })
    this.pool('eddies', menu ? 0 : g.eddies.length, (m, i) => {
      const v = g.eddies[i]
      m.position.set(v.x, 0.012, v.z)
      m.rotation.z = -t * 2.6
      m.scale.setScalar(Math.max(0.02, Math.min(1, v.age * 2, v.life)))
    })
    this.particles(dt, p, scale, speed, t)
    this.r.render(this.scene, this.cam)
  }
}
