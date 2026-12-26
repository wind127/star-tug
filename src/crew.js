import * as THREE from 'three'

// All dimensions are in sea-level game units. +Z is the bow, +Y is up.
const PI = Math.PI,
  TAU = 2 * PI
const sides = [-1, 1]
const ivory = 0xfff3db,
  ink = 0x251d35,
  navy = 0x173254,
  red = 0xf63232
const orange = 0xff992e,
  gold = 0xffbe30,
  white = 0xfffdf6
const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 })
const v3 = (a) => new THREE.Vector3(...a)

// Build one indexed, vertex-painted mesh per independently moving part.
function model() {
  const p = [],
    n = [],
    c = [],
    indices = []
  function part(geo, tint, pos = [0, 0, 0], size = [1, 1, 1], rot = [0, 0, 0]) {
    const offset = p.length / 3
    geo.scale(...size).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)))
    geo.translate(...pos)
    const { position, normal, color } = geo.attributes
    const rgb = new THREE.Color(tint)
    for (let i = 0; i < position.count; i++) {
      p.push(position.getX(i), position.getY(i), position.getZ(i))
      n.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      if (color) c.push(color.getX(i), color.getY(i), color.getZ(i))
      else c.push(rgb.r, rgb.g, rgb.b)
    }
    if (geo.index) for (const i of geo.index.array) indices.push(offset + i)
    else for (let i = 0; i < position.count; i++) indices.push(offset + i)
    geo.dispose()
  }
  function ball(tint, pos, size, rot, segments = 12) {
    part(
      new THREE.SphereGeometry(1, segments, Math.max(6, Math.ceil(segments * 0.63))),
      tint,
      pos,
      size,
      rot,
    )
  }
  function ring(tint, pos, radius, tube, rot = [0, 0, 0], from = 0, arc = TAU) {
    const g = new THREE.TorusGeometry(radius, tube, 8, Math.max(4, Math.ceil((30 * arc) / TAU)), arc)
    part(g.rotateZ(from), tint, pos, undefined, rot)
  }
  function stroke(tint, radius, points, samples = 10) {
    const spline = new THREE.CatmullRomCurve3(points.map(v3))
    part(new THREE.TubeGeometry(spline, samples, radius, 7), tint)
  }
  function build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    g.setIndex(indices)
    const mesh = new THREE.Mesh(g, paint)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
  return { part, ball, ring, stroke, build }
}

// Continuous grids, with welded seams on round parts.
function grid(cols, rows, point, loop = true) {
  const vs = [],
    colors = [],
    faces = [],
    stride = loop ? cols : cols + 1
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < stride; i++) {
      const [x, y, z, tint] = point(i / cols, j / rows, i, j)
      vs.push(x, y, z)
      const rgb = new THREE.Color(tint)
      colors.push(rgb.r, rgb.g, rgb.b)
      if (j === rows || (!loop && i === cols)) continue
      const a = i + j * stride,
        b = ((i + 1) % stride) + j * stride
      faces.push(a, b, a + stride, b, b + stride, a + stride)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// Each section is [height, width radius, length radius, center z, tint, center x].
function loft(rows, power = 1, taper = 0, cols = 24) {
  const shape = (x) => Math.sign(x) * Math.abs(x) ** power
  return grid(cols, rows.length - 1, (u, v, i, j) => {
    const [y, w, length, z, tint, x = 0] = rows[j]
    const f = shape(Math.cos(TAU * u))
    return [x + w * shape(Math.sin(TAU * u)) * (1 - f * taper), y, z + f * length, tint]
  })
}

function attach(parent, mesh, pos, rot = [0, 0, 0]) {
  mesh.position.set(...pos)
  mesh.rotation.set(...rot)
  parent.add(mesh)
  return mesh
}

function buildStar() {
  const star = new THREE.Group()
  const m = model(),
    outline = []
  // Smooth the points of a pentagram with generous, pillowy corners.
  const corners = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.426 : 0.867
    return new THREE.Vector2(Math.sin((i * PI) / 5), Math.cos((i * PI) / 5)).multiplyScalar(r)
  })
  for (let i = 0; i < 10; i++) {
    const b = corners[i],
      cut = i % 2 ? 0.19 : 0.39
    const a = b.clone().lerp(corners[(i + 9) % 10], cut)
    const d = b.clone().lerp(corners[(i + 1) % 10], cut)
    const curve = new THREE.QuadraticBezierCurve(a, b, d)
    outline.push(...curve.getPoints(4))
  }
  const profile = [
    [0, 0.288, 0xffeb57],
    [0.39, 0.278, 0xffe740],
    [0.69, 0.235, 0xffd71d],
    [0.85, 0.191, 0xffcc12],
    [0.96, 0.122, 0xffbd13],
    [1, 0.04, 0xffa707],
    [0.98, -0.074, 0xff9208],
    [0.9, -0.145, 0xff830c],
    [0.65, -0.208, 0xffa209],
    [0, -0.25, 0xffba11],
  ]
  const shell = grid(outline.length, profile.length - 1, (_, v, i, j) => {
    const [s, z, color] = profile[j]
    const { x, y } = outline[i]
    return [x * s, y * s, z, color]
  })
  m.part(shell)
  for (const s of sides) {
    m.ball(ink, [s * 0.194, 0.017, 0.263], [0.063, 0.098, 0.037])
    m.ball(white, [s * 0.194 - 0.013, 0.052, 0.297], [0.022, 0.027, 0.009], undefined, 8)
    m.ball(0xff7554, [s * 0.29, -0.082, 0.228], [0.085, 0.045, 0.024], [0, s * 0.32, 0], 10)
  }
  m.stroke(
    ink,
    0.023,
    [
      [-0.073, -0.043, 0.29],
      [0, -0.102, 0.287],
      [0.073, -0.043, 0.29],
    ],
    8,
  )
  m.ball(0xfff9a2, [-0.069, 0.448, 0.224], [0.042, 0.1, 0.017], [-0.34, -0.17, -0.31], 10)
  attach(star, m.build(), [0, 0.43, 0], [-0.96, 0, 0])
  return star
}

