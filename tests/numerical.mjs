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
  const core = (n) => server.ssrLoadModule('/src/core/numerical/' + n + '.ts')
  const { book, presets } = await core('catalog'),
    { solve } = await core('api')
  let n = 0
  for (const [i, p] of presets.entries())
    for (const m of p.methods) {
      const job = book(i, m),
        r = solve(job)
      if (i === 4 && m === 'Fixed') {
        assert.notEqual(r.status, 'CONVERGED')
        continue
      }
      if (!['COMPLETED', 'CONVERGED', 'SAMPLED'].includes(r.status))
        console.log(i, m, r.status, r.summary.slice(0, 60))
      else n++
    }
  console.log(n, 'cases')
  assert.equal(n, presets.flatMap((p) => p.methods).length - 1)
  const job = book(26)
  near(JSON.parse(solve(job).solution)[1], 3)
  const p = blank('test')
  p.numerical = { ...job, results: [solve(job)] }
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(p))).numerical, p.numerical)
  console.log('numerical PASS')
} finally {
  await server.close()
}
