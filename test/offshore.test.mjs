import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Voyage,
  dist,
  origin,
  LIMIT,
  routes,
  RING_RADIUS,
  RACE_TIME,
  RACE_REWARD,
  MAGNET_RADIUS,
  MAGNET_TIME,
} from '../src/game.js'

const dt = 1 / 90
function emptySea() {
  const g = new Voyage(17)
  g.stars = []
  g.spawn = Infinity
  return g
}
function visit(g, point) {
  Object.assign(g.boat, point, { vx: 0, vz: 0 })
  g.tick(dt)
}
function wait(g, seconds) {
  for (let i = 0; i < Math.ceil(seconds / dt); i++) g.tick(dt)
}

test('the expanded sea has stars and four navigable routes beyond the old boundary', () => {
  const g = new Voyage(17)
  assert.equal(LIMIT, 44)
  assert.ok(g.stars.some((s) => dist(s, origin) > 24))
  assert.ok(g.stars.every((s) => dist(s, origin) < LIMIT))
  assert.equal(routes.length, 4)
  for (const [index, route] of routes.entries()) {
    const voyage = emptySea()
    assert.equal(route.length, 3)
    assert.ok(dist(route.at(-1), origin) > 24)
    visit(voyage, route[0])
    for (const ring of route.slice(1)) {
      while (dist(voyage.boat, ring) > RING_RADIUS && voyage.time < RACE_TIME)
        voyage.tick(dt, { x: ring.x - voyage.boat.x, z: ring.z - voyage.boat.z })
    }
    assert.ok(voyage.cleared.has(index), 'route ' + index)
  }
})

test('rings must be taken in order within one countdown and a failed route can be retried', () => {
  const g = emptySea()
  const [start, middle, finish] = routes[0]
  visit(g, start)
  visit(g, finish)
  assert.equal(g.race.next, 1)
  wait(g, RACE_TIME / 2)
  visit(g, middle)
  assert.equal(g.race.next, 2)
  wait(g, RACE_TIME / 2)
  visit(g, finish)
  assert.equal(g.race, null)
  assert.equal(g.tow.length, 0)
  assert.equal(g.magnet, 0)
  assert.equal(g.cleared.size, 0)
  visit(g, start)
  assert.equal(g.race.next, 1)
})

test('waiting in a start ring cannot farm dash resets, docking abandons an unfinished route', () => {
  const g = emptySea()
  const [start] = routes[0]
  visit(g, start)
  wait(g, RACE_TIME + 0.2)
  assert.equal(g.race, null)
  visit(g, origin)
  visit(g, start)
  assert.equal(g.race.route, 0)
  visit(g, origin)
  assert.equal(g.race, null)
  assert.equal(g.cleared.size, 0)
  visit(g, routes[1][0])
  assert.equal(g.race.route, 1)
})

test('the boat and its chain stop at the new buoy line, even at dash speed', () => {
  const g = emptySea()
  visit(g, { x: LIMIT - 4, z: 0, a: Math.PI / 2 })
  g.addStar(g.boat.x, g.boat.z)
  g.boost()
  wait(g, 0.5)
  assert.ok(Math.abs(dist(g.boat, origin) - LIMIT) < 0.001)
  assert.equal(g.tow.length, 1)
  assert.ok(dist(g.tow[0], origin) <= LIMIT + 0.5)
  for (let i = 0; i < 90; i++) g.tick(dt, { x: -1, z: 0 })
  assert.ok(dist(g.boat, origin) < LIMIT - 4)
})

test('every ring refreshes dash, each route awards cargo once and only docking scores', () => {
  const g = emptySea()
  for (const ring of routes[0]) {
    g.cool = 2
    visit(g, ring)
    assert.equal(g.cool, 0)
  }
  assert.equal(g.race, null)
  assert.equal(g.tow.length, RACE_REWARD)
  assert.equal(g.bestTow, RACE_REWARD)
  assert.ok(Math.abs(g.magnet - MAGNET_TIME) <= dt)
  visit(g, routes[0][0])
  assert.equal(g.race, null)
  assert.equal(g.score, 0)
  visit(g, origin)
  assert.equal(g.score, RACE_REWARD + Math.floor(RACE_REWARD / 4))
  assert.equal(g.tow.length, 0)
})

test('magnet pulls distant stars toward the boat only within range and while active', () => {
  const g = emptySea()
  visit(g, { x: MAGNET_RADIUS, z: 0 })
  const inside = g.addStar(g.boat.x + MAGNET_RADIUS - 0.2, g.boat.z)
  const outside = g.addStar(g.boat.x + MAGNET_RADIUS + 0.2, g.boat.z)
  g.magnet = MAGNET_TIME
  const before = inside.x
  g.tick(dt)
  assert.ok(inside.x < before)
  assert.equal(g.tow.length, 0)
  wait(g, MAGNET_TIME)
  assert.equal(g.magnet, 0)
  assert.deepEqual(g.tow, [inside])
  outside.x = before
  wait(g, 0.5)
  assert.equal(outside.x, before)
})

test('only a dash through the vortex breaks it and releases five stars', () => {
  const g = emptySea()
  visit(g, routes[0][0])
  g.eddies.push({ x: g.boat.x, z: g.boat.z, life: 7, age: 1 })
  g.tick(dt)
  assert.equal(g.eddies.length, 1)
  g.boost()
  wait(g, 0.1)
  assert.equal(g.eddies.length, 0)
  assert.equal(g.stars.length, 5)
  assert.equal(g.score, 0)
})
