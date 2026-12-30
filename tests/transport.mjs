import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
})
try {
  const load = (name) => server.ssrLoadModule('/src/modules/' + name + '.ts')
  const { schema, blank } = await server.ssrLoadModule('/src/core/project/model.ts')
  const near = (a, b, t = 1e-6) => assert(Math.abs(a - b) <= t, a + ' ≠ ' + b)

  const { example, car, road, node } = await load('transportation/design'),
    { TransportEngine, emptyRate } = await load('transportation/engine'),
    { Network, signal } = await load('transportation/network'),
    { mps, kinetic, force, stopping, range, minutes, business, angles } =
      await load('transportation/dynamics')
  near(mps(72), 20)
  near(kinetic(1000, 20), 200000)
  near(force(1500, 2), 3000)
  near(stopping(20, 5, 1).brake, 40)
  near(range(60, 150), 400)
  near(minutes(30, 60), 30)
  const b = business(blank().mobility.business)
  near(b.Trips, 200)
  near(b['Revenue / day'], 1000000)
  near(emptyRate(250, 1000), 25)
  const a = node('Four-Way Intersection', [0, 0, 0]),
    c = node('Hospital', [50, 0, 0]),
    k = road(a, c, 'One-Way Road')
  const g = new Network([a, c, k])
  assert(!g.route(c.id, a.id))
  assert(!g.route(a.id, 'missing'))
  near(g.length(a.id, c.id, 'Distance'), 50)
  for (let j = 0; j < 500; j++)
    assert(
      !(signal(a.transit.node, j / 10, 0) === 'Green' && signal(a.transit.node, j / 10, 1) === 'Green'),
    )
  const base = car('Sedan').transit.car
  near(angles(base, 45).radius, base.base / Math.tan((base.limit * Math.PI) / 180))
  const start = performance.now()
  for (let i = 0; i < 17; i++) {
    const p = schema.parse(JSON.parse(JSON.stringify(example(i)))),
      e = new TransportEngine()
    let boarded = false
    for (let j = 0; j < 1800; j++) {
      e.step(p, 1 / 60)
      if (i === 9)
        for (const x of e.states.values()) {
          const active = e.jobs.filter(
            (j) => j.car === x.o.id && ['Assigned', 'Onboard'].includes(j.status),
          )
          assert(active.length <= 1)
          assert.equal(active.filter((j) => j.status === 'Onboard').length, x.aboard.length)
          if (x.aboard.length) boarded = true
        }
      if (i === 10) assert([...e.states.values()].filter((x) => x.phase === 'Charging').length <= 1)
    }
    const s = [...e.states.values()]
    for (const x of s) {
      assert(!x.fault)
      assert(x.d.energy >= 0 && x.d.energy <= x.c.capacity * x.c.health)
      if (i !== 10) assert(x.d.travel > 0)
      if (i === 2) assert(x.d.recovered > 0)
      if (i >= 3 && i <= 6) assert.equal(x.phase, 'Arrived')
      if (i === 7) assert(x.d.travel < 31 && Math.abs(x.d.v) < 0.1)
      if (i === 8) assert.equal(x.phase, 'Parked')
      if (i === 10) assert.equal(x.phase, 'Charged')
    }
    if (i === 9) assert(boarded && s.every((x) => x.aboard.length === 0))
    const done = e.jobs.filter((j) => j.status === 'Done')
    if (i >= 9 && i !== 10) assert(done.length > 0)
    assert.equal(new Set(e.jobs.map((j) => j.id)).size, e.jobs.length)
    near(
      e.sample('')['Revenue ≈'],
      done.reduce((n, j) => n + j.fare, 0),
    )
    console.log(
      i,
      s.map((x) => x.fault || x.phase + ' ' + x.d.travel.toFixed(0)),
      e.jobs.map((j) => j.status),
      Math.round(e.grid),
    )
  }
  console.log('Transportation 17 × 1800 steps ms', Math.round(performance.now() - start))
} finally {
  await server.close()
}
