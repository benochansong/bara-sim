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
  const { scenario, lab } = await core('scenarios'),
    { Kernel } = await core('coupling'),
    { Session } = await core('session')
  const constructors = await Promise.all(
    [
      'mechanical/Motion Motion',
      'industrial/Factory Factory',
      'robotics/engine RobotEngine',
      'electrical/automation Automation',
      'safety/engine SafetyEngine',
      'building/engine BuildingEngine',
      'fluid/engine FluidEngine',
      'transportation/engine TransportEngine',
      'aviation/engine AviationEngine',
      'energy/engine EnergyEngine',
    ].map(async (entry) => {
      const [path, n] = entry.split(' ')
      return (await load(path))[n]
    }),
  )
  function run(p, n) {
    const [motion, factory, robot, electrical, safety, building, fluid, transport, aviation, energy] =
      constructors.map((C) => new C())
    const rt = {
      project: p,
      motion,
      factory,
      robot,
      electrical,
      safety,
      building,
      fluid,
      transport,
      aviation,
      energy,
      nodes: new Map(),
    }
    const u = (rt.unified = new Session(p, rt))
    for (let j = 0; j < n; j++) {
      if (!u.advance(1 / 60)) throw Error(u.failed)
    }
    u.sample()
    return rt
  }
  for (const i of [0, 1, 2, 3, 4, 5, 6, 12, 13]) {
    const p = schema.parse(lab(i)),
      k = new Kernel(p)
    for (let j = 0; j < 100; j++) k.step(0.02)
    near(k.metrics['Balance J'], 0, 1e-5)
    near(k.metrics['Balance kg'], 0)
    console.log(i, k.metrics['Input W'], k.metrics['Output W'], k.metrics['Cooling W'])
  }
  for (let i = 0; i < 5; i++) {
    const p = schema.parse(JSON.parse(JSON.stringify(scenario(i)))),
      start = performance.now(),
      rt = run(p, i >= 3 ? 4800 : 1500),
      u = rt.unified
    if (i === 0 || i === 4) {
      assert(rt.factory.output > 0)
      assert([...rt.robot.states.values()].some((s) => s.done))
      assert(rt.electrical.plc.scans > 0)
    }
    if (i === 1 || i === 4) {
      assert(u.pumpKW > 0 && rt.building.summary.PUE > 1)
      assert(u.metrics['Cooling W'] > 0)
    }
    if (i >= 2) {
      assert(rt.transport.jobs.some((x) => x.status === 'Done'))
      if (i !== 3) assert([...rt.transport.states.values()].some((s) => s.charged > 0))
    }
    if (i >= 3) assert([...rt.aviation.states.values()].some((s) => s.done && s.grid > 0))
    near(rt.energy.summary['Residual kW'], 0)
    console.log(
      i,
      Math.round(performance.now() - start),
      rt.factory.output,
      rt.building.summary.PUE,
      [...rt.robot.states.values()].map((x) => [x.started, x.done, x.fault]),
      rt.transport.jobs.map((x) => x.status),
      [...rt.transport.states.values()].map((x) => [x.phase, x.charged, x.fault]),
      [...rt.aviation.states.values()].map((x) => [x.phase, x.done, x.fault]),
      u.pumpKW,
      u.warning,
    )
  }

  const bench = new Kernel(lab(6))
  for (let j = 0; j < 1000; j++) bench.step(0.01)
  const start = performance.now()
  for (let j = 0; j < 10000; j++) bench.step(0.01)
  console.log('PID 10k', performance.now() - start)
  const motor = new Kernel(lab(0))
  motor.step(0.02)
  near(motor.metrics['Output W'], 9000)
  near(motor.metrics['Loss W'], 1000)
  const pump = new Kernel(lab(1))
  pump.step(0.02)
  near(pump.metrics['Output W'], 7200)
  near(pump.metrics['Output W'] / pump.metrics['Input W'], 0.72)
  const { heat, ohmic, expansion } = await core('coupling')
  near(heat(2, 4180, 5), 41800)
  near(ohmic(10, 2), 200)
  near(expansion(12e-6, 10, 50), 0.006)
  const q = lab(1)
  q.objects[0].coupled.currentA = 10
  const small = new Kernel(q)
  small.step(0.02)
  assert(small.metrics['Cooling W'] < pump.metrics['Cooling W'])
  q.system.iterations = 1
  assert.throws(() => new Kernel(q).step(0.02), /CONVERGENCE/)
  const closed = lab(6)
  closed.objects[1].coupled.noise = 0.1
  const u = run(closed, 100).unified
  u.checkpoint('test')
  u.recording = true
  for (let i = 0; i < 100; i++) u.advance(1 / 60)
  const expected = u.kernel.snapshot()
  assert(u.frames.length)
  u.restore(1)
  for (let i = 0; i < 100; i++) u.advance(1 / 60)
  assert.deepEqual(u.kernel.snapshot(), expected)
  closed.system.links.at(-1).delayed = false
  assert.throws(() => new Kernel(closed), /CYCLE/)
  const { study } = await core('study'),
    sweep = lab(1)
  for (const distribution of ['Grid', 'Normal', 'Uniform', 'Triangular', 'Custom']) {
    const cfg = {
      distribution,
      id: sweep.objects[0].id,
      variable: 'currentA',
      low: 5,
      high: 30,
      count: 5,
      duration: 0.2,
      seed: 55,
      metric: 'Output W',
      maxW: 10000,
      maxC: 100,
      maxPa: 1e8,
      timeout: 1000,
      custom: '5,10,15,20,25',
    }
    const a = study(sweep, cfg)
    assert.deepEqual(a.results, study(sweep, cfg).results)
    assert(a.stats.feasible > 0)
  }
  const trip = scenario(0)
  trip.grid.policy = 'Islanded'
  trip.grid.weather.dni = 0
  trip.objects.find((o) => o.power?.role === 'Battery').power.soc = 0
  assert(run(trip, 10).unified.tripped)
  console.log('STEP 14 integration PASS')
} finally {
  await server.close()
}
