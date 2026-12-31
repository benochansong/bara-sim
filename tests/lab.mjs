import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
})
try {
  const core = (n) => server.ssrLoadModule('/src/core/' + n + '.ts')
  const near = (a, b, t = 1e-6) => assert.ok(Math.abs(a - b) <= t, a + ' ≠ ' + b)

  const { catalog } = await core('lab/catalog')
  const { run, csv } = await core('lab/model')
  const { schema, blank } = await core('project/model')
  const old = blank()
  delete old.lab
  assert.equal(schema.parse(old).lab.id, 31)
  for (const [i, study] of catalog.entries()) {
    assert.equal(study.id, 31 + i)
    const question = (p = {}) => run(study, p),
      out = question()
    const keys = study.fields.map((f) => f[0])
    assert.equal(new Set(keys).size, keys.length)
    assert.ok(out.columns.length >= 2 && out.metrics.length >= 3)
    assert.equal(csv(out).split('\n').length, out.rows.length + 1)
    assert.throws(() => question({ [keys[0]]: Infinity }))
    assert.throws(() => question({ [keys[0]]: study.fields[0][5] + 1 }))
    const tests = await import('./lab/' + study.id + '.mjs')
    await tests.default({ assert, near, core, question, out })
    console.log('STEP', study.id, 'PASS', ...out.metrics.map((m) => +m[1].toPrecision(6)))
  }
} finally {
  await server.close()
}
