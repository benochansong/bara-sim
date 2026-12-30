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
  const core = (n) => server.ssrLoadModule('/src/core/fem/' + n + '.ts')
  const { formulas, oscillator, cubicSpring, study, transfer, analyze } = await core('studies'),
    { preset, names } = await core('model'),
    { geometry, importMesh } = await core('geometry')
  near(formulas(preset(16)).bucklingN / 1000, 493.48, 0.001)
  const d = oscillator(preset(15))
  near(d.omega, 10)
  near(d.hz, 1.591549)
  near(cubicSpring(1, 1, 2).solution[0], 1)
  const s = study(preset(20), 'n').samples
  console.log(s)
  for (let j = 1; j < s.length; j++) {
    assert.ok(s[j].error < s[j - 1].error)
    assert.ok(s[j].energyNorm < s[j - 1].energyNorm)
  }
  assert.ok(study(preset(21), 'A', true).best > 0)
  const m = geometry(preset(10))
  near(importMesh(m, 0.001, [0, 0, 0]).nodes[1][0], 0.001 * m.nodes[1][0])
  const t = transfer({ unit: '°C', value: 70, time: 1, source: 'a' })
  near(analyze(t, 'solve', () => {}).solution.maxStress, 120e6)
  assert.throws(() => transfer({ unit: 'kg', value: 3, time: 1, source: 'a' }))
  for (let i = 0; i < names.length; i++) assert.ok(analyze(preset(i), 'solve', () => {}).calculator)
  const p = blank('FEM')
  p.fem = preset(10)
  p.fem.archive = JSON.stringify(analyze(p.fem, 'solve', () => {}))
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(p))).fem, p.fem)
  console.log('structural PASS')
} finally {
  await server.close()
}
