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
  const { grid, validateMesh, field, bar, volumes, boundaries } = await core('mesh')
  const g = grid(2, 3, 4)
  validateMesh(g.nodes, g.elements)
  near(g.measure, 1 / 24)
  assert.throws(() => validateMesh([[1], [1]], [[0, 1]]))
  assert.throws(() => grid(500, 500, 500))
  const b = { side: 'x', unit: 'K', kind: 'Dirichlet', value: (t) => t }
  assert.throws(() => boundaries([b, b], 'K', 1))
  assert.throws(() => boundaries([b], 'm', 1))
  const f = bar(2, 10, 2, 4, 3)
  assert.deepEqual(f.local, [
    [10, -10],
    [-10, 10],
  ])
  near(f.solution[2], 0.6)
  assert.ok(f.stiffness.some(([i, j, v]) => i === 1 && j === 1 && v === 20))
  const v = volumes(20, 1, 1, 1, 0)
  v.solution.forEach((x, i) => near(x, 1 - v.cells[i].center))
  v.faces.forEach((f) => near(f.flux, 1))
  let last = 1
  for (const n of [10, 20, 40, 80]) {
    const u = field('Heat', n, (n * n) / 2, 0.2 / n ** 2, 1, 1, 0, 0, (x) => Math.sin(Math.PI * x))
    const e = Math.abs(u.solution[n / 2] - Math.exp(-(Math.PI ** 2) * 0.1))
    console.log(n, e)
    assert.ok(e < last * 0.27)
    last = e
  }
  assert.ok(last < 1e-5)
  assert.throws(() => field('Heat 2D', 10, 1, 0.1, 1, 1, 0, 0, () => 0))
  for (const m of ['Heat 2D', 'Laplace', 'Poisson', 'Wave', 'Advection'])
    assert.ok(field(m, 10, 1000, 0.001, 1, 1, 0, 1, () => 0).solution.every(Number.isFinite))
  console.log('mesh PASS')
} finally {
  await server.close()
}