function buildHull() {
  const m = model()
  m.part(
    loft(
      [
        [-0.27, 0.15, 0.25, -0.06, navy],
        [-0.14, 0.75, 1.31, -0.05, navy],
        [0.08, 0.94, 1.58, -0.04, navy],
        [0.117, 0.957, 1.6, -0.04, navy],
        [0.124, 0.96, 1.608, -0.04, 0xe24319],
        [0.425, 1.016, 1.699, -0.04, 0xff631e],
        [0.47, 1.024, 1.705, -0.04, 0xff8128],
        [0.482, 1.026, 1.706, -0.04, ivory],
        [0.615, 1.037, 1.72, -0.04, white],
        [0.632, 1.037, 1.72, -0.04, 0xf04920],
        [0.697, 1.064, 1.737, -0.04, 0xff6928],
        [0.747, 1.047, 1.73, -0.04, 0xff8b2c],
        [0.761, 0.96, 1.63, -0.045, 0xff8121],
        [0.716, 0.92, 1.58, -0.045, red],
        [0.56, 0.904, 1.535, -0.05, 0xc73c1e],
        [0.55, 0.89, 1.52, -0.05, 0xc27b3d],
        [0.55, 0.02, 0.02, -0.05, 0xffc369],
        [0.55, 0, 0, -0.05, 0xffc369],
      ],
      0.76,
      0.105,
      44,
    ),
  )
  // Dark seams in the wooden deck.
  for (const s of sides) {
    for (let i = 1; i <= 3; i++) {
      const x = s * i * 0.209
      const l = [0, 1.48, 1.35, 1.07][i]
      m.part(new THREE.BoxGeometry(0.013, 0.012, l * 2), 0xbd743d, [x, 0.556, -0.12])
    }
    // Rubber tires hang from knotted rope on each rail.
    for (const z of [-0.81, 0.46]) {
      const x = (z < 0 ? 1.031 : 0.968) * s
      m.ring(0x17273d, [x, 0.39, z], 0.2, 0.095, [0, (s * PI) / 2, 0])
      m.ring(0x405470, [x + s * 0.086, 0.39, z], 0.204, 0.012, [0, (s * PI) / 2, 0])
      m.stroke(0xffd783, 0.033, [
        [x - s * 0.2, 0.663, z],
        [x - s * 0.08, 0.788, z],
        [x + s * 0.057, 0.733, z],
        [x + s * 0.09, 0.586, z],
        [x, 0.506, z],
      ])
    }
    // Bronze portholes, visible between bumpers.
    m.ring(gold, [1.01 * s, 0.315, -0.145], 0.105, 0.036, [0, PI / 2, 0])
    m.ball(navy, [1.013 * s, 0.315, -0.145], [0.023, 0.11, 0.11])
  }
  // Bow life preserver, with four vermilion straps.
  const flat = [PI / 2, 0, 0]
  m.ring(ivory, [0, 0.755, 1.261], 0.279, 0.094, flat)
  for (let i = 0; i < 4; i++)
    m.ring(red, [0, 0.755, 1.261], 0.279, 0.097, flat, (i * PI) / 2 - 0.316, 0.632)
  m.ball(gold, [0, 0.511, 1.667], [0.133, 0.132, 0.047])
  m.ball(navy, [0, 0.511, 1.707], [0.073, 0.073, 0.016])
  // A short, flared funnel and its brass lip.
  const pipe = [-0.508, 0.545, -1.068]
  m.part(
    loft([
      [0, 0.247, 0.247, 0, navy],
      [0.118, 0.25, 0.25, 0, navy],
      [0.193, 0.178, 0.178, 0, navy],
      [0.456, 0.183, 0.183, 0, 0x28445c],
      [0.465, 0.19, 0.19, 0, red],
      [0.598, 0.195, 0.195, 0, red],
      [0.606, 0.197, 0.197, 0, navy],
      [0.726, 0.233, 0.233, 0, navy],
      [0.735, 0.236, 0.236, 0, gold],
      [0.805, 0.242, 0.242, 0, gold],
      [0.81, 0.173, 0.173, 0, gold],
      [0.799, 0.166, 0.166, 0, ink],
      [0.682, 0.153, 0.153, 0, ink],
      [0.678, 0, 0, 0, ink],
    ]),
    undefined,
    pipe,
    undefined,
    [-0.13, 0, 0],
  )
  // Stern cleats, rear tow hook and helm.
  for (const s of sides) {
    m.part(new THREE.CylinderGeometry(0.042, 0.055, 0.13, 10), navy, [s * 0.364, 0.731, -1.58])
    m.ball(navy, [s * 0.364, 0.811, -1.58], [0.109, 0.045, 0.054])
  }
  m.ring(gold, [0, 0.534, -1.79], 0.112, 0.036, [0, PI / 2, 0])
  m.part(new THREE.CylinderGeometry(0.079, 0.128, 0.46, 12), navy, [0, 0.78, 0.78])
  m.ring(0x853921, [0, 1.056, 0.766], 0.36, 0.061, [PI * 0.36, 0, 0])
  for (let i = 0; i < 3; i++) {
    const a = (i * PI) / 3
    const q = v3([Math.cos(a), Math.sin(a), 0]).applyAxisAngle(v3([1, 0, 0]), PI * 0.36)
    m.stroke(
      0xbd6529,
      0.032,
      sides.map((s) => [s * 0.361 * q.x, 1.056 + s * 0.361 * q.y, 0.766 + s * 0.361 * q.z]),
      3,
    )
  }
  m.ball(gold, [0, 1.05, 0.76], [0.125, 0.088, 0.124])
  return m.build()
}

