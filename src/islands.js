import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const PI = Math.PI,
  TAU = PI * 2
const { sin, cos } = Math
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const up = V(0, 1, 0)
const red = 0xff4937,
  white = 0xfff7dc,
  navy = 0x183759,
  gold = 0xffb32d
const wood = 0xb36739,
  rope = 0xffdb92
const paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
const light = new THREE.MeshBasicMaterial({ vertexColors: true })
const ball = new THREE.SphereGeometry(1, 10, 6)
const pebble = new THREE.IcosahedronGeometry(1, 0)
const box = new THREE.BoxGeometry()
const rod = new THREE.CylinderGeometry(1, 1, 1, 7)

// Bake the little parts into one indexed mesh per material, keeping local lighting normals.
function model(name, seed) {
  const result = new THREE.Group()
  result.name = name
  let random = Math.imul((seed | 0) + 37, 16807) >>> 0
  const rnd = () => (random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 4294967296
  const batches = new Map()
  const p = V(),
    n = V(),
    mat = new THREE.Matrix4(),
    normals = new THREE.Matrix3()
  function add(g, c, pos, scale = [1, 1, 1], rotation = [0, 0, 0], material = paint) {
    if (!batches.has(material)) batches.set(material, { xyz: [], norm: [], rgb: [], idx: [] })
    const { xyz, norm, rgb, idx } = batches.get(material)
    const offset = xyz.length / 3,
      col = new THREE.Color(c)
    const q = rotation.isQuaternion
      ? rotation
      : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation))
    mat.compose(V(...pos), q, V(...scale))
    normals.getNormalMatrix(mat)
    const { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mat)
      n.fromBufferAttribute(normal, i).applyNormalMatrix(normals)
      xyz.push(p.x, p.y, p.z)
      norm.push(n.x, n.y, n.z)
      rgb.push(col.r, col.g, col.b)
    }
    if (g.index) for (const i of g.index.array) idx.push(offset + i)
    else for (let i = 0; i < position.count; i++) idx.push(offset + i)
  }
  function finish() {
    for (const [material, data] of batches) {
      const g = new THREE.BufferGeometry()
      for (const [key, values] of Object.entries({
        position: data.xyz,
        normal: data.norm,
        color: data.rgb,
      })) {
        g.setAttribute(key, new THREE.Float32BufferAttribute(values, 3))
      }
      g.setIndex(data.idx)
      const mesh = new THREE.Mesh(g, material)
      mesh.castShadow = mesh.receiveShadow = material === paint
      result.add(mesh)
    }
    return result
  }
  const oval = (c, at, size, rot) => add(ball, c, at, size, rot)
  const block = (c, at, size, bevel = 0, rot) => {
    if (bevel) add(new RoundedBoxGeometry(...size, 1, bevel), c, at, undefined, rot)
    else add(box, c, at, size, rot)
  }
  function post(c, a, b, r) {
    const start = V(...a),
      end = V(...b),
      delta = end.clone().sub(start)
    const h = delta.length()
    add(
      rod,
      c,
      start.lerp(end, 0.5).toArray(),
      [r, h, r],
      new THREE.Quaternion().setFromUnitVectors(up, delta.normalize()),
    )
  }
  function band(c, at, bottom, top, h, sides = 20, material) {
    add(new THREE.CylinderGeometry(top, bottom, h, sides), c, at, undefined, undefined, material)
  }
  function ring(c, at, r, tube, rot = [PI / 2, 0, 0], segments = 24) {
    add(new THREE.TorusGeometry(r, tube, 6, segments), c, at, undefined, rot)
  }
  function surface(c, points, indices, pos = [0, 0, 0], rot) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(g, c, pos, undefined, rot)
  }
  function line(c, a, b, sag, radius, count = 9) {
    const point = (t) => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
      a[2] + (b[2] - a[2]) * t,
    ]
    let from = a
    for (let i = 1; i <= count; i++) {
      const to = point(i / count)
      post(c, from, to, radius)
      from = to
    }
    return point
  }
  return { add, oval, block, post, band, ring, surface, line, rnd, finish }
}

