import test from 'node:test'
import assert from 'node:assert/strict'
import { Voyage, dist, LIMIT, origin, GOAL, islands, STAR_COUNT, MAX_STARS } from '../src/game.js'

function run(g, seconds, x = 0, z = 0) {
  for (let i = 0; i < Math.ceil(seconds * 90); i++) g.tick(1 / 90, { x, z })
}
function atSea() {
  const g = new Voyage(5)
  g.stars = []
  g.boat.x = 8
  g.boat.z = 1
  g.spawn = 5
  return g
}
function chain(g, n) {
  for (let i = 0; i < n; i++) g.addStar(g.boat.x, g.boat.z)
  run(g, 0.04)
  assert.equal(g.tow.length, n)
}
function bite(g) {
  g.sharks = [{ x: g.boat.x, z: g.boat.z, a: 0, life: 2, warn: 0, stun: 0 }]
  run(g, 0.05)
}
test('start, collect, return, keep bank after departure', () => {
  const g = new Voyage(17)
  run(g, 0.73, 0, 1)
  assert.ok(g.tow.length >= 2)
  assert.equal(g.score, 0)
  run(g, 1, 0, -1)
  assert.ok(g.score >= 2)
  assert.equal(g.trips, 1)
  assert.equal(g.tow.length, 0)
  const previous = g.score
  run(g, 0.3, 1, 0)
  assert.equal(g.score, previous)
})
test('one bonus for every four, double only at final fifteen seconds', () => {
  for (const [t, expected] of [
    [74, 10],
    [75, 20],
  ]) {
    const g = atSea()
    chain(g, 8)
    g.time = t
    g.boat.x = 0
    run(g, 0.02)
    assert.equal(g.score, expected)
    assert.equal(g.trips, 1)
  }
})
test('banking during a dash keeps its 3.2s cooldown', () => {
  const g = atSea()
  chain(g, 2)
  g.boat.x = 0
  g.boost()
  run(g, 0.02)
  assert.equal(g.score, 2)
  assert.equal(g.boost(), false)
  run(g, 3.2)
  assert.equal(g.boost(), true)
})
test('shark breaks the tail but stars can be recovered', () => {
  const g = atSea()
  chain(g, 7)
  bite(g)
  assert.equal(g.tow.length, 3)
  assert.equal(g.lost, 4)
  assert.equal(g.stars.length, 4)
  bite(g)
  assert.equal(g.tow.length, 3)
})
test('shield, dash and shark collision', () => {
  const g = atSea()
  chain(g, 4)
  g.cast(3)
  bite(g)
  assert.equal(g.lost, 0)
  assert.equal(g.boost(), true)
  assert.equal(g.boost(), false)
  bite(g)
  assert.equal(g.saves, 1)
  assert.equal(g.stars.length, 3)
  assert.equal(g.sharks.length, 0)
})
test('vortex bends the route unless shielded', () => {
  const g = atSea()
  const p = { ...g.boat }
  g.eddies = [{ x: 6, z: 0, life: 4, age: 1 }]
  g.cast(3)
  run(g, 0.4)
  assert.equal(dist(g.boat, p), 0)
  g.shield = 0
  run(g, 0.4)
  assert.ok(dist(g.boat, p) > 1)
})
test('audience payloads and bounded game entities', () => {
  const events = [],
    g = new Voyage(9, (e) => events.push(e))
  assert.equal(g.cast(9), false)
  g.cast(1, '观众')
  assert.equal(g.stars.length, STAR_COUNT + 7)
  assert.equal(events[0].extra, '观众')
  for (let i = 0; i < 100; i++) g.cast((i % 4) + 1)
  assert.equal(g.sharks.length, 5)
  assert.equal(g.eddies.length, 3)
  assert.ok(g.shield <= 12 && g.stars.length <= MAX_STARS)
})
test('complete 90 seconds under constant audience input and reject postgame commands', () => {
  const events = [],
    g = new Voyage(9, (e) => events.push(e))
  for (let i = 0; i < 8200; i++) {
    if (i % 81 === 0) g.cast((i % 4) + 1)
    if (i % 480 === 0) g.boost()
    g.tick(1 / 90, { x: Math.sin(i / 251), z: Math.cos(i / 141) })
    assert.ok(dist(g.boat, origin) <= LIMIT + 0.01)
    for (const [x, z, r] of islands) assert.ok(dist(g.boat, { x, z }) >= r + 1.14)
    assert.ok(
      Number.isFinite(g.boat.a) &&
        g.sharks.length <= 5 &&
        g.eddies.length <= 3 &&
        g.stars.length <= MAX_STARS,
    )
  }
  assert.equal(g.left, 0)
  assert.equal(g.done, true)
  assert.equal(events.filter((e) => e.type === 'end').length, 1)
  assert.equal(g.cast(1), false)
  assert.equal(g.boost(), false)
  assert.equal(new Voyage(9).score, 0)
})
test('a voyage can reach all four ranks, unbanked stars never count', () => {
  const g = atSea()
  for (const [score, rank, target] of [
    [0, 0, GOAL],
    [30, 1, 60],
    [60, 2, 100],
    [100, 3, 150],
    [150, 4, 150],
  ]) {
    g.score = score
    assert.equal(g.rank, rank)
    assert.equal(g.target, target)
  }
  g.score = 27
  g.time = 89.91
  chain(g, 5)
  run(g, 1)
  assert.equal(g.score, 27)
  assert.equal(g.done, true)
})
