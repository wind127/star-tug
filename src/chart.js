import { LIMIT, TAU, islands, routes } from './game.js'

// North stays up. Use the same X/Z coordinates as the sea, including the boat's turn.
export function drawChart(canvas, g) {
  const c = canvas.getContext('2d')
  const half = canvas.width / 2
  const scale = half / (LIMIT + 6)
  c.setTransform(scale, 0, 0, scale, half, half)
  c.clearRect(-50, -50, 100, 100)
  function dot(x, z, radius, fill, stroke, width) {
    c.beginPath()
    c.arc(x, z, radius, 0, TAU)
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    if (stroke) {
      c.lineWidth = width
      c.strokeStyle = stroke
      c.stroke()
    }
  }
  dot(0, 0, LIMIT, '#10688a', '#81e5ed', 1)
  dot(0, 0, LIMIT / 2, '#13879a', '#ffffff40', 0.8)
  for (const [x, z, r] of islands) dot(x, z, r, '#97d85b', '#ffe5a0', 1.1)
  for (const [i, path] of routes.entries()) {
    if (g.cleared.has(i)) continue
    if (g.race && g.race.route !== i) continue
    const next = g.race?.next ?? 0
    const target = path[next]
    if (g.race) {
      c.beginPath()
      c.moveTo(g.boat.x, g.boat.z)
      for (const p of path.slice(next)) c.lineTo(p.x, p.z)
      c.setLineDash([2, 2])
      c.strokeStyle = '#ffdaed'
      c.lineWidth = 1.4
      c.stroke()
      c.setLineDash([])
      const end = path.at(-1)
      dot(end.x, end.z, 2.4, '#ffda3e', '#fff', 1)
    }
    dot(target.x, target.z, 3.6, '#ff4d88', '#fff', 1.3)
    dot(target.x, target.z, 1.5, '#723059')
  }
  for (const s of g.sharks) dot(s.x, s.z, 2.2, '#ff4934', '#fff', 0.9)
  dot(0, 0, 3.5, '#ffd231', '#fffbe0', 1.5)
  c.translate(g.boat.x, g.boat.z)
  c.rotate(-g.boat.a)
  c.beginPath()
  c.moveTo(0, 5.7)
  c.lineTo(-4.2, -3.9)
  c.lineTo(0, -2.5)
  c.lineTo(4.2, -3.9)
  c.closePath()
  c.fillStyle = '#fff'
  c.lineJoin = 'round'
  c.lineWidth = 1.7
  c.strokeStyle = '#0b3657'
  c.stroke()
  c.fill()
}