// Smooth, slightly asymmetrical beach with a warm wet edge and a raised patch of grass.
function beach(m, seed, grass = 1) {
  const layer = (c, rows, pos) => {
    const profile = rows.map(([r, y]) => new THREE.Vector2(r, y))
    const g = new THREE.LatheGeometry(profile, 36)
    const points = g.attributes.position
    for (let i = 0; i < points.count; i++) {
      const a = (Math.floor(i / profile.length) * TAU) / 36
      const f = 1 + 0.039 * sin(a * 3 + seed) + 0.032 * cos(a * 5 - seed) + 0.023 * sin(a * 9 + 1)
      points.setXYZ(i, points.getX(i) * f, points.getY(i), points.getZ(i) * f * 0.96)
    }
    g.computeVertexNormals()
    m.add(g, c, pos)
  }
  layer(
    0xf9b259,
    [
      [2.76, -0.48],
      [3, -0.03],
      [2.93, 0.13],
      [2.72, 0.22],
    ],
    [0, 0, 0],
  )
  layer(
    0xffdf8c,
    [
      [2.95, 0.11],
      [2.85, 0.22],
      [2.47, 0.41],
      [1.9, 0.52],
      [0, 0.56],
    ],
    [0, 0, 0],
  )
  if (grass > 0) {
    const r = 2.04 * grass
    layer(
      0x6abf46,
      [
        [r, 0.28],
        [r * 1.04, 0.54],
        [r * 0.95, 0.67],
      ],
      [0, 0, -0.43],
    )
    layer(
      0xa8de42,
      [
        [r * 1.04, 0.55],
        [r, 0.66],
        [r * 0.84, 0.73],
        [0, 0.75],
      ],
      [0, 0, -0.43],
    )
  }
  for (let i = 0; i < 26; i++) {
    const a = m.rnd() * TAU,
      r = 2.25 + m.rnd() * 0.49
    const d = 0.035 + m.rnd() * 0.068
    m.add(
      pebble,
      i % 3 === 0 ? 0xfff1be : 0xe8af57,
      [r * cos(a), 0.47 - (r - 2.23) * 0.4, r * sin(a) * 0.97],
      [d * 1.25, d * 0.57, d],
      [0, a, 0],
    )
  }
}

function rocks(m, x, y, z, s, count = 4) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.3,
      d = i ? s * 0.79 : 0,
      r = s * (i ? 0.35 + m.rnd() * 0.28 : 1)
    const col = [0x688292, 0x99a4a4, 0x8397a0, 0x919ba1][i % 4]
    m.add(
      pebble,
      col,
      [x + cos(a) * d, y + r * 0.28, z + sin(a) * d],
      [r, r * (0.74 + m.rnd() * 0.6), r * 0.91],
      [0.25, a, 0.45],
    )
  }
}

function bush(m, x, y, z, s, flowers = false) {
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    const h = s * (0.53 + 0.24 * m.rnd())
    m.oval(
      [0x18a860, 0x65c740, 0x33bf64][i % 3],
      [x + cos(a) * s * 0.33, y + h * 0.52, z + sin(a) * s * 0.33],
      [s * 0.29, h, s * 0.21],
      [0, -a, -0.84, 'YXZ'],
    )
  }
  if (flowers) {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1,
        fx = x + s * cos(a) * 0.49,
        fz = z + s * sin(a) * 0.49
      for (let j = 0; j < 5; j++) {
        m.add(
          pebble,
          i === 1 ? 0xff6382 : white,
          [fx + cos(j * 1.26) * 0.083, y + s * 0.89, fz + sin(j * 1.26) * 0.083],
          [0.089, 0.056, 0.089],
        )
      }
      m.add(pebble, gold, [fx, y + s * 0.95, fz], [0.078, 0.073, 0.078])
    }
  }
}

