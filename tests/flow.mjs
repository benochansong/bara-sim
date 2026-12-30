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
  const { preset, names } = await core('model'),
    { run, analyze } = await core('analysis')
  for (let i = 0; i < names.length; i++) {
    const c = preset(i),
      r = run(c)
    console.log(i, r.status, r.ms, r.summary.local, r.summary.imbalance)
    assert.ok(r.field.pressure.every(Number.isFinite))
    if (i === 17) assert.ok(Math.max(...r.field.scalar) > 0)
    if (i === 10) assert.ok(r.summary.ACH > 0)
    if (i === 20) assert.ok(r.summary.bestSampleDiameter > 0)
  }
  const p = blank('flow')
  p.cfd = preset(1)
  p.cfd.archive = JSON.stringify(analyze(p.cfd, 'grid', () => {}))
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(p))).cfd, p.cfd)
  const errors = JSON.parse(p.cfd.archive).study.map((s) => s.error)
  assert.ok(errors[2] < errors[1] && errors[1] < errors[0])
  console.log('flow PASS')
} finally {
  await server.close()
}
