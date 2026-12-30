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
  const { preset } = await core('electrothermal/model'),
    { solve } = await core('electrothermal/engine')
  const strip = preset('strip')
  const uniform = { ...strip, material: 'custom', coefficient: 0 }
  const test = solve(uniform)
  const R = (uniform.rho20 * 1e-9 * 0.12) / (0.04 * 0.0005),
    P = uniform.amps ** 2 * R,
    T = 20 + P / (2 * 0.12 * 0.04 * uniform.h)
  near(test.metrics.ohms, R, 1e-12)
  near(test.metrics.volts, uniform.amps * R, 1e-10)
  near(test.metrics.watts, P)
  for (const cell of test.field) {
    near(cell.T, T, 1e-4)
    near(cell.J / 1e6, uniform.amps / 20)
    near(cell.phi, test.metrics.volts * (1 - cell.x / 0.12))
  }
  const coupled = solve(strip)
  near(coupled.metrics.maxT, 20 + (T - 20) / (1 - strip.coefficient * (T - 20)), 1e-4)
  const zero = solve({ ...strip, amps: 0 })
  near(zero.metrics.watts, 0)
  near(zero.metrics.maxT, 20)
  const hole = preset('hole'),
    neck = preset('neck')
  for (const c of [hole, neck, strip, { ...neck, cooled: true, h: 0 }]) {
    const r = solve(c),
      m = r.metrics
    console.log(c.shape, r.ms, r.history.length, m.maxT, m.maxJ, m.residual)
    near(m.ampsError / m.input, 0)
    near(m.residual / m.watts, 0)
    near(m.joule / m.watts, 1)
    if (c.shape !== 'strip') assert.ok(m.maxJ > coupled.metrics.maxJ)
    const driven = solve({ ...c, drive: 'voltage', millivolts: m.volts * 1000 })
    near(driven.metrics.input, c.amps)
    for (const [i, p] of r.field.entries()) {
      const opposite = r.field.at(-1 - i)
      near(p.T, opposite.T)
      near(p.J / 1e6, opposite.J / 1e6)
    }
  }
  let lastError = Infinity
  for (const resolution of [0, 1, 2]) {
    const r = solve({ ...strip, resolution, cooled: true, h: 0, material: 'custom', coefficient: 0 })
    const exact = 20 + ((P / (0.12 * 0.04 * 0.0005)) * 0.12 ** 2) / (8 * strip.k)
    console.log('grid', resolution, r.ms, r.metrics.maxT, exact)
    near(r.metrics.maxT, exact, 1e-5)
    const error = Math.max(
      ...r.field.map(({ x, T }) =>
        Math.abs(T - 20 - ((P / (0.12 * 0.04 * 0.0005)) * x * (0.12 - x)) / (2 * strip.k)),
      ),
    )
    console.log('center error', error)
    assert.ok(error < lastError)
    lastError = error
  }
  for (const bad of [
    { h: 0 },
    { opening: 44 },
    { opening: 0.01 },
    { amps: 1e5 },
    { material: 'custom', rho20: 0 },
    { width: 0 },
    { amps: NaN },
  ])
    assert.throws(() => solve({ ...hole, ...bad }))
  assert.throws(() => solve(hole, () => {}, 1), /CONVERGENCE/)
  const { blank, schema } = await core('project/model')
  const old = blank('old')
  delete old.electrothermal
  const migrated = schema.parse(old)
  assert.deepEqual(migrated.electrothermal.model, hole)
  const { toFEM } = await core('electrothermal/fem'),
    fem = await core('fem/engine')
  for (const restraint of ['free', 'fixed']) {
    const c = toFEM(uniform, test, restraint),
      mesh = c.custom
    assert.equal(mesh.elements.length, test.field.length * 2)
    const solution = fem.solve(c)
    console.log(restraint, solution.ms, solution.maxStress, solution.maxDisplacement)
    near(
      solution.elements.reduce((s, e) => s + e.volume, 0),
      0.12 * 0.04 * 0.0005,
      1e-14,
    )
    const strain = c.alpha * (T - 20)
    if (restraint === 'free') {
      near(solution.maxDisplacement, strain * Math.hypot(0.12, 0.04), 1e-10)
      assert.ok(solution.maxStress < 1)
    } else
      for (const { stress } of solution.elements) {
        near(stress[0] / (c.E * strain), -1)
        near(stress[1] / (c.E * strain), 0)
        near(stress[3] / (c.E * strain), 0)
      }
    assert.throws(() => fem.solve({ ...c, custom: { ...mesh, deltaTByElement: [1] } }), /TEMPERATURE/)
  }
  const fine = { ...hole, resolution: 2 },
    temperature = solve(fine)
  const project = schema.parse(
    JSON.parse(
      JSON.stringify({
        ...migrated,
        fem: toFEM(fine, temperature, 'free'),
        electrothermal: { version: 1, model: fine, baseline: strip },
      }),
    ),
  )
  const structural = fem.solve(project.fem)
  console.log(
    'fine FEM',
    structural.elements.length,
    structural.method,
    structural.ms,
    structural.residual,
  )
  for (const [i, e] of structural.elements.entries())
    near(e.thermal / project.fem.alpha, temperature.field[Math.floor(i / 2)].T - hole.ambient, 1e-9)
  assert.deepEqual(project.electrothermal.baseline, strip)
  const { fieldCSV, report, readReport } = await core('electrothermal/exchange')
  const raw = JSON.parse(report(project.electrothermal, temperature, coupled.metrics))
  raw.result.metrics.maxT = 999
  assert.deepEqual(readReport(JSON.stringify(raw)), project.electrothermal)
  raw.config.model.width = -1
  assert.throws(() => readReport(JSON.stringify(raw)))
  assert.equal(fieldCSV(temperature).split('\n').length, temperature.field.length + 1)
  console.log('STEP 19 PASS')
} finally {
  await server.close()
}
