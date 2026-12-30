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
  const core = (n) => server.ssrLoadModule('/src/core/thermal/' + n + '.ts')
  const { preset } = await core('model'),
    { run } = await core('engine')
  const base = preset('Cavity'),
    hot = run(base),
    still = run({ ...base, gravity: 0 }),
    same = run({ ...base, hot: 25, cold: 25 })
  console.log(hot.data, hot.ms)
  assert.ok(hot.data.maxSpeed > 0)
  near(still.data.maxSpeed, 0)
  near(same.data.maxSpeed, 0)
  near(hot.data.balanceJ, 0)
  near(still.data.balanceJ, 0)
  near(same.data.meanC, 25)
  const k = Math.floor(base.n / 2) * base.n
  assert.ok(hot.v[k + 2] > 0 && hot.v[k + base.n - 3] < 0)
  const p = run({ ...preset('Plate'), n: 12, steps: 3000 })
  near(p.data.balanceJ, 0)
  near(p.temperature[0], 100 - 80 / 24, 0.001)
  const w = run({ ...preset('Wall'), layers: [[0.1, 1]], h1: 10, h2: 10, area: 3, hot: 30, cold: 20 })
  near(w.data.heatW, 100)
  near(w.data.closureK, 0)
  const cool = preset('Cooling'),
    a = run({ ...cool, emissivity: 0 })
  near(
    a.data.finalC,
    cool.cold +
      (cool.initial - cool.cold) *
        Math.exp((-cool.h1 * cool.area * cool.steps * cool.dt) / cool.mass / cool.cp),
  )
  near(run(cool).data.balanceJ, 0)
  near(run(preset('Exchanger')).data.balanceW, 0)
  assert.throws(() => run({ ...base, hot: 1000 }))
  assert.throws(() => run({ ...base, k: 0 }))
  const project = blank('heat')
  project.thermal.archive = JSON.stringify(hot)
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(project))).thermal, project.thermal)
  console.log('thermal PASS')
} finally {
  await server.close()
}
