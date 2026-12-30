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

  const core = (name) => server.ssrLoadModule('/src/core/multiphysics/' + name + '.ts')
  const { convert, absolute, DataBus } = await core('units'),
    { Scheduler, root, balance } = await core('scheduler'),
    { graph } = await core('graph'),
    { component, link } = await core('schema'),
    { make } = await server.ssrLoadModule('/src/core/project/model.ts')
  near(convert(1, 'kWh', 'J'), 3600000)
  near(convert(1, 'MW', 'W'), 1e6)
  near(convert(60, 'RPM', 'rad/s'), 2 * Math.PI)
  near(convert(0, '°C', 'K'), 273.15)
  near(absolute(100, 101325), 101425)
  near(convert(60, 'L/min', 'm³/s'), 0.001)
  for (const [a, b] of [
    ['ΔK', 'K'],
    ['Pa(g)', 'Pa'],
    ['Nm', 'J'],
    ['V', 'W'],
  ])
    assert.throws(() => convert(1, a, b))
  const bus = new DataBus(),
    v = { source: 'a', unit: 'W', value: 1000, time: 0, domain: 'Electrical' }
  let calls = 0
  const off = bus.subscribe(() => calls++)
  bus.publish('a:w', v)
  near(bus.request('a:w', 'kW'), 1)
  off()
  assert.equal(calls, 1)
  assert.throws(() => bus.publish('a:w', { ...v, source: 'b' }))
  assert.throws(() => bus.request('unknown', 'V'))
  const order = new Scheduler()
  for (const [id, priority, after] of [
    ['a', 0, []],
    ['b', 2, []],
    ['c', 5, ['a']],
  ])
    order.register({ id, priority, after, period: 0, step: () => {} })
  assert.deepEqual(
    order.tasks.map((x) => x.id),
    ['b', 'a', 'c'],
  )
  const scheduler = new Scheduler()
  for (const period of [0.01, 0.05, 1])
    scheduler.register({ id: String(period), period, step: () => {} })
  for (let i = 0; i < 60; i++) scheduler.advance(1 / 60)
  assert.deepEqual(
    [...scheduler.stats.values()].map((x) => x.calls),
    [100, 20, 1],
  )
  near(root((x) => x * x - 4, 3, 1e-9, 64).x, 2)
  assert.throws(() => root((x) => x * x - 4, 3, 1e-9, 1))
  near(balance(100, 70, 10, 20), 0)
  const legacy = blank()
  delete legacy.system
  assert(!schema.parse(legacy).system.enabled)
  assert.throws(() => schema.parse({ ...legacy, version: 50 }))
  const simple = blank(),
    part = (role) => make(role, [0, 0, 0], { coupled: component.parse({ role }) })
  const source = part('Supply'),
    motor = part('Motor')
  simple.objects = [source, motor]
  simple.system.links = [link.parse({ from: source.id, out: 'voltage', to: motor.id, input: 'feed' })]
  assert.equal(graph(simple).issues[0].code, 'UNIT_MISMATCH')
  simple.system.links[0].out = 'electrical'
  assert.equal(graph(simple).issues.length, 0)
  console.log('Graph, units, migration and scheduler PASS')
} finally {
  await server.close()
}
