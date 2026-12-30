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
  const { preset, profile } = await core('model'),
    { flow } = await core('flow')
  for (let i = 0; i < 22; i++) {
    if (profile(i)) continue
    const c = preset(i),
      start = performance.now()
    try {
      const { g, u, v, step } = flow(c)
      let r
      for (let j = 0; j < c.steps; j++) r = step()
      const k = (c.ny / 2) * g.s + c.nx / 2
      console.log(
        i,
        Math.round(performance.now() - start),
        r.time,
        r.local,
        r.change,
        (u[k + 1] + u[k + g.s + 1]) / 2,
        (v[k + g.s] + v[k + g.s + 1]) / 2,
      )
      assert.ok(r.local < 1e-5)
    } catch (e) {
      console.log(i, e.message)
      process.exitCode = 1
    }
  }
  console.log('mac PASS')
} finally {
  await server.close()
}