function palm(m, x, y, z, s, lean) {
  const at = (t) => [x + lean * (2 * t - t * t), y + s * 2.3 * t, z - s * 0.29 * t]
  for (let i = 0; i < 8; i++) {
    const a = at(i / 8),
      b = at((i + 1) / 8),
      r = s * (0.192 - i * 0.009)
    m.post(i % 2 ? 0xd58745 : 0xb16c38, a, b, r)
    m.post(0xf0ab5d, a, at((i + 0.18) / 8), r * 1.11)
  }
  const [tx, ty, tz] = at(1)
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + lean,
      length = (i < 6 ? 1.46 : 1.16) * s
    const verts = [],
      faces = []
    const drop = i < 6 ? 0.74 + m.rnd() * 0.42 : 0.28 + m.rnd() * 0.28
    for (let j = 0; j <= 10; j++) {
      const t = j / 10
      const w = s * 0.34 * (0.03 + sin(PI * t) ** 0.73)
      const h = s * ((i < 6 ? 0.88 : 1.34) * t - drop * 1.55 * t * t)
      verts.push(t * length, h - w * 0.48, -w * (j === 6 ? 0.25 : 1))
      verts.push(t * length, h, 0)
      verts.push(t * length, h - w * 0.48, w * (j === 4 || j === 8 ? 0.37 : 1))
      if (j) for (const k of [j * 3 - 3, j * 3 - 2]) faces.push(k, k + 1, k + 3, k + 1, k + 4, k + 3)
    }
    m.surface(
      [0x0da966, 0x40be4d, 0x22b667, 0x6dcf42, 0x72d838][i % 5],
      verts,
      faces,
      [tx, ty, tz],
      [0, a, 0],
    )
  }
  for (const a of [0.54, 1.74, 3.3]) {
    m.oval(
      0xa0592b,
      [tx + 0.22 * s * cos(a), ty - 0.14 * s, tz + 0.22 * s * sin(a)],
      [0.18 * s, 0.21 * s, 0.17 * s],
    )
  }
}

function starfish(m, x, y, z, r, color = 0xff6a4f) {
  const verts = [0, r * 0.36, 0],
    indices = []
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10 + x,
      d = i % 2 ? r * 0.42 : r
    verts.push(cos(a) * d, 0, sin(a) * d)
    indices.push(0, ((i + 1) % 10) + 1, i + 1)
  }
  m.surface(color, verts, indices, [x, y, z], [z * 0.135, 0, -x * 0.135])
}

function lifering(m, x, y, z, r, angle = 0) {
  const rotation = [angle, 0, 0]
  m.ring(white, [x, y, z], r, r * 0.29, rotation)
  for (let i = 0; i < 4; i++) {
    const arc = new THREE.TorusGeometry(r, r * 0.308, 7, 5, 0.82)
    m.add(arc, red, [x, y, z], undefined, [angle, 0, PI * 0.12 + (i * PI) / 2])
  }
}

function pennants(m, a, b, count, sag) {
  const point = m.line(navy, a, b, sag, 0.018)
  for (let i = 0; i < count; i++) {
    const u = point((i + 0.16) / count),
      v = point((i + 0.84) / count)
    const tip = point((i + 0.5) / count)
    tip[1] -= 0.33
    tip[2] += 0.17
    m.surface([red, gold, 0x33cde2, white, 0xff6695][i % 5], [...u, ...tip, ...v], [0, 1, 2])
  }
}