function buildCaptain() {
  const m = model(),
    eyes = model(),
    body = model()
  body.ball(white, [0, 1.043, -0.066], [0.565, 0.615, 0.506], undefined, 22)
  body.ball(orange, [0, 1.101, -0.245], [0.576, 0.54, 0.413])
  body.ring(red, [0, 1.32, 0.023], 0.454, 0.132, [PI / 2, 0, 0])
  for (const s of sides) {
    body.ball(orange, [s * 0.427, 1.064, 0.314], [0.163, 0.177, 0.365], [0, s * -0.194, 0])
    body.ball(white, [s * 0.344, 1.119, 0.66], [0.168, 0.159, 0.183])
    for (const f of [-1, 1]) body.ball(0xffdbb7, [s * 0.345 + f * 0.05, 1.14, 0.828], [0.012, 0.051, 0.012])
  }
  body.ball(0xca1831, [0.437, 1.32, 0.352], [0.158, 0.131, 0.151])
  body.ball(red, [0.616, 1.22, 0.244], [0.224, 0.087, 0.106], [0, 0.37, -0.47])
  body.ball(red, [0.567, 1.173, 0.4], [0.179, 0.084, 0.093], [0, -0.28, -0.8])
  // The oversized head leans back toward the overhead camera.
  m.ball(ivory, [0, 0, 0], [0.802, 0.706, 0.655], undefined, 32)
  m.ball(orange, [0, 0.068, -0.103], [0.808, 0.689, 0.638], undefined, 28)
  for (const s of sides) {
    m.part(
      loft([
        [0.292, 0.304, 0.196, 0.007, 0xf58120, s * 0.474],
        [0.521, 0.253, 0.168, 0.052, orange, s * 0.516],
        [0.826, 0.077, 0.081, 0.084, orange, s * 0.653],
        [0.849, 0.044, 0.053, 0.083, orange, s * 0.656],
        [0.859, 0, 0, 0.082, orange, s * 0.655],
      ]),
    )
    m.part(
      loft([
        [0.434, 0.145, 0.048, 0.178, 0xff8654, s * 0.548],
        [0.655, 0.067, 0.056, 0.163, 0xff9975, s * 0.607],
        [0.761, 0, 0, 0.169, 0xffa584, s * 0.637],
      ]),
    )
    // Two ginger patches leave a white blaze in the middle.
    m.ball(orange, [s * 0.34, 0.33, 0.382], [0.363, 0.252, 0.182], [-0.3, s * 0.467, s * -0.268], 24)
    m.ball(0xe6731e, [s * 0.513, 0.335, 0.449], [0.045, 0.138, 0.047], [0, 0, s * -0.92])
    m.stroke(
      0xe56b20,
      0.044,
      [
        [s * 0.531, 0.319, -0.483],
        [s * 0.451, 0.294, -0.578],
        [s * 0.35, 0.261, -0.639],
        [s * 0.265, 0.233, -0.666],
      ],
      8,
    )
    m.ball(white, [s * 0.137, -0.13, 0.564], [0.244, 0.178, 0.102], undefined, 16)
    eyes.ball(ink, [s * 0.309, 0, 0.598], [0.1, 0.145, 0.054], [0, s * 0.297, 0], 18)
    eyes.ball(white, [s * 0.308 - 0.022, 0.048, 0.649], [0.034, 0.042, 0.017])
    eyes.ball(0x9b5f3c, [s * 0.302 + 0.016, -0.079, 0.632], [0.041, 0.023, 0.013])
    m.ball(0xff9187, [s * 0.483, -0.112, 0.502], [0.114, 0.059, 0.026], [0, s * 0.624, 0])
    for (const d of sides) {
      m.stroke(
        0x653022,
        0.016,
        [
          [s * 0.53, -0.114 + d * 0.05, 0.463],
          [s * 0.701, -0.116 + d * 0.083, 0.412],
          [s * 0.888, -0.129 + d * 0.152, 0.337],
        ],
        6,
      )
    }
    m.stroke(
      ink,
      0.02,
      [
        [0, -0.11, 0.664],
        [s * 0.048, -0.158, 0.671],
        [s * 0.119, -0.147, 0.667],
        [s * 0.143, -0.109, 0.666],
      ],
      9,
    )
  }
  m.ball(0x9a3433, [0, -0.169, 0.654], [0.071, 0.083, 0.013])
  m.ball(0xff7a76, [0, -0.212, 0.665], [0.046, 0.03, 0.006])
  m.ball(0x59202a, [0, -0.068, 0.671], [0.079, 0.056, 0.046])
  m.ball(0xff8178, [0, -0.052, 0.705], [0.048, 0.021, 0.014])
  // Sailor cap with a gold anchor, a dark brim and a cord across the visor.
  const hat = model()
  hat.ball(navy, [0, 0.085, 0.24], [0.446, 0.069, 0.32])
  hat.part(
    loft([
      [0, 0.388, 0.365, 0, navy],
      [0.141, 0.421, 0.407, 0, navy],
      [0.169, 0.47, 0.454, -0.016, ivory],
      [0.25, 0.493, 0.463, -0.033, white],
      [0.321, 0.426, 0.397, -0.046, white],
      [0.362, 0.299, 0.277, -0.047, white],
      [0.391, 0, 0, -0.047, white],
    ]),
  )
  hat.ring(gold, [0, 0.116, 0], 0.415, 0.019, [PI / 2, 0, 0])
  hat.ball(navy, [0, 0.392, -0.047], [0.061, 0.033, 0.061])
  hat.ring(0xffdfb2, [0, 0.325, -0.046], 0.402, 0.009, [PI / 2, 0, 0])
  hat.ball(navy, [0, 0.222, 0.415], [0.147, 0.147, 0.049])
  hat.ring(gold, [0, 0.274, 0.467], 0.033, 0.013)
  hat.stroke(
    gold,
    0.016,
    [
      [0, 0.24, 0.468],
      [0, 0.139, 0.468],
    ],
    3,
  )
  hat.stroke(
    gold,
    0.016,
    [
      [-0.081, 0.2, 0.465],
      [0, 0.138, 0.467],
      [0.081, 0.2, 0.465],
    ],
    8,
  )
  const head = new THREE.Group()
  attach(head, m.build(), [0, 0, 0])
  attach(head, eyes.build(), [0, 0.037, 0])
  attach(head, hat.build(), [-0.026, 0.577, 0.067], [0.176, -0.088, 0.112])
  return [body.build(), head]
}

