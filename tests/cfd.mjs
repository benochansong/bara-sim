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
  const core = (n) => server.ssrLoadModule('/src/core/cfd/' + n + '.ts')
  const { preset, domain } = await core('model'),
    { calculator, developed, pipeReference } = await core('profiles'),
    { flow, cfl } = await core('flow'),
    { mapWall } = await core('mapping'),
    { trace, integrateFaces, output } = await core('post')
  const calc = (rho, v, d, mu) => calculator(rho, v, d, mu, 0.02, 100, 2, 340, 1, 1, 1)
  near(calc(1000, 2, 0.01, 0.001).Q, 0.04)
  near(calc(1000, 2, 0.01, 0.001).Q / 0.01, 4)
  near(calc(1000, 0.1, 0.01, 0.001).Re, 1000)
  near(calc(1.225, 20, 1, 1).dynamic, 245)
  near(calc(1000, 2, 1, 1).hydro, 19620)
  near(developed(preset(0)).average, 0.5)
  near(developed(preset(0)).error, 0)
  let last = 1
  for (const ny of [8, 16, 32, 64]) {
    const p = developed({ ...preset(1), ny })
    console.log(ny, p.error, p.average, p.maximum)
    assert.ok(p.error < 0.27 * last)
    last = p.error
    near(p.maximum, 1.25, 1e-6)
  }
  near(developed({ ...preset(1), ny: 128 }).average, 5 / 6, 0.0002)
  const pipe = pipeReference(0.005, 1, 100, 0.001, 1000)
  near(pipe.Q, 0.0000245437, 1e-10)
  near(pipe.avg, 0.3125)
  near(pipe.peak, 0.625)
  near(pipe.Re, 3125)
  const low = developed({ ...preset(2), ny: 64 })
  near(low.average, 0.0625, 0.0001)
  near(low.maximum, 0.125, 0.0001)
  near(low.Re, 625, 0.2)
  near(low.network, 20, 0.01)
  near(cfl(2, 0.01, 0.002), 0.4)
  const { volumes } = await server.ssrLoadModule('/src/core/numerical/mesh.ts')
  volumes(16, 1, 0.1, 0, 1).solution.forEach((x, i) => near(x, (i + 0.5) / 16))
  for (const sign of [-1, 1]) {
    const r = mapWall([1000, 1000, 1000], 1, 0.5, 7, sign)
    near(r.force, sign * 500)
    near(r.moment, sign * 250)
    near(r.momentError, 0)
    near(r.forceError, 0)
  }
  const { solve } = await server.ssrLoadModule('/src/core/fem/engine.ts')
  near(solve(mapWall([1, 2, 3], 1, 1).fem).reactions[1], -2)
  const c = preset(5),
    f = flow(c)
  let step
  for (let i = 0; i < 200; i++) step = f.step()
  const r = integrateFaces(f, c),
    { data } = output(f, c)
  console.log(r)
  assert.ok(r.Cd > 0)
  near(r.CL, 0, 1e-4)
  near(step.imbalance, 0, 1e-5)
  assert.ok(Math.min(...data.u) < 0)
  assert.ok(trace(data, c.nx, c.ny, 1, 4, f.g.dx, f.g.dy, 0.01, 60).length > 20)
  for (const o of [
    { rho: -1 },
    { mu: -1 },
    { L: 0 },
    { nx: 1e6 },
    { ny: 0 },
    { speed: 0 },
    { massFlow: 1 },
    { dt: -1 },
    { initial: Infinity },
    { reference: NaN },
    { reference: undefined },
    { dt: 10, adaptive: false },
    { max: 1 },
  ])
    assert.throws(() => flow({ ...c, ...o }).step())
  assert.throws(() => domain({ ...c, diameter: 100 }))
  const drag = [0.004, 0.002, 0.001].map((dt) => {
    const run = flow({ ...c, dt, adaptive: false })
    for (let j = 0; j < Math.round(0.4 / dt); j++) run.step()
    return integrateFaces(run, c).Cd
  })
  console.log('Cd at t=.4', drag)
  assert.ok(Math.abs(drag[2] - drag[1]) < Math.abs(drag[1] - drag[0]))
  console.log('cfd PASS')
} finally {
  await server.close()
}