function lighthouse(m) {
  const x = -0.25,
    z = -0.46
  const stripe = (c, y, r1, r2, h, mat) => m.band(c, [x, y, z], r1, r2, h, 32, mat)
  stripe(navy, 0.84, 1.08, 1.08, 0.24)
  stripe(white, 1.02, 1.04, 1.0, 0.14)
  for (let i = 0; i < 4; i++)
    stripe(i % 2 ? red : white, 1.49 + 0.8 * i, 0.96 - 0.08 * i, 0.88 - 0.08 * i, 0.801)
  stripe(navy, 4.18, 0.69, 1.04, 0.22)
  stripe(white, 4.31, 1.07, 1.07, 0.105)
  stripe(navy, 4.4, 1.13, 1.12, 0.12)
  stripe(0x286585, 4.51, 0.66, 0.62, 0.14)
  stripe(0xffcc38, 4.96, 0.577, 0.577, 0.8, light)
  stripe(0xfff697, 4.99, 0.58, 0.58, 0.37, light)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    const at = (r, y) => [x + r * cos(a), y, z + r * sin(a)]
    m.post(navy, at(1.04, 4.4), at(1.04, 4.84), 0.034)
    if (i % 2 === 0) m.post(navy, at(0.59, 4.5), at(0.59, 5.42), 0.062)
  }
  m.ring(navy, [x, 4.85, z], 1.04, 0.042)
  m.ring(navy, [x, 4.62, z], 1.04, 0.022)
  stripe(navy, 5.4, 0.87, 0.87, 0.14)
  stripe(0x25618a, 5.72, 0.88, 0.115, 0.51)
  stripe(navy, 5.98, 0.14, 0.13, 0.15)
  m.oval(gold, [x, 6.13, z], [0.146, 0.146, 0.146])
  // Recessed windows on opposite sides of the tower.
  for (const [a, y, r] of [
    [0, 3.43, 0.722],
    [1.42, 2.62, 0.8],
    [-1.24, 2.62, 0.8],
  ]) {
    const at = (d) => [x + sin(a) * (r + d), y, z + cos(a) * (r + d)]
    m.oval(navy, at(0.019), [0.23, 0.23, 0.078], [0, a, 0])
    m.ring(gold, at(0.063), 0.205, 0.042, [0, a, 0], 16)
    m.oval(0x76d5fa, at(0.09), [0.118, 0.118, 0.023], [0, a, 0])
  }
  m.block(navy, [x, 1.42, z + 0.93], [0.68, 0.95, 0.12], 0.06)
  m.oval(navy, [x, 1.87, z + 0.93], [0.34, 0.33, 0.06])
  m.block(0x269cca, [x, 1.43, z + 1.0], [0.48, 0.88, 0.065], 0.032)
  m.oval(0x269cca, [x, 1.85, z + 1.0], [0.24, 0.24, 0.035])
  m.oval(gold, [x + 0.145, 1.42, z + 1.05], [0.062, 0.062, 0.062])
  m.block(white, [x, 0.86, z + 1.14], [0.87, 0.27, 0.45], 0.05)
  m.block(white, [x, 0.78, z + 1.39], [0.99, 0.15, 0.35], 0.04)
}

function dock(m) {
  for (const s of [-1, 1]) m.block(wood, [s * 0.62, 0.393, 3.03], [0.18, 0.16, 2.85])
  for (let i = 0; i < 10; i++) {
    const z = 1.675 + 0.282 * i,
      y = 0.555 + m.rnd() * 0.014
    m.block([0xe79950, 0xffbd68, 0xe8a45c][i % 3], [0, y, z], [1.76 + m.rnd() * 0.07, 0.17, 0.27], 0.033, [
      0,
      m.rnd() * 0.024 - 0.012,
      0,
    ])
    for (const s of [-1, 1]) m.band(wood, [s * 0.62, y + 0.086, z], 0.026, 0.026, 0.007, 6)
  }
  for (const s of [-1, 1])
    for (const z of [1.77, 3.04, 4.31]) {
      const x = s * 0.88
      m.band(wood, [x, 0.42, z], 0.135, 0.135, 1.41, 12)
      m.band(0xffc276, [x, 1.13, z], 0.129, 0.123, 0.035, 12)
      m.band(rope, [x, 0.965, z], 0.15, 0.15, 0.115, 12)
      if (z < 4.3) m.line(rope, [x, 0.96, z], [x, 0.96, z + 1.27], 0.2, 0.035, 6)
    }
  lifering(m, 0.56, 0.735, 3.52, 0.25, -PI / 2)
  for (const [x, z, y] of [
    [-1.25, 1.64, 0.76],
    [-1.72, 1.25, 0.77],
    [-1.48, 1.44, 1.24],
  ]) {
    m.block(wood, [x, y, z], [0.51, 0.48, 0.51], 0.035)
    m.block(0xf0ae61, [x, y + 0.215, z], [0.522, 0.074, 0.52], 0.015)
    m.block(0xffd18b, [x, y, z], [0.127, 0.5, 0.526])
  }
}

