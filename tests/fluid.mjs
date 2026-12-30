import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
})
try {
  const load = (name) => server.ssrLoadModule('/src/modules/fluid/' + name + '.ts')
  const { example } = await load('examples'),
    { solve, network, conditions } = await load('network')
  for (let i = 0; i < 16; i++) {
    const { objects, fluid } = example(i)
    try {
      const graph = network(objects),
        r = solve(graph, fluid, conditions())
      console.log(
        i,
        r.iteration,
        +r.error.toPrecision(3),
        [...r.readings.values()].map((x) => +x.rate.toFixed(3)),
      )
    } catch (e) {
      console.log(i, e.message)
      process.exitCode = 1
    }
  }
  const { area, force, hydro, friction, pipeFlow } = await load('calculations')
  const { schema, blank } = await server.ssrLoadModule('/src/core/project/model.ts')
  const near = (a, b, tol = 1e-7) => assert(Math.abs(a - b) <= tol, a + ' ≠ ' + b)
  near(area(0.1) * 2, 0.015708)
  near(hydro(1000, 10), 98100)
  near(force(1e6, 0.01), 10000)
  near(friction(1000, 0), 0.064)
  near(pipeFlow(area(0.1) * 2, 0.1, 10, 0.045, 0, 1000, 0.001).re, 200000)
  assert.throws(() => area(-1))
  assert.throws(() => pipeFlow(1, 1, 1, 1, 0, 1, 0))
  const test = (i, custom = () => {}) => {
    const p = example(i)
    custom(p)
    return solve(network(p.objects), p.fluid, conditions())
  }
  const split = test(4)
  near(
    [...split.net.values()].reduce((a, b) => a + b, 0),
    0,
  )
  near([...split.net.values()][1], 0)
  const rate = (r) => [...r.readings.values()][0].rate
  assert(rate(test(1)) > rate(test(1, (p) => (p.selected.equipment.rpm = 900))))
  near(rate(test(2, (p) => (p.selected.line.opening = 0))), 0)
  assert(rate(test(2, (p) => (p.selected.line.opening = 90))) > rate(test(2)))
  assert(rate(test(7, (p) => (p.objects[1].line.pressure = 200))) < 0)
  assert.throws(() => test(7, (p) => (p.selected.line.to = '')))
  assert.throws(() => test(7, (p) => (p.fluid.medium = 'Steam')))
  assert.throws(() => test(7, (p) => (p.selected.line.diameter = 0.05)))
  const bad = example(4)
  assert.throws(() => solve(network(bad.objects), bad.fluid, conditions(), [], 0))
  const old = blank()
  delete old.fluid
  assert.equal(schema.parse(old).fluid.version, 1)
  const t0 = performance.now()
  const { FluidEngine } = await load('engine')
  for (let i = 0; i < 16; i++) {
    const p = example(i),
      engine = new FluidEngine()
    assert.equal(
      schema.parse(JSON.parse(JSON.stringify({ ...blank(), ...p }))).objects.length,
      p.objects.length,
    )
    for (let j = 0; j < 600; j++) engine.step(p, 1 / 60, {})
    console.log(
      i,
      engine.error || engine.sample(p.selected.id)['Flow L/s'],
      engine.sample(p.selected.id)['Stroke m'],
    )
    if (engine.error) process.exitCode = 1
    if (i === 3) near(engine.sample(p.selected.id)['Tank L'], 650)
    if (i === 5 || i === 6) assert(engine.sample(p.selected.id)['Stroke m'] > 0)
    if (i === 1) assert(engine.curve(p.selected).some((x) => x.System > 0))
    assert(Object.keys(engine.sample(p.selected.id)).some((k) => k.startsWith('S ')))
  }
  console.log('9600 updates ms', performance.now() - t0)
} finally {
  await server.close()
}