function buildBoat() {
  const boat = new THREE.Group(),
    [body, head] = buildCaptain()
  boat.add(buildHull(), body)
  attach(boat, head, [0, 1.847, -0.081], [-0.616, 0, 0])
  const tail = model()
  tail.stroke(
    orange,
    0.122,
    [
      [0, 0, 0],
      [0.355, 0.004, -0.259],
      [0.537, 0.213, -0.547],
      [0.477, 0.463, -0.744],
      [0.225, 0.514, -0.793],
    ],
    20,
  )
  tail.stroke(
    0xda641f,
    0.125,
    [
      [0.508, 0.304, -0.631],
      [0.492, 0.363, -0.679],
    ],
    3,
  )
  tail.ball(ivory, [0.194, 0.51, -0.8], [0.167, 0.123, 0.125])
  attach(boat, tail.build(), [0.146, 0.817, -0.438])
  return boat
}

function buildShark() {
  const shark = new THREE.Group(),
    m = model(),
    tail = model()
  const blue = 0x6067eb,
    deep = 0x323a97,
    light = 0x8694ff
  // Ellipsoid with a soft countershading band around its jaw.
  const skin = grid(36, 26, (u, v) => {
    const a = (v - 0.5) * PI,
      y = Math.sin(a),
      r = Math.cos(a)
    const x = Math.sin(TAU * u) * r,
      z = Math.cos(TAU * u) * r
    const height = y + 0.109 * z
    const tint = height < -0.2 ? 0xd4f6ff : height < -0.085 ? 0xacceff : height < 0.23 ? light : blue
    return [x * 0.825, y * 0.81, z * 1.107, tint]
  })
  m.part(skin)
  const surface = (x, y, depth = 0) => [
    x,
    y,
    1.107 * Math.sqrt(Math.max(0, 1 - (x / 0.825) ** 2 - (y / 0.81) ** 2)) + depth,
  ]
  const jaw = (x, upper) => (upper ? -0.025 : -0.45) + (upper ? 0.151 : 0.576) * (x / 0.621) ** 2
  // Paint the grin and teeth directly onto the curved snout.
  function patch(start, end, bottom, top, depth, tint, columns = 10) {
    const g = grid(
      columns,
      5,
      (u, v) => {
        const x = start + (end - start) * u
        const y = bottom(x, u) * (1 - v) + top(x, u) * v
        return [...surface(x, y, depth), tint]
      },
      false,
    )
    m.part(g)
  }
  patch(
    -0.621,
    0.621,
    (x) => jaw(x, false),
    (x) => jaw(x, true),
    0.016,
    0x421c42,
    32,
  )
  patch(
    -0.261,
    0.261,
    (x) => jaw(x, false) + 0.018,
    (x) => -0.273 - x * x * 1.21,
    0.026,
    0xff617d,
  )
  for (let i = 0; i < 7; i++) {
    const a = -0.595 + 0.17 * i
    const size = 1 - Math.abs(i - 3) * 0.178
    patch(
      a,
      a + 0.17,
      (x, u) => jaw(x, true) - 0.156 * size * (1 - Math.abs(2 * u - 1)),
      (x) => jaw(x, true) - 0.001,
      0.038,
      white,
      4,
    )
    patch(
      a,
      a + 0.17,
      (x) => jaw(x, false),
      (x, u) => jaw(x, false) + 0.089 * size * (1 - Math.abs(2 * u - 1)),
      0.04,
      ivory,
      4,
    )
  }
  for (const s of sides) {
    m.ball(white, surface(s * 0.457, 0.306, -0.02), [0.18, 0.19, 0.132], [0, s * 0.566, 0], 18)
    m.ball(ink, surface(s * 0.424, 0.29, 0.087), [0.101, 0.122, 0.052], [0, s * 0.523, 0], 14)
    m.ball(white, surface(s * 0.411 - 0.011, 0.332, 0.146), [0.03, 0.036, 0.018])
    m.stroke(
      ink,
      0.047,
      [
        [0.29, 0.385],
        [0.437, 0.462],
        [0.571, 0.521],
      ].map(([x, y]) => surface(s * x, y, 0.064)),
      8,
    )
    m.ball(deep, surface(s * 0.107, 0.099, 0.001), [0.024, 0.039, 0.017], [0, 0, s * -0.445])
  }
  const face = m.build()
  face.geometry.rotateX(-0.54).translate(0, 0.32, 0.331)
  const fins = model()
  fins.part(
    loft([
      [0.858, 0.183, 0.511, -0.109, deep],
      [1.1, 0.138, 0.3, -0.108, deep],
      [1.334, 0.085, 0.173, -0.22, 0x384ab2],
      [1.556, 0.041, 0.074, -0.382, light],
      [1.579, 0, 0, -0.42, light],
    ]),
  )
  for (const s of sides) {
    fins.part(
      loft([
        [0.075, 0.025, 0.043, -0.331, deep, 1.059 * s],
        [0.143, 0.097, 0.205, -0.175, deep, 0.974 * s],
        [0.237, 0.202, 0.376, 0.004, blue, 0.817 * s],
        [0.295, 0.197, 0.396, 0.084, blue, 0.729 * s],
        [0.422, 0.074, 0.176, 0.021, blue, 0.657 * s],
        [0.459, 0, 0, -0.035, blue, 0.62 * s],
      ]),
    )
    for (let j = 0; j < 3; j++) {
      fins.ball(
        deep,
        [s * (0.768 - j * 0.072), 0.579, 0.183 - j * 0.195],
        [0.025, 0.135, 0.035],
        [0, 0, s * 0.377],
      )
    }
  }
  tail.ball(blue, [0, 0, -0.212], [0.369, 0.397, 0.646], [-0.104, 0, 0], 20)
  tail.stroke(
    deep,
    0.028,
    [
      [-0.321, 0.146, -0.423],
      [-0.188, 0.294, -0.427],
      [0, 0.347, -0.46],
      [0.188, 0.294, -0.427],
      [0.321, 0.146, -0.423],
    ],
    16,
  )
  tail.part(
    loft([
      [-0.442, 0, 0, -0.985, deep],
      [-0.281, 0.067, 0.151, -0.848, blue],
      [0.04, 0.136, 0.296, -0.643, blue],
      [0.245, 0.119, 0.245, -0.743, blue],
      [0.581, 0.068, 0.135, -0.932, deep],
      [0.719, 0, 0, -1.05, deep],
    ]),
  )
  shark.add(face, fins.build())
  attach(shark, tail.build(), [0, 0.372, -0.533])
  return shark
}

let boatTemplate, starTemplate, sharkTemplate
export const makeBoat = () => (boatTemplate ??= buildBoat()).clone()
export const makeStar = () => (starTemplate ??= buildStar()).clone()
export const makeShark = () => (sharkTemplate ??= buildShark()).clone()

export function animateBoat(group, t, speed01 = 0) {
  const head = group.children[2],
    tail = group.children[3]
  head.position.y = 1.847 + Math.sin(4.6 * t) * (0.021 + speed01 * 0.019)
  head.rotation.y = 0.129 * Math.sin(1.67 * t)
  head.rotation.x = -0.616 + 0.027 * Math.sin(3.42 * t) + speed01 * 0.055
  head.rotation.z = 0.063 * Math.cos(2 * t)
  const blink = Math.abs(((t + 0.2) % 3.49) - 1.745)
  head.children[1].scale.y = THREE.MathUtils.clamp(blink * 10, 0.067, 1)
  tail.rotation.y = 0.286 * Math.sin(t * 4)
  tail.rotation.x = 0.164 * Math.sin(t * 5.67)
}

export function animateShark(group, t, speed01 = 0) {
  group.children[2].rotation.y = (0.25 + 0.273 * speed01) * Math.sin(t * 10)
}
