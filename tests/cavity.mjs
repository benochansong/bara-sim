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
  const { preset } = await core('model'),
    { flow } = await core('flow')
  let before = 1
  for (const n of [12, 24, 32]) {
    const c = { ...preset(4), nx: n, ny: n, dt: 0.03 },
      f = flow(c),
      s = f.g.s,
      k = (n / 2) * s + n / 2
    let r = f.step()
    while (r.time < 10) r = f.step()
    const u = (f.u[k + 1] + f.u[k + s + 1]) / 2,
      v = (f.v[k + s] + f.v[k + s + 1]) / 2,
      err = Math.hypot(u + 0.20581, v - 0.05454)
    console.log(n, u, v, err, r.time, r.local, r.change)
    assert.ok(err < before && r.local < 1e-5)
    before = err
  }
  assert.ok(before < 0.03)
  console.log('cavity PASS')
} finally {
  await server.close()
}
