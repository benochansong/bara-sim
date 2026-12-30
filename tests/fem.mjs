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
  const { preset } = await core('model'),
    { geometry } = await core('geometry'),
    { solve } = await core('engine'),
    { mises, shape } = await core('elements')
  const run = (i) => solve(preset(i))
  let r = run(0)
  near(r.maxStress, 1e7)
  near(r.elements[0].strain[0], 0.00005, 1e-12)
  near(r.u[1], 0.0001, 1e-12)
  r = run(4)
  near(r.maxDisplacement * 1000, 5 / 3)
  near(r.reactions[1], 1000)
  near(r.reactions[2], 2000)
  r = run(5)
  near(r.maxDisplacement * 1000, 5 / 3)
  near(r.reactions[1], 1000)
  near(r.reactions.at(-2), 1000)
  near(Math.max(...r.elements.map((e) => Math.abs(e.moment))), 2000)
  near(mises([100, 0, 0, 0, 0, 0]), 100)
  near(mises([0, 0, 0, 100, 0, 0]), Math.sqrt(3) * 100)
  near(run(12).u[1], 0.0012)
  near(run(12).maxStress, 0)
  near(run(13).maxStress, 120e6)
  near(run(13).u[1], 0)
  near(
    shape([0.2, 0.1, 0.3]).reduce((s, v) => s + v),
    1,
  )
  for (const i of [22, 10]) {
    const c = preset(i),
      m = geometry(c),
      d = i === 10 ? 3 : 2
    for (const eps of [0, 0.001]) {
      m.locks = m.nodes.flatMap((p, j) => p.slice(0, d).map((x, k) => [j, k, eps * x + 0.001]))
      const a = solve(c, m)
      for (const e of a.elements) {
        near(e.strain[0], eps, 1e-12)
        near(e.stress[0] / 1e6, (c.E * eps) / (1 - (d === 3 ? 2 : 1) * c.nu) / 1e6)
      }
      if (!eps) {
        near(a.energy, 0)
        near(a.maxStress / 1e6, 0)
      }
    }
  }
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 17, 18, 19, 20, 21, 22, 23, 24, 25]) {
    const a = run(i)
    console.log(i, a.maxDisplacement, a.maxStress, a.ms)
    for (const v of [...a.force, ...a.moment]) near(v, 0, 1e-4)
    if (a.energyError !== null) near(a.energyError, 0)
  }
  assert.ok(run(14).modes[0].hz > 0)
  for (const bad of [
    { E: 0 },
    { A: 0 },
    { rho: -1 },
    { nu: 0.5 },
    { support: 'Free' },
    { extraLocks: [[0, 0, 1]] },
    { n: 1e7 },
    { method: 'CG', max: 1, n: 5 },
  ])
    assert.throws(() => solve({ ...preset(0), ...bad }))
  for (const i of [10, 22]) {
    const c = preset(i),
      m = geometry(c)
    ;[m.elements[0][0], m.elements[0][1]] = [m.elements[0][1], m.elements[0][0]]
    assert.throws(() => solve(c, m))
  }
  assert.throws(() => solve({ ...preset(4), support: 'Pinned' }))
  const m = geometry(preset(0))
  m.nodes.push([5, 0, 0])
  assert.throws(() => solve(preset(0), m))
  console.log('fem PASS')
} finally {
  await server.close()
}