export function makeHarbor() {
  const m = model('Beacon Cay', 11)
  beach(m, 11)
  rocks(m, -2.57, 0.15, -0.56, 0.63)
  rocks(m, 2.45, 0.17, -0.89, 0.68)
  rocks(m, 2.27, 0.27, 1.16, 0.36)
  palm(m, 1.43, 0.64, -0.37, 1.18, 0.72)
  palm(m, -1.62, 0.59, -0.65, 0.79, -0.71)
  bush(m, 1.27, 0.69, 0.55, 0.62, true)
  bush(m, 1.93, 0.45, 0.38, 0.49)
  bush(m, -1.52, 0.69, 0.17, 0.51, true)
  bush(m, -2.1, 0.44, 0.72, 0.39)
  bush(m, 0.68, 0.67, -1.62, 0.65)
  lighthouse(m)
  dock(m)
  for (const s of [-1, 1]) {
    const x = 1.84 * s
    m.post(wood, [x, 0.41, 1.26], [x, 2.2, 1.26], 0.051)
    m.oval(gold, [x, 2.23, 1.26], [0.089, 0.089, 0.089])
    pennants(m, [x, 2.15, 1.26], [-0.25 + 0.61 * s, 3.18, 0.02], 5, 0.43)
  }
  starfish(m, 1.5, 0.45, 1.74, 0.33)
  starfish(m, -1.43, 0.35, 2.01, 0.24, 0xff7a77)
  return m.finish()
}

function parasol(m, x, z, c) {
  m.post(wood, [x, 0.41, z], [x, 2.67, z], 0.065)
  for (let i = 0; i < 10; i++) {
    const pts = [0, 2.68, 0],
      indices = []
    for (let j = 0; j <= 4; j++) {
      const a = ((i + j / 4) * TAU) / 10
      pts.push(0.82 * cos(a), 2.45 + sin((j * PI) / 4) * 0.048, 0.82 * sin(a))
      pts.push(1.32 * cos(a), 2.05, 1.32 * sin(a))
      pts.push(1.34 * cos(a), 2.01 - sin((j * PI) / 4) * 0.19, 1.34 * sin(a))
      if (j > 0) {
        const k = j * 3 + 1
        indices.push(
          0,
          k,
          k - 3,
          k - 3,
          k,
          k - 2,
          k,
          k + 1,
          k - 2,
          k - 2,
          k + 1,
          k - 1,
          k + 1,
          k + 2,
          k - 1,
        )
      }
    }
    m.surface(i % 2 ? c : white, pts, indices, [x, 0, z])
  }
  m.oval(gold, [x, 2.71, z], [0.117, 0.117, 0.117])
  m.block(0x06b5bd, [x, 0.569, z + 1.21], [1.08, 0.061, 1.75], 0.024)
  for (const dz of [0.53, 0.64, 1.76, 1.87]) {
    m.block(white, [x, 0.603, z + dz], [1.077, 0.012, 0.057])
  }
  const center = [x + 1.11, 0.942, z + 1.45]
  for (let i = 0; i < 8; i++) {
    const stripe = new THREE.SphereGeometry(0.398, 4, 10, (PI * i) / 4, PI / 4)
    m.add(
      stripe,
      [red, white, 0x27cce6, white, gold, white, red, white][i],
      center,
      undefined,
      [0.46, 0.33, 0.85],
    )
  }
}

function treasure(m) {
  const x = 0.68,
    z = 0.66
  m.block(0x8d4532, [x, 1.01, z], [1.5, 0.73, 1.0], 0.09)
  m.block(0xffbf32, [x, 1.33, z], [1.56, 0.12, 1.04], 0.04)
  m.oval(0xab4931, [x, 1.38, z], [0.84, 0.365, 0.51])
  for (const dx of [-0.55, 0.55]) {
    m.block(gold, [x + dx, 1.09, z], [0.118, 0.75, 1.043])
    m.add(
      new THREE.CylinderGeometry(0.53, 0.53, 0.129, 16),
      gold,
      [x + dx, 1.38, z],
      [0.67, 1, 1],
      [0, 0, PI / 2],
    )
  }
  m.block(gold, [x, 1.239, z + 0.536], [0.356, 0.362, 0.091], 0.041)
  m.oval(navy, [x, 1.24, z + 0.597], [0.061, 0.089, 0.022])
  for (const [cx, cz, count] of [
    [-0.39, 1.31, 4],
    [0.08, 1.58, 2],
    [1.1, 1.65, 3],
  ]) {
    for (let i = 0; i < count; i++)
      m.band(i % 2 ? 0xffbf16 : 0xffdb45, [cx, 0.576 + 0.108 * i, cz], 0.22, 0.22, 0.107, 12)
  }
}

export function makeIsland(seed = 1) {
  const m = model('Island ' + seed, seed)
  const kind = Math.abs((seed | 0) - 1) % 4
  const s = m.rnd() > 0.5 ? 1 : -1
  beach(m, seed, [0.88, 0.66, 0, 0.84][kind])
  if (kind === 0) {
    palm(m, -s * 0.58, 0.64, -0.38, 1.17, -s * 0.66)
    palm(m, s * 0.75, 0.63, -0.43, 0.8, s * 0.82)
    rocks(m, -s * 1.78, 0.44, -0.2, 0.82)
    bush(m, 1.31, 0.54, 0.58, 0.62, true)
    bush(m, -0.83, 0.66, 0.76, 0.52, true)
    lifering(m, 0.56, 0.54, 1.76, 0.351, -PI / 2 - 0.16)
  } else if (kind === 1) {
    rocks(m, s * 0.62, 0.57, -0.71, 1.43)
    rocks(m, -s * 1.21, 0.47, 0.16, 0.97)
    rocks(m, s * 1.62, 0.35, 0.72, 0.69)
    bush(m, 0.46, 0.55, 1.05, 0.67, true)
    bush(m, -1.56, 0.5, -0.79, 0.65)
    // Perched gull with an orange beak.
    m.oval(white, [-0.56, 1.14, 1.1], [0.34, 0.27, 0.41])
    m.oval(white, [-0.56, 1.43, 1.27], [0.26, 0.26, 0.26])
    m.oval(gold, [-0.56, 1.4, 1.54], [0.114, 0.072, 0.18])
    for (const side of [-1, 1]) {
      m.oval(navy, [-0.56 + side * 0.14, 1.49, 1.48], [0.038, 0.05, 0.04])
      m.oval(0xbad9e2, [-0.56 + side * 0.27, 1.149, 1.01], [0.13, 0.153, 0.39], [0.21, 0, 0])
      m.post(gold, [-0.56 + side * 0.13, 0.55, 1.13], [-0.56 + side * 0.13, 0.98, 1.13], 0.047)
    }
  } else if (kind === 2) {
    parasol(m, -0.64, -0.41, s === 1 ? 0xff513e : 0xff6488)
    palm(m, 1.21, 0.47, -0.75, 0.79, 0.62)
    bush(m, 1.56, 0.47, -0.01, 0.55, true)
    rocks(m, 1.13, 0.39, -1.65, 0.65)
  } else {
    treasure(m)
    palm(m, -0.98, 0.66, -0.78, 1.01, -0.41)
    rocks(m, 1.06, 0.57, -0.84, 0.78)
    bush(m, -1.41, 0.56, 0.49, 0.72, true)
    bush(m, 0.24, 0.68, -0.66, 0.74)
  }
  rocks(m, -s * 2.33, 0.23, 0.94, 0.42)
  starfish(m, 1.59, 0.43, 1.69, 0.344)
  starfish(m, -1.31, 0.399, 1.95, 0.232, 0xff8b4a)
  return m.finish()
}

let buoy
export function makeBuoy() {
  if (!buoy) {
    const m = model('Channel marker', 1)
    m.band(navy, [0, -0.031, 0], 0.31, 0.466, 0.27, 12)
    m.band(red, [0, 0.172, 0], 0.479, 0.43, 0.169, 12)
    m.band(white, [0, 0.341, 0], 0.43, 0.312, 0.172, 12)
    m.band(red, [0, 0.49, 0], 0.317, 0.17, 0.136, 12)
    m.band(navy, [0, 0.742, 0], 0.094, 0.072, 0.49, 10)
    m.band(red, [0, 0.963, 0], 0.18, 0.176, 0.112, 12)
    m.band(0xffe959, [0, 1.115, 0], 0.128, 0.128, 0.211, 12)
    m.band(navy, [0, 1.254, 0], 0.18, 0.084, 0.091, 12)
    m.ring(navy, [0, 1.349, 0], 0.078, 0.0195, [0, 0, 0], 10)
    buoy = m.finish()
  }
  return buoy.clone()
}
